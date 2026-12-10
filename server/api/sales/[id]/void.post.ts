import { z } from 'zod'
import { voidSale } from '../../../lib/sales'

const BodySchema = z.object({ reason: z.string().trim().min(3, 'Explica el motivo de la anulación.').max(500) })

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin', 'accountant')
  const id = parseParam(event, 'id', z.uuid())
  const { reason } = await parseBody(event, BodySchema)
  try {
    return await voidSale(id, reason, { id: user.id, email: user.email })
  }
  catch (error) {
    rethrowSale(error)
  }
})
