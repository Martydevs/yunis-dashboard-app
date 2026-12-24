import type { BusinessHoursDto } from '#shared/types'

/** Monday-first order for a Mexican week (0 = Domingo .. 6 = Sábado). */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const
export const WORKWEEK_DAYS = [1, 2, 3, 4, 5] as const

export const DEFAULT_OPENS_MIN = 10 * 60
export const DEFAULT_CLOSES_MIN = 19 * 60
export const MINUTES_PER_DAY = 24 * 60
export const MAX_BUSINESS_HOURS_INTERVALS = 50

export interface HoursRow {
  uid: number
  weekday: number
  opensMin: number | null
  closesMin: number | null
}

export interface HoursSnapshotInterval {
  opensMin: number | null
  closesMin: number | null
}

export interface HoursRowError {
  opensInvalid: boolean
  closesInvalid: boolean
  messages: string[]
}

export interface HoursValidationResult {
  valid: boolean
  rowErrors: Record<number, HoursRowError>
  invalidDays: Set<number>
  globalError: string | null
  firstErrorMessage: string | null
}

export const HOURS_ERROR_MESSAGES = {
  empty: 'Indica hora de apertura y cierre.',
  closeBeforeOpen: 'La hora de cierre debe ser posterior a la de apertura.',
  closeAtMidnight: 'La hora de cierre debe ser antes de medianoche.',
  overlap: 'Los horarios de un mismo día no pueden traslaparse.',
  maxIntervals: `Puedes configurar como máximo ${MAX_BUSINESS_HOURS_INTERVALS} intervalos en total.`,
} as const

/** Formats minutes since midnight into "HH:MM" for native time inputs; returns "" when empty/invalid. */
export function formatMinutesToTime(min: number | null): string {
  if (min === null || !Number.isInteger(min) || min < 0 || min >= MINUTES_PER_DAY) return ''
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

/** Parses an HTML time input value ("HH:MM") into minutes since midnight, or null when empty/invalid. */
export function parseTimeToMinutes(value: string): number | null {
  const trimmed = value.trim()
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null
  }
  return hours * 60 + minutes
}

/** Validates business-hours rows with the same rules enforced by PUT /api/admin/settings. */
export function validateBusinessHours(rows: readonly HoursRow[]): HoursValidationResult {
  const rowErrors: Record<number, HoursRowError> = {}
  const invalidDays = new Set<number>()

  const pushError = (row: HoursRow, message: string, opensInvalid: boolean, closesInvalid: boolean) => {
    const existing = rowErrors[row.uid]
    if (!existing) {
      rowErrors[row.uid] = {
        opensInvalid,
        closesInvalid,
        messages: [message],
      }
    }
    else {
      existing.opensInvalid ||= opensInvalid
      existing.closesInvalid ||= closesInvalid
      if (!existing.messages.includes(message)) {
        existing.messages.push(message)
      }
    }
    invalidDays.add(row.weekday)
  }

  for (const row of rows) {
    if (row.opensMin === null || row.closesMin === null) {
      pushError(row, HOURS_ERROR_MESSAGES.empty, row.opensMin === null, row.closesMin === null)
      continue
    }
    if (row.closesMin >= MINUTES_PER_DAY) {
      pushError(row, HOURS_ERROR_MESSAGES.closeAtMidnight, false, true)
    }
    if (row.closesMin <= row.opensMin) {
      pushError(row, HOURS_ERROR_MESSAGES.closeBeforeOpen, true, true)
    }
  }

  // Overlap check per weekday (mirrors server/api/admin/settings.put.ts).
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i]!
    if (a.opensMin === null || a.closesMin === null || a.closesMin <= a.opensMin || a.closesMin >= MINUTES_PER_DAY) {
      continue
    }
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j]!
      if (a.weekday !== b.weekday) continue
      if (b.opensMin === null || b.closesMin === null || b.closesMin <= b.opensMin || b.closesMin >= MINUTES_PER_DAY) {
        continue
      }
      if (a.opensMin < b.closesMin && b.opensMin < a.closesMin) {
        pushError(a, HOURS_ERROR_MESSAGES.overlap, true, true)
        pushError(b, HOURS_ERROR_MESSAGES.overlap, true, true)
      }
    }
  }

  const globalError = rows.length > MAX_BUSINESS_HOURS_INTERVALS ? HOURS_ERROR_MESSAGES.maxIntervals : null

  let firstErrorMessage: string | null = globalError
  if (!firstErrorMessage) {
    for (const weekday of WEEKDAY_ORDER) {
      for (const row of rows) {
        if (row.weekday !== weekday) continue
        const err = rowErrors[row.uid]
        if (err?.messages.length) {
          firstErrorMessage = err.messages[0]!
          break
        }
      }
      if (firstErrorMessage) break
    }
  }

  return {
    valid: Object.keys(rowErrors).length === 0 && globalError === null,
    rowErrors,
    invalidDays,
    globalError,
    firstErrorMessage,
  }
}

/**
 * Deep-clones the intervals of `sourceWeekday` onto every weekday in `targetWeekdays`,
 * replacing existing intervals on those target weekdays and preserving all other days.
 */
export function copyDaySchedule(
  rows: readonly HoursRow[],
  sourceWeekday: number,
  targetWeekdays: readonly number[],
  allocateUid: () => number,
): HoursRow[] {
  const targets = new Set(targetWeekdays.filter(d => d !== sourceWeekday))
  if (targets.size === 0) return [...rows]

  const sourceIntervals = rows
    .filter(row => row.weekday === sourceWeekday)
    .map(row => ({ opensMin: row.opensMin, closesMin: row.closesMin }))

  if (sourceIntervals.length === 0) return [...rows]

  const preserved = rows.filter(row => !targets.has(row.weekday))
  const cloned: HoursRow[] = []
  for (const weekday of WEEKDAY_ORDER) {
    if (!targets.has(weekday)) continue
    for (const interval of sourceIntervals) {
      cloned.push({
        uid: allocateUid(),
        weekday,
        opensMin: interval.opensMin,
        closesMin: interval.closesMin,
      })
    }
  }

  return [...preserved, ...cloned]
}

/** Converts local editor rows into BusinessHoursDto payloads for the v-model contract. */
export function rowsToBusinessHours(rows: readonly HoursRow[]): BusinessHoursDto[] {
  return rows.map(row => ({
    weekday: row.weekday,
    // Keep -1 as sentinel when empty so even direct API submission fails Minute.min(0) validation.
    opensMin: row.opensMin ?? -1,
    closesMin: row.closesMin ?? -1,
  }))
}
