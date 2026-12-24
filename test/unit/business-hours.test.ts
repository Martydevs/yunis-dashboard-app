import { describe, expect, it } from 'vitest'
import {
  copyDaySchedule,
  formatMinutesToTime,
  HOURS_ERROR_MESSAGES,
  type HoursRow,
  parseTimeToMinutes,
  rowsToBusinessHours,
  validateBusinessHours,
} from '../../app/utils/business-hours'

function row(uid: number, weekday: number, opensMin: number | null, closesMin: number | null): HoursRow {
  return { uid, weekday, opensMin, closesMin }
}

describe('formatMinutesToTime and parseTimeToMinutes', () => {
  it('formats valid minutes as HH:MM and returns empty string for null or out-of-range', () => {
    expect(formatMinutesToTime(0)).toBe('00:00')
    expect(formatMinutesToTime(10 * 60)).toBe('10:00')
    expect(formatMinutesToTime(19 * 60 + 30)).toBe('19:30')
    expect(formatMinutesToTime(23 * 60 + 59)).toBe('23:59')
    expect(formatMinutesToTime(null)).toBe('')
    expect(formatMinutesToTime(-1)).toBe('')
    expect(formatMinutesToTime(24 * 60)).toBe('')
  })

  it('parses HH:MM strings and rejects empty or invalid inputs instead of coercing to 00:00', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0)
    expect(parseTimeToMinutes('10:15')).toBe(615)
    expect(parseTimeToMinutes('23:45')).toBe(1425)
    expect(parseTimeToMinutes('')).toBeNull()
    expect(parseTimeToMinutes('   ')).toBeNull()
    expect(parseTimeToMinutes('24:00')).toBeNull()
    expect(parseTimeToMinutes('12:60')).toBeNull()
    expect(parseTimeToMinutes('bad')).toBeNull()
  })
})

describe('validateBusinessHours', () => {
  it('accepts valid non-overlapping and touching intervals on the same day', () => {
    const result = validateBusinessHours([
      row(1, 1, 9 * 60, 14 * 60),
      row(2, 1, 14 * 60, 19 * 60),
      row(3, 2, 10 * 60, 18 * 60),
    ])
    expect(result.valid).toBe(true)
    expect(result.rowErrors).toEqual({})
    expect(result.invalidDays.size).toBe(0)
    expect(result.firstErrorMessage).toBeNull()
  })

  it('flags empty/cleared open or close times individually', () => {
    const result = validateBusinessHours([
      row(1, 1, null, 18 * 60),
      row(2, 2, 10 * 60, null),
    ])
    expect(result.valid).toBe(false)
    expect(result.rowErrors[1]).toEqual({
      opensInvalid: true,
      closesInvalid: false,
      messages: [HOURS_ERROR_MESSAGES.empty],
    })
    expect(result.rowErrors[2]).toEqual({
      opensInvalid: false,
      closesInvalid: true,
      messages: [HOURS_ERROR_MESSAGES.empty],
    })
    expect(result.invalidDays).toEqual(new Set([1, 2]))
  })

  it('flags closing time earlier than or equal to opening time', () => {
    const result = validateBusinessHours([
      row(1, 1, 18 * 60, 10 * 60),
      row(2, 2, 12 * 60, 12 * 60),
    ])
    expect(result.valid).toBe(false)
    expect(result.rowErrors[1]?.messages).toContain(HOURS_ERROR_MESSAGES.closeBeforeOpen)
    expect(result.rowErrors[2]?.messages).toContain(HOURS_ERROR_MESSAGES.closeBeforeOpen)
  })

  it('flags closing time at or past midnight', () => {
    const result = validateBusinessHours([
      row(1, 1, 10 * 60, 24 * 60),
    ])
    expect(result.valid).toBe(false)
    expect(result.rowErrors[1]?.closesInvalid).toBe(true)
    expect(result.rowErrors[1]?.messages).toContain(HOURS_ERROR_MESSAGES.closeAtMidnight)
  })

  it('flags overlapping intervals on the same day without affecting other days', () => {
    const result = validateBusinessHours([
      row(1, 1, 10 * 60, 15 * 60),
      row(2, 1, 14 * 60, 19 * 60),
      row(3, 2, 10 * 60, 19 * 60),
    ])
    expect(result.valid).toBe(false)
    expect(result.rowErrors[1]?.messages).toEqual([HOURS_ERROR_MESSAGES.overlap])
    expect(result.rowErrors[2]?.messages).toEqual([HOURS_ERROR_MESSAGES.overlap])
    expect(result.rowErrors[3]).toBeUndefined()
    expect(result.invalidDays).toEqual(new Set([1]))
  })
})

describe('copyDaySchedule', () => {
  it('deep-clones source intervals to selected targets with fresh uids and preserves untouched days', () => {
    let uid = 10
    const initial: HoursRow[] = [
      row(1, 1, 9 * 60, 13 * 60),
      row(2, 1, 15 * 60, 19 * 60),
      row(3, 2, 10 * 60, 18 * 60),
      row(4, 6, 11 * 60, 16 * 60),
    ]

    const next = copyDaySchedule(initial, 1, [1, 2, 3], () => ++uid)

    // Monday (source) keeps original rows & uids
    expect(next.filter(r => r.weekday === 1)).toEqual([initial[0], initial[1]])
    // Saturday (untouched) preserved
    expect(next.filter(r => r.weekday === 6)).toEqual([initial[3]])
    // Tuesday & Wednesday replaced with fresh uids
    const tuesday = next.filter(r => r.weekday === 2)
    const wednesday = next.filter(r => r.weekday === 3)
    expect(tuesday).toHaveLength(2)
    expect(wednesday).toHaveLength(2)
    expect(tuesday.map(r => [r.opensMin, r.closesMin])).toEqual([[540, 780], [900, 1140]])
    expect(wednesday.map(r => [r.opensMin, r.closesMin])).toEqual([[540, 780], [900, 1140]])
    expect(new Set(next.map(r => r.uid)).size).toBe(next.length)
  })
})

describe('rowsToBusinessHours', () => {
  it('converts valid rows and preserves -1 sentinel for null fields', () => {
    expect(rowsToBusinessHours([
      row(1, 1, 600, 1140),
      row(2, 2, null, 1140),
    ])).toEqual([
      { weekday: 1, opensMin: 600, closesMin: 1140 },
      { weekday: 2, opensMin: -1, closesMin: 1140 },
    ])
  })
})
