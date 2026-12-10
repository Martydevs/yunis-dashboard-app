import type pg from 'pg'
import { getPool, type Queryable, withTransaction } from '../utils/db'
import { type BusinessHoursInterval, type Interval, type ScheduleRules, timeToMinutes } from './schedule'

export interface SalonSettings {
  name: string
  timezone: string
  currency: string
  appointmentMinutes: number
  bookingHorizonDays: number
  hours: BusinessHoursInterval[]
}

export interface Closure extends Interval {
  id: string
  reason: string
}

/**
 * Lock modes on the singleton settings row:
 * - schedule-changing operations (settings, hours, closures) take FOR UPDATE;
 * - appointment confirmation / confirmed creation / rescheduling take FOR SHARE,
 *   so they validate against hours and closures that cannot change until they commit.
 */
export type SettingsLock = 'none' | 'share' | 'update'

export async function loadSettings(db: Queryable = getPool(), lock: SettingsLock = 'none'): Promise<SalonSettings> {
  const suffix = lock === 'share' ? ' FOR SHARE' : lock === 'update' ? ' FOR UPDATE' : ''
  const { rows } = await db.query<{ name: string, timezone: string, currency: string, appointment_minutes: number, booking_horizon_days: number }>(
    `SELECT name, timezone, currency, appointment_minutes, booking_horizon_days FROM salon_settings WHERE id = 1${suffix}`,
  )
  const s = rows[0]
  if (!s) throw new Error('salon_settings row missing; run migrations')
  const hours = await db.query<{ weekday: number, opens_at: string, closes_at: string }>(
    'SELECT weekday, opens_at::text, closes_at::text FROM business_hours ORDER BY weekday, opens_at',
  )
  return {
    name: s.name,
    timezone: s.timezone,
    currency: s.currency,
    appointmentMinutes: s.appointment_minutes,
    bookingHorizonDays: s.booking_horizon_days,
    hours: hours.rows.map(h => ({ weekday: h.weekday, opensMin: timeToMinutes(h.opens_at), closesMin: timeToMinutes(h.closes_at) })),
  }
}

export async function loadClosures(db: Queryable, range?: Interval): Promise<Closure[]> {
  const { rows } = range
    ? await db.query<{ id: string, starts_at: Date, ends_at: Date, reason: string }>(
      `SELECT id, starts_at, ends_at, reason FROM closures
       WHERE tstzrange(starts_at, ends_at, '[)') && tstzrange($1, $2, '[)') ORDER BY starts_at`,
      [range.start, range.end],
    )
    : await db.query<{ id: string, starts_at: Date, ends_at: Date, reason: string }>(
      `SELECT id, starts_at, ends_at, reason FROM closures WHERE ends_at > now() - interval '1 day' ORDER BY starts_at`,
    )
  return rows.map(r => ({ id: r.id, start: r.starts_at, end: r.ends_at, reason: r.reason }))
}

export async function loadRules(db: Queryable, range: Interval, lock: SettingsLock = 'none'): Promise<{ settings: SalonSettings, rules: ScheduleRules }> {
  const settings = await loadSettings(db, lock)
  const closures = await loadClosures(db, range)
  return {
    settings,
    rules: { timezone: settings.timezone, appointmentMinutes: settings.appointmentMinutes, hours: settings.hours, closures },
  }
}

export interface SettingsInput {
  name: string
  timezone: string
  currency: string
  appointmentMinutes: number
  bookingHorizonDays: number
  hours: BusinessHoursInterval[]
}

/**
 * Replaces settings and weekly hours atomically. Existing appointments are never modified:
 * confirmed appointments outside the new hours stay confirmed until staff change them.
 */
export async function saveSettings(input: SettingsInput, actorId: string): Promise<SalonSettings> {
  return withTransaction(async (client: pg.PoolClient) => {
    await loadSettings(client, 'update')
    await client.query(
      `UPDATE salon_settings SET name = $1, timezone = $2, currency = $3, appointment_minutes = $4,
         booking_horizon_days = $5, updated_at = now(), updated_by = $6 WHERE id = 1`,
      [input.name, input.timezone, input.currency, input.appointmentMinutes, input.bookingHorizonDays, actorId],
    )
    await client.query('DELETE FROM business_hours')
    for (const h of input.hours) {
      await client.query(
        'INSERT INTO business_hours (weekday, opens_at, closes_at) VALUES ($1, make_time($2, $3, 0), make_time($4, $5, 0))',
        [h.weekday, Math.floor(h.opensMin / 60), h.opensMin % 60, Math.floor(h.closesMin / 60), h.closesMin % 60],
      )
    }
    return loadSettings(client)
  })
}

export async function addClosure(range: Interval, reason: string, actorId: string): Promise<Closure> {
  return withTransaction(async (client) => {
    await loadSettings(client, 'update')
    const { rows } = await client.query<{ id: string }>(
      'INSERT INTO closures (starts_at, ends_at, reason, created_by) VALUES ($1, $2, $3, $4) RETURNING id',
      [range.start, range.end, reason, actorId],
    )
    return { id: rows[0]!.id, start: range.start, end: range.end, reason }
  })
}

export async function removeClosure(id: string): Promise<boolean> {
  return withTransaction(async (client) => {
    await loadSettings(client, 'update')
    const { rowCount } = await client.query('DELETE FROM closures WHERE id = $1', [id])
    return (rowCount ?? 0) > 0
  })
}
