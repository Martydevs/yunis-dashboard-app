import { z } from 'zod'
import { listPublished } from '../../lib/designs'

const QuerySchema = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1) })

/** Public catalog: published designs only; never cached. */
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store, max-age=0')
  const { page } = parseQuery(event, QuerySchema)
  return listPublished(page, 12)
})
