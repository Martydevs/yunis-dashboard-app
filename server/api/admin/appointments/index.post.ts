import { z } from 'zod'
import { createConfirmed } from '../../../lib/appointments'

const BodySchema = z.object({
  clientName: z.string().trim().min(1, 'Escribe el nombre de la clienta o cliente.').max(120),
  clientEmail: z.email('Correo no válido.').max(254).nullish().or(z.literal('').transform(() => null)),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(1000).default(''),
}).refine(b => new Date(b.endsAt) > new Date(b.startsAt), { message: 'El fin debe ser posterior al inicio.', path: ['endsAt'] })

/** Staff create confirmed appointments (validated against current hours and closures). */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin')
  const b = await parseBody(event, BodySchema)
  try {
    const appt = await createConfirmed({
      clientName: b.clientName,
      clientEmail: b.clientEmail ?? null,
      start: new Date(b.startsAt),
      end: new Date(b.endsAt),
      notes: b.notes,
    }, user.id)
    setResponseStatus(event, 201)
    return appt
  }
  catch (error) {
    rethrowSchedule(error)
  }
})
