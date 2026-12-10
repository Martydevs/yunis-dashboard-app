import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createAuthUser, createSchemaAndMigrate, sql, teardown, type TestUser } from './setup'

const appts = await import('../../server/lib/appointments')
const salon = await import('../../server/lib/salon')
const { zonedTimeToUtc, addDays, localParts } = await import('../../server/lib/schedule')

const TZ = 'America/Monterrey'
let staff: TestUser
let client: TestUser

/** Local wall-clock time in the salon timezone, `days` after today. */
function at(days: number, hour: number, minute = 0): Date {
  const today = localParts(new Date(), TZ)
  const d = addDays(today, days)
  return zonedTimeToUtc(d.year, d.month, d.day, hour * 60 + minute, TZ)!
}
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000)

async function openEveryDay(opens = 9, closes = 18) {
  await salon.saveSettings({
    name: 'Yunis Test',
    timezone: TZ,
    currency: 'MXN',
    appointmentMinutes: 60,
    bookingHorizonDays: 60,
    hours: [0, 1, 2, 3, 4, 5, 6].map(weekday => ({ weekday, opensMin: opens * 60, closesMin: closes * 60 })),
  }, staff.id)
}

async function row(id: string) {
  const { rows } = await sql<{ status: string, starts_at: Date, ends_at: Date }>('SELECT status, starts_at, ends_at FROM appointments WHERE id = $1', [id])
  return rows[0]
}

beforeAll(async () => {
  await createSchemaAndMigrate()
  staff = await createAuthUser({ name: 'Staff' })
  client = await createAuthUser({ name: 'Clienta' })
})
afterAll(teardown)
beforeEach(async () => {
  await sql('DELETE FROM appointments')
  await sql('DELETE FROM closures')
  await openEveryDay()
})

const asClient = (who: TestUser) => ({ id: who.id, name: who.name, email: who.email })

describe('client requests', () => {
  it('saves an in-hours request as pending, visible to the client', async () => {
    const a = await appts.requestAppointment({ client: asClient(client), startsAt: at(3, 10), notes: 'francesa' })
    expect(a.status).toBe('pending')
    expect(new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()).toBe(60 * 60_000)
    const mine = await appts.listForClient(client.id)
    expect(mine.map(x => x.id)).toContain(a.id)
    const other = await createAuthUser()
    expect(await appts.listForClient(other.id)).toHaveLength(0) // account isolation
  })

  it('rejects requests outside business hours with an explanation', async () => {
    await expect(appts.requestAppointment({ client: asClient(client), startsAt: at(3, 8), notes: '' }))
      .rejects.toMatchObject({ code: 'outside_hours', message: expect.stringContaining('horario de atención') })
    // 17:30–18:30 crosses closing time
    await expect(appts.requestAppointment({ client: asClient(client), startsAt: at(3, 17, 30), notes: '' }))
      .rejects.toMatchObject({ code: 'outside_hours' })
    expect((await sql('SELECT 1 FROM appointments')).rowCount).toBe(0)
  })

  it('rejects past, beyond-horizon, closed and confirmed-occupied times', async () => {
    await expect(appts.requestAppointment({ client: asClient(client), startsAt: at(-1, 10), notes: '' })).rejects.toMatchObject({ code: 'past' })
    await expect(appts.requestAppointment({ client: asClient(client), startsAt: at(90, 10), notes: '' })).rejects.toMatchObject({ code: 'horizon' })
    await salon.addClosure({ start: at(4, 0), end: at(5, 0) }, 'Vacaciones', staff.id)
    await expect(appts.requestAppointment({ client: asClient(client), startsAt: at(4, 12), notes: '' })).rejects.toMatchObject({ code: 'closure' })
    await appts.createConfirmed({ clientName: 'Walk-in', start: at(6, 11), end: at(6, 12), notes: '' }, staff.id)
    await expect(appts.requestAppointment({ client: asClient(client), startsAt: at(6, 11), notes: '' })).rejects.toMatchObject({ code: 'conflict' })
  })

  it('pending requests do not reserve time', async () => {
    const other = await createAuthUser()
    await appts.requestAppointment({ client: asClient(client), startsAt: at(3, 10), notes: '' })
    await expect(appts.requestAppointment({ client: asClient(other), startsAt: at(3, 10), notes: '' })).resolves.toMatchObject({ status: 'pending' })
  })

  it('limits the number of pending requests per client', async () => {
    const c = await createAuthUser()
    for (let h = 10; h < 10 + appts.MAX_PENDING_PER_CLIENT; h++) await appts.requestAppointment({ client: asClient(c), startsAt: at(5, h), notes: '' })
    await expect(appts.requestAppointment({ client: asClient(c), startsAt: at(5, 15), notes: '' })).rejects.toMatchObject({ code: 'limit' })
  })
})

