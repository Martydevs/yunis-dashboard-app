import { loadSettings } from '../../lib/salon'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return loadSettings()
})
