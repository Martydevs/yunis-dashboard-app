import { createDesign } from '../../../lib/designs'

/** Admin upload: validated server-side; saved as a draft (unpublished). */
export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin')
  const { fields, image } = await readDesignForm(event, true)
  try {
    const design = await createDesign(fields, image!, user.id)
    setResponseStatus(event, 201)
    return design
  }
  catch (error) {
    console.error('[designs] create failed', (error as Error).message)
    rethrowDesign(error)
  }
})
