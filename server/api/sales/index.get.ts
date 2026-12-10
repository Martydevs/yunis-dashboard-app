import { z } from 'zod'
import { listSales } from '../../lib/sales'

const QuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  status: z.enum(['all', 'active', 'void']).default('all'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

/** Administrators and accountants only. */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin', 'accountant')
  const q = parseQuery(event, QuerySchema)
  if (q.from && q.to && q.from > q.to) fail(422, 'La fecha inicial debe ser anterior a la final.')
  return listSales({ ...q, pageSize: 25 })
})
