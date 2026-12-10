import { loadSettings } from '../lib/salon'

/** Public, non-sensitive salon configuration used by booking and display. */
export default defineEventHandler(async () => {
  const s = await loadSettings()
  return {
    name: s.name,
    timezone: s.timezone,
    currency: s.currency,
    appointmentMinutes: s.appointmentMinutes,
    bookingHorizonDays: s.bookingHorizonDays,
    hours: s.hours,
  }
})
