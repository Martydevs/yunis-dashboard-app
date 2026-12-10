import { listAllDesigns } from '../../../lib/designs'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return { items: await listAllDesigns() }
})
