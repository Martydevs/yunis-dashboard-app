import { z } from 'zod'
import { imageFor } from '../../../../lib/designs'

/** Admin preview (includes drafts). */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  const image = await imageFor(id, false)
  if (!image) fail(404, 'Imagen no disponible.')
  return streamImage(event, image.key, image.contentType)
})
