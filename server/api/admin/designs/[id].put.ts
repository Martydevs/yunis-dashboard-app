import { z } from 'zod'
import { updateDesign } from '../../../lib/designs'

/** Edit details and optionally replace the image (multipart). */
export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  const { fields, image } = await readDesignForm(event, false)
  try {
    return await updateDesign(id, fields, image)
  }
  catch (error) {
    rethrowDesign(error)
  }
})
