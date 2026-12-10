import { listPending } from '../../../lib/appointments'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return { items: await listPending() }
})