describe('staff operations revalidate the full interval at commit', () => {
  it('confirmation fails if a closure was added after the request; the request stays pending', async () => {
    const a = await appts.requestAppointment({ client: asClient(client), startsAt: at(7, 10), notes: '' })
    await salon.addClosure({ start: at(7, 10, 30), end: at(7, 12) }, 'Capacitación', staff.id)
    await expect(appts.confirmAppointment(a.id, staff.id)).rejects.toMatchObject({ code: 'closure', message: expect.stringContaining('cerrado') })
    expect((await row(a.id))!.status).toBe('pending')
  })

  it('confirmation fails if hours changed after the request', async () => {
    const a = await appts.requestAppointment({ client: asClient(client), startsAt: at(7, 9), notes: '' })
    await openEveryDay(10, 18)
    await expect(appts.confirmAppointment(a.id, staff.id)).rejects.toMatchObject({ code: 'outside_hours' })
    expect((await row(a.id))!.status).toBe('pending')
  })

  it('rejects confirmed creation partly outside hours without creating anything', async () => {
    await expect(appts.createConfirmed({ clientName: 'X', start: at(8, 17, 30), end: at(8, 18, 30), notes: '' }, staff.id))
      .rejects.toMatchObject({ code: 'outside_hours' })
    expect((await sql('SELECT 1 FROM appointments')).rowCount).toBe(0)
  })

  it('rejects rescheduling into an unavailable interval and leaves the appointment unchanged', async () => {
    const a = await appts.createConfirmed({ clientName: 'X', start: at(8, 10), end: at(8, 11), notes: '' }, staff.id)
    const before = await row(a.id)
    await expect(appts.rescheduleAppointment(a.id, { start: at(8, 17, 30), end: at(8, 18, 30) }, staff.id)).rejects.toMatchObject({ code: 'outside_hours' })
    await salon.addClosure({ start: at(9, 0), end: at(10, 0) }, '', staff.id)
    await expect(appts.rescheduleAppointment(a.id, { start: at(9, 10), end: at(9, 11) }, staff.id)).rejects.toMatchObject({ code: 'closure' })
    expect(await row(a.id)).toEqual(before)
    await expect(appts.rescheduleAppointment(a.id, { start: at(8, 14), end: at(8, 15) }, staff.id)).resolves.toMatchObject({ startsAt: at(8, 14).toISOString() })
  })

  it('prevents confirmed overlaps, including on reschedule', async () => {
    const a = await appts.createConfirmed({ clientName: 'A', start: at(8, 10), end: at(8, 11), notes: '' }, staff.id)
    await expect(appts.createConfirmed({ clientName: 'B', start: at(8, 10, 30), end: at(8, 11, 30), notes: '' }, staff.id)).rejects.toMatchObject({ code: 'conflict' })
    const b = await appts.createConfirmed({ clientName: 'B', start: at(8, 11), end: at(8, 12), notes: '' }, staff.id) // back-to-back is fine
    await expect(appts.rescheduleAppointment(b.id, { start: at(8, 10, 30), end: at(8, 11, 30) }, staff.id)).rejects.toMatchObject({ code: 'conflict' })
    expect((await row(a.id))!.status).toBe('confirmed')
  })

  it('concurrent confirmations of overlapping requests: at most one succeeds, the other stays pending', async () => {
    for (let round = 0; round < 3; round++) {
      await sql('DELETE FROM appointments')
      const c2 = await createAuthUser()
      const r1 = await appts.requestAppointment({ client: asClient(client), startsAt: at(10, 10), notes: '' })
      const r2 = await appts.requestAppointment({ client: asClient(c2), startsAt: at(10, 10), notes: '' })
      const results = await Promise.allSettled([appts.confirmAppointment(r1.id, staff.id), appts.confirmAppointment(r2.id, staff.id)])
      const ok = results.filter(r => r.status === 'fulfilled')
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      expect(ok).toHaveLength(1)
      expect(failed).toHaveLength(1)
      expect(failed[0]!.reason).toMatchObject({ code: 'conflict', message: expect.stringContaining('ocupado') })
      const statuses = [(await row(r1.id))!.status, (await row(r2.id))!.status].sort()
      expect(statuses).toEqual(['confirmed', 'pending'])
    }
  })
})

