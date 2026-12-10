import { z } from 'zod'
import { imageFor } from '../../../lib/designs'

/**
 * Public image endpoint. Publication is checked on every request, so after unpublishing the
 * same URL returns 404 with no bytes. Responses are never cacheable.
 */
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store, max-age=0')
  const id = parseParam(event, 'id', z.uuid())
  const image = await imageFor(id, true)
  if (!image) fail(404, 'Imagen no disponible.')
  return streamImage(event, image.key, image.contentType)
})
