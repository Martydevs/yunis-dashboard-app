import type { H3Event } from 'h3'
import type { Role } from '../../shared/roles'
import { getAuthSessionUser } from '../lib/neon-auth'
import { roleFor } from '../lib/roles'
import { fail } from './http'

export interface CurrentUser {
  id: string
  email: string
  name: string
  role: Role
}


/**
 * Resolves the Neon Auth session and re-reads the role from the database on every request,
 * so role changes take effect immediately. Cached per request on the event.
 */
export async function getCurrentUser(event: H3Event): Promise<CurrentUser | null> {
  if (event.context.currentUser !== undefined) return event.context.currentUser as CurrentUser | null
  const sessionUser = await getAuthSessionUser()
  const user: CurrentUser | null = sessionUser
    ? { id: sessionUser.id, email: sessionUser.email, name: sessionUser.name, role: await roleFor(sessionUser.id) }
    : null
  event.context.currentUser = user
  return user
}

export async function requireUser(event: H3Event): Promise<CurrentUser> {
  const user = await getCurrentUser(event)
  if (!user) fail(401, 'Inicia sesión para continuar.')
  return user
}

export async function requireRole(event: H3Event, ...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser(event)
  if (!roles.includes(user.role)) fail(403, 'No tienes permiso para realizar esta acción.')
  return user
}