describe('schedule changes preserve confirmed appointments', () => {
  it('a new closure or reduced hours never move or cancel confirmed appointments', async () => {
    const a = await appts.createConfirmed({ clientName: 'A', start: at(11, 10), end: at(11, 11), notes: '' }, staff.id)
    const p = await appts.requestAppointment({ client: asClient(client), startsAt: at(11, 15), notes: '' })
    const before = await row(a.id)
    await salon.addClosure({ start: at(11, 0), end: at(12, 0) }, 'Cierre', staff.id)
    await openEveryDay(12, 14)
    expect(await row(a.id)).toEqual(before)
    expect((await row(p.id))!.status).toBe('pending') // pending stays pending; confirmation would now be rejected
    await expect(appts.confirmAppointment(p.id, staff.id)).rejects.toMatchObject({ code: 'outside_hours' }) // hours are checked before closures
  })
})

describe('cancellation', () => {
  it('keeps cancelled appointments in history, frees the slot and blocks further edits', async () => {
    const a = await appts.createConfirmed({ clientName: 'A', start: at(12, 10), end: at(12, 11), notes: '' }, staff.id)
    const cancelled = await appts.cancelAppointment(a.id, staff.id)
    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.cancelledAt).not.toBeNull()
    const history = await appts.listAppointments({ start: at(12, 0), end: at(13, 0) }, true)
    expect(history.map(x => x.id)).toContain(a.id)
    await expect(appts.createConfirmed({ clientName: 'B', start: at(12, 10), end: at(12, 11), notes: '' }, staff.id)).resolves.toMatchObject({ status: 'confirmed' })
    await expect(appts.cancelAppointment(a.id, staff.id)).rejects.toMatchObject({ code: 'bad_state' })
    await expect(appts.rescheduleAppointment(a.id, { start: at(12, 14), end: at(12, 15) }, staff.id)).rejects.toMatchObject({ code: 'bad_state' })
  })
})

describe('timezone and daylight saving at the database boundary', () => {
  it('validates against wall-clock hours in a DST timezone', async () => {
    await salon.saveSettings({
      name: 'Yunis Test',
      timezone: 'America/New_York',
      currency: 'MXN',
      appointmentMinutes: 60,
      bookingHorizonDays: 365,
      hours: [0, 1, 2, 3, 4, 5, 6].map(weekday => ({ weekday, opensMin: 9 * 60, closesMin: 18 * 60 })),
    }, staff.id)
    const year = new Date().getUTCFullYear() + 1
    // 09:00 local is 13:00Z in July (EDT) but 14:00Z in January (EST).
    await expect(appts.createConfirmed({ clientName: 'Summer', start: new Date(`${year}-07-01T13:00:00Z`), end: new Date(`${year}-07-01T14:00:00Z`), notes: '' }, staff.id)).resolves.toBeTruthy()
    await expect(appts.createConfirmed({ clientName: 'Winter', start: new Date(`${year}-01-05T13:00:00Z`), end: new Date(`${year}-01-05T14:00:00Z`), notes: '' }, staff.id)).rejects.toMatchObject({ code: 'outside_hours' })
    await expect(appts.createConfirmed({ clientName: 'Winter', start: new Date(`${year}-01-05T14:00:00Z`), end: new Date(`${year}-01-05T15:00:00Z`), notes: '' }, staff.id)).resolves.toBeTruthy()
  })
})
