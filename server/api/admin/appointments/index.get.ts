import { z } from 'zod'
import { listAppointments } from '../../../lib/appointments'

const QuerySchema = z.object({
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
  cancelled: z.enum(['0', '1']).default('1'),
}).refine(q => new Date(q.to) > new Date(q.from) && new Date(q.to).getTime() - new Date(q.from).getTime() <= 62 * 86_400_000, 'Rango inválido (máximo 62 días).')

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const q = parseQuery(event, QuerySchema)
  return { items: await listAppointments({ start: new Date(q.from), end: new Date(q.to) }, q.cancelled === '1') }
})
