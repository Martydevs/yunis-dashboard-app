import { z } from 'zod'
import { saleAudit } from '../../../lib/sales'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin', 'accountant')
  const id = parseParam(event, 'id', z.uuid())
  return { items: await saleAudit(id) }
})
