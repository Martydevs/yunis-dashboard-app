import { z } from 'zod'
import { updateSale } from '../../lib/sales'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin', 'accountant')
  const id = parseParam(event, 'id', z.uuid())
  const input = await toSaleInput(await parseBody(event, SaleBodySchema))
  try {
    return await updateSale(id, input, { id: user.id, email: user.email })
  }
  catch (error) {
    rethrowSale(error)
  }
})
