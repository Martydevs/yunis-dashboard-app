import { z } from 'zod'
import { requestAppointment } from '../../lib/appointments'

const BodySchema = z.object({
  startsAt: z.iso.datetime({ offset: true, message: 'Selecciona un horario válido.' }),
  notes: z.string().trim().max(1000, 'Máximo 1000 caracteres.').default(''),
  designId: z.uuid().nullish(),
})

/** Authenticated clients request a time; the request starts pending. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'client')
  const body = await parseBody(event, BodySchema)
  try {
    setResponseStatus(event, 201)
    return await requestAppointment({
      client: { id: user.id, name: user.name, email: user.email },
      startsAt: new Date(body.startsAt),
      notes: body.notes,
      designId: body.designId ?? null,
    })
  }
  catch (error) {
    rethrowSchedule(error)
  }
})
