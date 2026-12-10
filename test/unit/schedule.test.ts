import { describe, expect, it } from 'vitest'
import {
  availableSlots,
  type BusinessHoursInterval,
  intervalProblem,
  localParts,
  type ScheduleRules,
  zonedTimeToUtc,
} from '../../server/lib/schedule'

const allWeek = (opens: number, closes: number): BusinessHoursInterval[] =>
  [0, 1, 2, 3, 4, 5, 6].map(weekday => ({ weekday, opensMin: opens, closesMin: closes }))

function rules(timezone: string, overrides: Partial<ScheduleRules> = {}): ScheduleRules {
  return { timezone, appointmentMinutes: 60, hours: allWeek(9 * 60, 18 * 60), closures: [], ...overrides }
}

const iv = (start: string, end: string) => ({ start: new Date(start), end: new Date(end) })

describe('zonedTimeToUtc', () => {
  it('converts salon wall-clock time independent of the server timezone', () => {
    // Monterrey is UTC-6 all year (no DST since 2022).
    expect(zonedTimeToUtc(2026, 12, 10, 10 * 60, 'America/Monterrey')?.toISOString()).toBe('2026-12-10T16:00:00.000Z')
    expect(zonedTimeToUtc(2026, 7, 10, 10 * 60, 'America/Monterrey')?.toISOString()).toBe('2026-07-10T16:00:00.000Z')
  })

  it('returns null for times inside a spring-forward gap', () => {
    // New York: 2026-03-08 02:00 → 03:00
    expect(zonedTimeToUtc(2026, 3, 8, 2 * 60 + 30, 'America/New_York')).toBeNull()
  })

  it('resolves ambiguous fall-back times to the earlier instant', () => {
    // New York: 2026-11-01 01:30 happens twice (EDT then EST); earlier = 05:30Z
    expect(zonedTimeToUtc(2026, 11, 1, 90, 'America/New_York')?.toISOString()).toBe('2026-11-01T05:30:00.000Z')
  })
})

describe('intervalProblem', () => {
  const r = rules('America/Monterrey')

  it('accepts an interval fully inside business hours', () => {
    expect(intervalProblem(iv('2026-12-10T16:00:00Z', '2026-12-10T17:00:00Z'), r)).toBeNull()
  })

  it('rejects intervals that start before opening or end after closing', () => {
    expect(intervalProblem(iv('2026-12-10T14:30:00Z', '2026-12-10T15:30:00Z'), r)).toBe('outside_hours') // 08:30
    expect(intervalProblem(iv('2026-12-10T23:30:00Z', '2026-12-11T00:30:00Z'), r)).toBe('outside_hours') // 17:30–18:30
  })

  it('rejects intervals on a closed weekday', () => {
    const closedSunday = rules('America/Monterrey', { hours: allWeek(540, 1080).filter(h => h.weekday !== 0) })
    // 2026-12-13 is a Sunday
    expect(intervalProblem(iv('2026-12-13T16:00:00Z', '2026-12-13T17:00:00Z'), closedSunday)).toBe('outside_hours')
  })

  it('rejects intervals overlapping a closure, even partially', () => {
    const withClosure = rules('America/Monterrey', { closures: [iv('2026-12-10T16:30:00Z', '2026-12-10T18:00:00Z')] })
    expect(intervalProblem(iv('2026-12-10T16:00:00Z', '2026-12-10T17:00:00Z'), withClosure)).toBe('closure')
    expect(intervalProblem(iv('2026-12-10T19:00:00Z', '2026-12-10T20:00:00Z'), withClosure)).toBeNull()
  })

  it('rejects invalid intervals', () => {
    expect(intervalProblem(iv('2026-12-10T17:00:00Z', '2026-12-10T16:00:00Z'), r)).toBe('invalid')
    expect(intervalProblem({ start: new Date('nope'), end: new Date() }, r)).toBe('invalid')
  })

  it('uses local wall-clock hours across a DST change', () => {
    const ny = rules('America/New_York')
    // Summer (EDT, UTC-4): 09:00 local = 13:00Z
    expect(intervalProblem(iv('2026-07-01T13:00:00Z', '2026-07-01T14:00:00Z'), ny)).toBeNull()
    // Winter (EST, UTC-5): 13:00Z is 08:00 local → before opening
    expect(intervalProblem(iv('2026-12-01T13:00:00Z', '2026-12-01T14:00:00Z'), ny)).toBe('outside_hours')
  })
})

describe('availableSlots', () => {
  const now = new Date('2026-12-01T00:00:00Z')

  it('generates slots on the duration grid in the salon timezone', () => {
    const days = availableSlots(rules('America/Monterrey'), { year: 2026, month: 12, day: 10 }, 1, [], now)
    expect(days[0]?.date).toBe('2026-12-10')
    expect(days[0]?.slots).toHaveLength(9)
    expect(days[0]?.slots[0]?.start).toBe('2026-12-10T15:00:00.000Z') // 09:00 local
    expect(days[0]?.slots.at(-1)?.end).toBe('2026-12-11T00:00:00.000Z') // 18:00 local
  })

  it('removes slots blocked by confirmed appointments, closures and the lead time', () => {
    const r = rules('America/Monterrey', { closures: [iv('2026-12-10T21:00:00Z', '2026-12-11T00:00:00Z')] })
    const confirmed = [iv('2026-12-10T16:00:00Z', '2026-12-10T17:00:00Z')]
    const nowLate = new Date('2026-12-10T15:10:00Z') // 09:10 local, 60-minute lead → first slot 11:00
    const [day] = availableSlots(r, { year: 2026, month: 12, day: 10 }, 1, confirmed, nowLate)
    const starts = day!.slots.map(s => localParts(new Date(s.start), 'America/Monterrey').minutes / 60)
    expect(starts).toEqual([11, 12, 13, 14])
  })

  it('handles spring-forward days: skips nonexistent times and keeps wall-clock hours', () => {
    const r = rules('America/New_York', { hours: allWeek(60, 5 * 60) }) // 01:00–05:00 local
    const [day] = availableSlots(r, { year: 2026, month: 3, day: 8 }, 1, [], new Date('2026-01-01T00:00:00Z'))
    const local = day!.slots.map(s => localParts(new Date(s.start), 'America/New_York').minutes / 60)
    expect(local).toEqual([1, 3, 4]) // 02:00 does not exist
  })

  it('handles fall-back days without duplicating slots', () => {
    const r = rules('America/New_York', { hours: allWeek(0, 4 * 60) })
    const [day] = availableSlots(r, { year: 2026, month: 11, day: 1 }, 1, [], new Date('2026-01-01T00:00:00Z'))
    const starts = day!.slots.map(s => s.start)
    expect(new Set(starts).size).toBe(starts.length)
    expect(day!.slots.length).toBe(4)
  })

  it('respects the booking horizon', () => {
    const latest = new Date('2026-12-10T18:00:00Z')
    const [day] = availableSlots(rules('America/Monterrey'), { year: 2026, month: 12, day: 10 }, 1, [], now, 60, latest)
    expect(day!.slots.every(s => new Date(s.start) <= latest)).toBe(true)
    expect(day!.slots).toHaveLength(4)
  })
})
