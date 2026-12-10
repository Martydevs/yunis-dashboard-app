import { z } from 'zod'
import { CLIENT_LEAD_MINUTES, confirmedIntervals } from '../lib/appointments'
import { loadRules } from '../lib/salon'
import { addDays, availableSlots, localParts, parseDateKey, zonedTimeToUtc } from '../lib/schedule'

const QuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  days: z.coerce.number().int().min(1).max(14).default(7),
  // Days after the salon's local today (used when `from` is absent).
  offset: z.coerce.number().int().min(0).max(366).default(0),
})

/** Public availability: open slots that do not overlap confirmed appointments. */
export default defineEventHandler(async (event) => {
  const { from, days, offset } = parseQuery(event, QuerySchema)
  const now = new Date()
  const db = getPool()
  const settings = (await loadRules(db, { start: now, end: now })).settings
  const today = localParts(now, settings.timezone)
  const start = (from && parseDateKey(from)) || addDays(today, offset)
  const end = addDays(start, days)
  const range = {
    start: zonedTimeToUtc(start.year, start.month, start.day, 0, settings.timezone) ?? now,
    end: zonedTimeToUtc(end.year, end.month, end.day, 0, settings.timezone) ?? new Date(now.getTime() + days * 86_400_000),
  }
  const { rules } = await loadRules(db, range)
  const latest = new Date(now.getTime() + settings.bookingHorizonDays * 86_400_000)
  const confirmed = await confirmedIntervals(range)
  return {
    timezone: settings.timezone,
    appointmentMinutes: settings.appointmentMinutes,
    days: availableSlots(rules, start, days, confirmed, now, CLIENT_LEAD_MINUTES, latest),
  }
})
