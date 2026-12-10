import { createSale } from '../../lib/sales'

/** Manual record only: no payment or banking operation is performed. */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin', 'accountant')
  const input = await toSaleInput(await parseBody(event, SaleBodySchema))
  setResponseStatus(event, 201)
  return createSale(input, { id: user.id, email: user.email })
})
