import type pg from 'pg'
import { PG, pgCode, query, withTransaction } from '../utils/db'
import { loadRules, loadSettings } from './salon'
import { type Interval, intervalProblem, PROBLEM_MESSAGES } from './schedule'

export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled'

export interface Appointment {
  id: string
  clientId: string | null
  clientName: string
  clientEmail: string | null
  notes: string
  designId: string | null
  designTitle: string | null
  startsAt: string
  endsAt: string
  status: AppointmentStatus
  createdAt: string
  confirmedAt: string | null
  cancelledAt: string | null
}

export type ScheduleErrorCode = keyof typeof PROBLEM_MESSAGES | 'not_found' | 'bad_state' | 'limit' | 'design'

const EXTRA_MESSAGES: Record<'not_found' | 'bad_state' | 'limit' | 'design', string> = {
  not_found: 'La cita no existe.',
  bad_state: 'La cita ya no puede modificarse en su estado actual.',
  limit: 'Ya tienes varias solicitudes pendientes. Espera a que el salón las confirme.',
  design: 'El diseño seleccionado ya no está disponible.',
}

export class ScheduleError extends Error {
  readonly status: number
  constructor(public readonly code: ScheduleErrorCode) {
    super(code in PROBLEM_MESSAGES ? PROBLEM_MESSAGES[code as keyof typeof PROBLEM_MESSAGES] : EXTRA_MESSAGES[code as keyof typeof EXTRA_MESSAGES])
    this.name = 'ScheduleError'
    this.status = code === 'not_found' ? 404 : code === 'conflict' || code === 'bad_state' ? 409 : 422
  }
}

/** Client may not hold more than this many future pending requests. */
export const MAX_PENDING_PER_CLIENT = 3
/** Minimum notice for client requests. */
export const CLIENT_LEAD_MINUTES = 60

interface Row {
  id: string
  client_id: string | null
  client_name: string
  client_email: string | null
  notes: string
  design_id: string | null
  design_title: string | null
  starts_at: Date
  ends_at: Date
  status: AppointmentStatus
  created_at: Date
  confirmed_at: Date | null
  cancelled_at: Date | null
}

const SELECT = `SELECT a.id, a.client_id::text, a.client_name, a.client_email, a.notes, a.design_id, d.title AS design_title,
  a.starts_at, a.ends_at, a.status, a.created_at, a.confirmed_at, a.cancelled_at
  FROM appointments a LEFT JOIN designs d ON d.id = a.design_id`

function toDto(r: Row): Appointment {
  return {
    id: r.id,
    clientId: r.client_id,
    clientName: r.client_name,
    clientEmail: r.client_email,
    notes: r.notes,
    designId: r.design_id,
    designTitle: r.design_title,
    startsAt: r.starts_at.toISOString(),
    endsAt: r.ends_at.toISOString(),
    status: r.status,
    createdAt: r.created_at.toISOString(),
    confirmedAt: r.confirmed_at?.toISOString() ?? null,
    cancelledAt: r.cancelled_at?.toISOString() ?? null,
  }
}

async function getRow(client: pg.PoolClient, id: string, forUpdate = false): Promise<Row> {
  const { rows } = await client.query<Row>(`${SELECT} WHERE a.id = $1${forUpdate ? ' FOR UPDATE OF a' : ''}`, [id])
  if (!rows[0]) throw new ScheduleError('not_found')
  return rows[0]
}

/** Validates against hours and closures read under the given lock (current at commit). */
async function assertOpen(client: pg.PoolClient, interval: Interval, lock: 'share' | 'none') {
  const { rules } = await loadRules(client, interval, lock)
  const problem = intervalProblem(interval, rules)
  if (problem) throw new ScheduleError(problem)
  return rules
}

async function hasConfirmedOverlap(client: pg.PoolClient, interval: Interval, excludeId?: string) {
  const { rows } = await client.query(
    `SELECT 1 FROM appointments WHERE status = 'confirmed' AND id IS DISTINCT FROM $3
     AND tstzrange(starts_at, ends_at, '[)') && tstzrange($1, $2, '[)') LIMIT 1`,
    [interval.start, interval.end, excludeId ?? null],
  )
  return rows.length > 0
}

/** Runs a transaction and maps the confirmed-overlap exclusion violation to a conflict error. */
async function scheduleTx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  try {
    return await withTransaction(fn)
  }
  catch (error) {
    if (pgCode(error) === PG.exclusionViolation) throw new ScheduleError('conflict')
    throw error
  }
}

export interface ClientRequestInput {
  client: { id: string, name: string, email: string }
  startsAt: Date
  notes: string
  designId?: string | null
}

/** Client request: must fit current hours/closures/availability; saved as pending (reserves nothing). */
export async function requestAppointment(input: ClientRequestInput, now = new Date()): Promise<Appointment> {
  return scheduleTx(async (client) => {
    const settings = await loadSettings(client)
    const interval = { start: input.startsAt, end: new Date(input.startsAt.getTime() + settings.appointmentMinutes * 60_000) }
    if (Number.isNaN(interval.start.getTime())) throw new ScheduleError('invalid')
    if (interval.start.getTime() < now.getTime() + CLIENT_LEAD_MINUTES * 60_000) throw new ScheduleError('past')
    if (interval.start.getTime() > now.getTime() + settings.bookingHorizonDays * 86_400_000) throw new ScheduleError('horizon')
    await assertOpen(client, interval, 'none')
    if (await hasConfirmedOverlap(client, interval)) throw new ScheduleError('conflict')

    // Serialize this client's requests so the pending limit cannot be bypassed concurrently.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`appt-client:${input.client.id}`])
    const { rows: pending } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM appointments WHERE client_id = $1 AND status = 'pending' AND starts_at > now()`,
      [input.client.id],
    )
    if ((pending[0]?.n ?? 0) >= MAX_PENDING_PER_CLIENT) throw new ScheduleError('limit')

    if (input.designId) {
      const { rows } = await client.query('SELECT 1 FROM designs WHERE id = $1 AND published', [input.designId])
      if (!rows.length) throw new ScheduleError('design')
    }
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO appointments (client_id, client_name, client_email, notes, design_id, starts_at, ends_at, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $1) RETURNING id`,
      [input.client.id, input.client.name || input.client.email, input.client.email, input.notes, input.designId ?? null, interval.start, interval.end],
    )
    return toDto(await getRow(client, rows[0]!.id))
  })
}

