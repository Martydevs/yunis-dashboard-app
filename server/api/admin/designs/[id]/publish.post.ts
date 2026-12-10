import { z } from 'zod'
import { setPublished } from '../../../../lib/designs'

const BodySchema = z.object({ published: z.boolean() })

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  const { published } = await parseBody(event, BodySchema)
  try {
    return await setPublished(id, published)
  }
  catch (error) {
    rethrowDesign(error)
  }
})
