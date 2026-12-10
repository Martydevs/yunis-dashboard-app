import { z } from 'zod'
import { removeClosure } from '../../../lib/salon'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  if (!(await removeClosure(id))) fail(404, 'El cierre no existe.')
  return { ok: true }
})
