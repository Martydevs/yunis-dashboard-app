import { z } from 'zod'
import type { Role } from '../../../../shared/roles'

const QuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})
const PAGE_SIZE = 20

interface Row { id: string, email: string, name: string, role: Role, emailVerified: boolean, total: number }

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const { q, page } = parseQuery(event, QuerySchema)
  const pattern = q ? `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%` : null
  const { rows } = await query<Row>(
    `SELECT u.id::text, u.email, u.name, COALESCE(r.role, 'client') AS role, u."emailVerified",
            count(*) OVER()::int AS total
     FROM neon_auth."user" u
     LEFT JOIN user_roles r ON r.user_id = u.id
     WHERE $1::text IS NULL OR u.email ILIKE $1 OR u.name ILIKE $1
     ORDER BY (r.role IS NULL), u.email
     LIMIT $2 OFFSET $3`,
    [pattern, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  )
  return {
    items: rows.map(({ total: _total, ...user }) => user),
    total: rows[0]?.total ?? 0,
    page,
    pageSize: PAGE_SIZE,
  }
})
