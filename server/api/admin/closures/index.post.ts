import { z } from 'zod'
import { addClosure } from '../../../lib/salon'

const BodySchema = z.object({
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  reason: z.string().trim().max(200).default(''),
}).refine(b => new Date(b.endsAt) > new Date(b.startsAt), { message: 'El fin debe ser posterior al inicio.', path: ['endsAt'] })

/** Adding a closure never moves or cancels existing confirmed appointments. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin')
  const body = await parseBody(event, BodySchema)
  const c = await addClosure({ start: new Date(body.startsAt), end: new Date(body.endsAt) }, body.reason, user.id)
  setResponseStatus(event, 201)
  return { id: c.id, startsAt: c.start.toISOString(), endsAt: c.end.toISOString(), reason: c.reason }
})