export interface StaffCreateInput {
  clientName: string
  clientEmail?: string | null
  clientId?: string | null
  start: Date
  end: Date
  notes: string
}

/** Staff-created confirmed appointment: revalidated under the settings share lock; DB enforces non-overlap. */
export async function createConfirmed(input: StaffCreateInput, actorId: string): Promise<Appointment> {
  return scheduleTx(async (client) => {
    const interval = { start: input.start, end: input.end }
    await assertOpen(client, interval, 'share')
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO appointments (client_id, client_name, client_email, notes, starts_at, ends_at, status, created_by, confirmed_at, confirmed_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'confirmed', $7, now(), $7) RETURNING id`,
      [input.clientId ?? null, input.clientName, input.clientEmail ?? null, input.notes, interval.start, interval.end, actorId],
    )
    return toDto(await getRow(client, rows[0]!.id))
  })
}

/** Confirms a pending request. On any rejection the request stays pending. */
export async function confirmAppointment(id: string, actorId: string): Promise<Appointment> {
  return scheduleTx(async (client) => {
    const row = await getRow(client, id, true)
    if (row.status !== 'pending') throw new ScheduleError('bad_state')
    await assertOpen(client, { start: row.starts_at, end: row.ends_at }, 'share')
    await client.query(
      `UPDATE appointments SET status = 'confirmed', confirmed_at = now(), confirmed_by = $2, updated_at = now() WHERE id = $1`,
      [id, actorId],
    )
    return toDto(await getRow(client, id))
  })
}

export interface RescheduleInput {
  start: Date
  end: Date
  clientName?: string
  notes?: string
}

/** Moves (and optionally edits) a pending or confirmed appointment; validates the full new interval. */
export async function rescheduleAppointment(id: string, input: RescheduleInput, _actorId: string): Promise<Appointment> {
  return scheduleTx(async (client) => {
    const row = await getRow(client, id, true)
    if (row.status === 'cancelled') throw new ScheduleError('bad_state')
    const interval = { start: input.start, end: input.end }
    await assertOpen(client, interval, 'share')
    await client.query(
      `UPDATE appointments SET starts_at = $2, ends_at = $3, client_name = COALESCE($4, client_name),
         notes = COALESCE($5, notes), updated_at = now() WHERE id = $1`,
      [id, interval.start, interval.end, input.clientName ?? null, input.notes ?? null],
    )
    return toDto(await getRow(client, id))
  })
}

/** Edits details without moving the appointment (no schedule validation needed). */
export async function updateAppointmentDetails(id: string, input: { clientName?: string, notes?: string }): Promise<Appointment> {
  return scheduleTx(async (client) => {
    const row = await getRow(client, id, true)
    if (row.status === 'cancelled') throw new ScheduleError('bad_state')
    await client.query(
      `UPDATE appointments SET client_name = COALESCE($2, client_name), notes = COALESCE($3, notes), updated_at = now() WHERE id = $1`,
      [id, input.clientName ?? null, input.notes ?? null],
    )
    return toDto(await getRow(client, id))
  })
}

/** Cancels; the record stays in history with its cancellation status. */
export async function cancelAppointment(id: string, actorId: string): Promise<Appointment> {
  return scheduleTx(async (client) => {
    const row = await getRow(client, id, true)
    if (row.status === 'cancelled') throw new ScheduleError('bad_state')
    await client.query(
      `UPDATE appointments SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2, updated_at = now() WHERE id = $1`,
      [id, actorId],
    )
    return toDto(await getRow(client, id))
  })
}

export async function listAppointments(range: Interval, includeCancelled = true): Promise<Appointment[]> {
  const { rows } = await query<Row>(
    `${SELECT} WHERE tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange($1, $2, '[)')
     ${includeCancelled ? '' : `AND a.status <> 'cancelled'`} ORDER BY a.starts_at LIMIT 2000`,
    [range.start, range.end],
  )
  return rows.map(toDto)
}

export async function listPending(): Promise<Appointment[]> {
  const { rows } = await query<Row>(`${SELECT} WHERE a.status = 'pending' AND a.ends_at > now() ORDER BY a.starts_at LIMIT 200`)
  return rows.map(toDto)
}

export async function listForClient(clientId: string): Promise<Appointment[]> {
  const { rows } = await query<Row>(`${SELECT} WHERE a.client_id = $1 ORDER BY a.starts_at DESC LIMIT 100`, [clientId])
  return rows.map(toDto)
}

export async function confirmedIntervals(range: Interval): Promise<Interval[]> {
  const { rows } = await query<{ starts_at: Date, ends_at: Date }>(
    `SELECT starts_at, ends_at FROM appointments WHERE status = 'confirmed'
     AND tstzrange(starts_at, ends_at, '[)') && tstzrange($1, $2, '[)')`,
    [range.start, range.end],
  )
  return rows.map(r => ({ start: r.starts_at, end: r.ends_at }))
}
