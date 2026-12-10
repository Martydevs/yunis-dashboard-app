import { TZDate } from '@date-fns/tz'

/** All display uses the salon timezone, never the browser's. */

export function formatDateTime(iso: string, timeZone: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'full', timeStyle: 'short' }): string {
  return new Intl.DateTimeFormat('es-MX', { ...opts, timeZone }).format(new Date(iso))
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(iso))
}

export function formatDateKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('es-MX', { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y!, m! - 1, d!)))
}

export function formatMoney(minor: number, currency: string): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(minor / 100)
}

/**
 * UTC instant → a browser-local Date whose wall clock equals the salon wall clock.
 * Needed because the free SVAR calendar edition only understands local Dates.
 */
export function toSalonWallDate(iso: string | Date, timeZone: string): Date {
  const z = new TZDate(new Date(iso).getTime(), timeZone)
  return new Date(z.getFullYear(), z.getMonth(), z.getDate(), z.getHours(), z.getMinutes(), 0, 0)
}

/** Inverse of {@link toSalonWallDate}: salon wall-clock (as browser-local Date) → UTC ISO. */
export function fromSalonWallDate(wall: Date, timeZone: string): string {
  return new Date(new TZDate(wall.getFullYear(), wall.getMonth(), wall.getDate(), wall.getHours(), wall.getMinutes(), 0, 0, timeZone).getTime()).toISOString()
}

/** "YYYY-MM-DDTHH:mm" (datetime-local input, salon wall clock) → UTC ISO. */
export function salonInputToIso(value: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!m) return null
  const [, y, mo, d, h, mi] = m.map(Number) as number[]
  return new Date(new TZDate(y!, mo! - 1, d!, h!, mi!, 0, 0, timeZone).getTime()).toISOString()
}

/** UTC ISO → "YYYY-MM-DDTHH:mm" in salon wall clock for datetime-local inputs. */
export function isoToSalonInput(iso: string, timeZone: string): string {
  const z = new TZDate(new Date(iso).getTime(), timeZone)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${z.getFullYear()}-${p(z.getMonth() + 1)}-${p(z.getDate())}T${p(z.getHours())}:${p(z.getMinutes())}`
}

export const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const

export const STATUS_LABELS = {
  pending: 'Pendiente de confirmación',
  confirmed: 'Confirmada',
  cancelled: 'Cancelada',
} as const

export const STATUS_BADGES = {
  pending: 'badge-warning',
  confirmed: 'badge-success',
  cancelled: 'badge-ghost',
} as const
