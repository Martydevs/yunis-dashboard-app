import { TZDate } from '@date-fns/tz'

/**
 * Pure scheduling rules. All instants are UTC `Date`s; business hours are local wall-clock
 * minutes in the salon timezone. Nothing here depends on the server's own timezone.
 */

export interface BusinessHoursInterval {
  weekday: number // 0 = Sunday … 6 = Saturday
  opensMin: number // minutes since local midnight
  closesMin: number
}

export interface Interval {
  start: Date
  end: Date
}

export interface ScheduleRules {
  timezone: string
  appointmentMinutes: number
  hours: BusinessHoursInterval[]
  closures: Interval[]
}

export interface LocalParts {
  year: number
  month: number // 1-12
  day: number
  weekday: number
  minutes: number // minutes since local midnight
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  }
  catch {
    return false
  }
}

export function localParts(instant: Date, timezone: string): LocalParts {
  const d = new TZDate(instant.getTime(), timezone)
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    weekday: d.getDay(),
    minutes: d.getHours() * 60 + d.getMinutes(),
  }
}

/**
 * Converts a local wall-clock time to a UTC instant. Returns null when the wall time does not
 * exist in that zone (daylight-saving gap). Ambiguous times (fall-back overlap) resolve to the
 * earlier instant.
 */
export function zonedTimeToUtc(year: number, month: number, day: number, minutes: number, timezone: string): Date | null {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const d = new TZDate(year, month - 1, day, h, m, 0, 0, timezone)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day || d.getHours() !== h || d.getMinutes() !== m) {
    return null
  }
  // Earlier instant for ambiguous wall times: try one hour earlier with the same wall clock.
  const earlier = new Date(d.getTime() - 60 * 60 * 1000)
  const p = localParts(earlier, timezone)
  if (p.year === year && p.month === month && p.day === day && p.minutes === minutes) return earlier
  return new Date(d.getTime())
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}

export type IntervalProblem = 'invalid' | 'outside_hours' | 'closure' | 'past'

export const PROBLEM_MESSAGES: Record<IntervalProblem | 'conflict' | 'horizon', string> = {
  invalid: 'El horario no es válido.',
  outside_hours: 'El horario está fuera del horario de atención del salón.',
  closure: 'El salón está cerrado en ese horario.',
  past: 'El horario ya pasó.',
  conflict: 'Ese horario ya está ocupado por otra cita confirmada.',
  horizon: 'Esa fecha está fuera del periodo disponible para reservar.',
}

/**
 * Checks that the full interval lies inside one business-hours interval of its local day and
 * does not touch any closure. Wall-clock comparison keeps DST days correct.
 */
export function intervalProblem(interval: Interval, rules: Pick<ScheduleRules, 'timezone' | 'hours' | 'closures'>): Exclude<IntervalProblem, 'past'> | null {
  const { start, end } = interval
  if (!(start instanceof Date) || !(end instanceof Date) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 'invalid'
  }
  const s = localParts(start, rules.timezone)
  const e = localParts(end, rules.timezone)
  // End may land exactly on local midnight only if hours close at 24:00, which `time` cannot express.
  const sameDay = s.year === e.year && s.month === e.month && s.day === e.day
  if (!sameDay) return 'outside_hours'
  const fits = rules.hours.some(h => h.weekday === s.weekday && h.opensMin <= s.minutes && e.minutes <= h.closesMin)
  if (!fits) return 'outside_hours'
  if (rules.closures.some(c => overlaps(interval, c))) return 'closure'
  return null
}

export interface DaySlots {
  date: string // YYYY-MM-DD (salon local)
  slots: { start: string, end: string }[]
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function localDateKey(p: Pick<LocalParts, 'year' | 'month' | 'day'>): string {
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** Adds whole days to a local calendar date (no timezone involved). */
export function addDays(date: { year: number, month: number, day: number }, days: number) {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days))
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() }
}

export function parseDateKey(key: string): { year: number, month: number, day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return { year, month, day }
}

/**
 * Available slot starts for `days` local days starting at `from`. Slots step by the appointment
 * duration inside each business-hours interval, skipping DST-nonexistent times, closures, the past
 * (and `minLeadMinutes`), and confirmed appointments. Pending requests do not block slots.
 */
export function availableSlots(
  rules: ScheduleRules,
  from: { year: number, month: number, day: number },
  days: number,
  confirmed: Interval[],
  now: Date,
  minLeadMinutes = 60,
  latest?: Date,
): DaySlots[] {
  const out: DaySlots[] = []
  const earliest = new Date(now.getTime() + minLeadMinutes * 60_000)
  const durationMs = rules.appointmentMinutes * 60_000
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i)
    const day: DaySlots = { date: localDateKey(date), slots: [] }
    const intervals = rules.hours.filter(h => h.weekday === date.weekday).sort((a, b) => a.opensMin - b.opensMin)
    for (const h of intervals) {
      for (let t = h.opensMin; t + rules.appointmentMinutes <= h.closesMin; t += rules.appointmentMinutes) {
        const start = zonedTimeToUtc(date.year, date.month, date.day, t, rules.timezone)
        if (!start) continue
        const slot = { start, end: new Date(start.getTime() + durationMs) }
        if (slot.start < earliest) continue
        if (latest && slot.start > latest) continue
        if (intervalProblem(slot, rules)) continue
        if (confirmed.some(c => overlaps(slot, c))) continue
        day.slots.push({ start: slot.start.toISOString(), end: slot.end.toISOString() })
      }
    }
    out.push(day)
  }
  return out
}

/** "HH:MM[:SS]" → minutes since midnight. */
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export function minutesToTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}
