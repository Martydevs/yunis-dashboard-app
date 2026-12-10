import { z } from 'zod'
import { saveSettings } from '../../lib/salon'
import { isValidTimezone } from '../../lib/schedule'

const Minute = z.number().int().min(0).max(24 * 60)
const BodySchema = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre del salón.').max(120),
  timezone: z.string().refine(isValidTimezone, 'Zona horaria no válida.'),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Usa un código de moneda de 3 letras (p. ej. MXN).'),
  appointmentMinutes: z.number().int().min(15, 'Mínimo 15 minutos.').max(480, 'Máximo 8 horas.'),
  bookingHorizonDays: z.number().int().min(1).max(365),
  hours: z.array(z.object({ weekday: z.number().int().min(0).max(6), opensMin: Minute, closesMin: Minute }))
    .max(50)
    .refine(list => list.every(h => h.closesMin > h.opensMin), 'La hora de cierre debe ser posterior a la de apertura.')
    .refine(list => list.every(h => h.closesMin < 24 * 60), 'La hora de cierre debe ser antes de medianoche.')
    .refine((list) => {
      for (const a of list) {
        for (const b of list) {
          if (a !== b && a.weekday === b.weekday && a.opensMin < b.closesMin && b.opensMin < a.closesMin) return false
        }
      }
      return true
    }, 'Los horarios de un mismo día no pueden traslaparse.'),
})

/** Changing hours never moves or cancels existing appointments. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin')
  const body = await parseBody(event, BodySchema)
  return saveSettings(body, user.id)
})
