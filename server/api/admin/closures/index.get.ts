import { loadClosures } from '../../../lib/salon'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const items = await loadClosures(getPool())
  return { items: items.map(c => ({ id: c.id, startsAt: c.start.toISOString(), endsAt: c.end.toISOString(), reason: c.reason })) }
})
