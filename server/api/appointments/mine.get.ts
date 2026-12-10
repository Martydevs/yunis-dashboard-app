import { listForClient } from '../../lib/appointments'

/** The signed-in user's own appointments only. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  return { items: await listForClient(user.id) }
})
