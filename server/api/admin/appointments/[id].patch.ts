import { z } from 'zod'
import { rescheduleAppointment, updateAppointmentDetails } from '../../../lib/appointments'

const BodySchema = z.object({
  startsAt: z.iso.datetime({ offset: true }).optional(),
  endsAt: z.iso.datetime({ offset: true }).optional(),
  clientName: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
}).refine(b => (b.startsAt === undefined) === (b.endsAt === undefined), 'Indica inicio y fin juntos.')
  .refine(b => !b.startsAt || !b.endsAt || new Date(b.endsAt) > new Date(b.startsAt), { message: 'El fin debe ser posterior al inicio.', path: ['endsAt'] })

/** Reschedule (validated) and/or edit details of a pending or confirmed appointment. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  const b = await parseBody(event, BodySchema)
  try {
    if (b.startsAt && b.endsAt) {
      return await rescheduleAppointment(id, { start: new Date(b.startsAt), end: new Date(b.endsAt), clientName: b.clientName, notes: b.notes }, user.id)
    }
    return await updateAppointmentDetails(id, { clientName: b.clientName, notes: b.notes })
  }
  catch (error) {
    rethrowSchedule(error)
  }
})
