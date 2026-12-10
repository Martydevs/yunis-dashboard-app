import { z } from 'zod'
import { ROLES } from '../../../../../shared/roles'
import { changeUserRole, RoleChangeError } from '../../../../lib/roles'

const BodySchema = z.object({ role: z.enum(ROLES, { message: 'Rol inválido.' }) })

export default defineEventHandler(async (event) => {
  const actor = await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  const { role } = await parseBody(event, BodySchema)
  try {
    return await changeUserRole(id, role, actor.id)
  }
  catch (error) {
    if (error instanceof RoleChangeError) fail(error.code === 'not_found' ? 404 : 409, error.message)
    throw error
  }
})
