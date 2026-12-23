import type pg from 'pg'
import type { Role } from '../../shared/roles'
import { query, withTransaction } from '../utils/db'

/** Serializes every role mutation across all server instances (transaction-scoped). */
export const ROLE_MUTATION_LOCK = 7_310_002

export type RoleChangeErrorCode = 'not_found' | 'last_admin' | 'already_bootstrapped' | 'not_verified'

export class RoleChangeError extends Error {
  constructor(public readonly code: RoleChangeErrorCode, message: string) {
    super(message)
    this.name = 'RoleChangeError'
  }
}

export interface RoleChangeResult { id: string, email: string, role: Role }

interface AuthUserRow { id: string, email: string, emailVerified: boolean }

async function lockRoles(client: pg.PoolClient) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [ROLE_MUTATION_LOCK])
}

async function adminCount(client: pg.PoolClient): Promise<number> {
  const { rows } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM user_roles WHERE role = 'admin'`)
  return rows[0]?.n ?? 0
}

async function currentRole(client: pg.PoolClient, userId: string): Promise<Role> {
  const { rows } = await client.query<{ role: Role }>('SELECT role FROM user_roles WHERE user_id = $1', [userId])
  return rows[0]?.role ?? 'client'
}

async function findAuthUserById(client: pg.PoolClient, id: string): Promise<AuthUserRow | undefined> {
  const { rows } = await client.query<AuthUserRow>(
    'SELECT id::text, email, "emailVerified" FROM neon_auth."user" WHERE id = $1::uuid',
    [id],
  )
  return rows[0]
}

async function findAuthUserByEmail(client: pg.PoolClient, email: string): Promise<AuthUserRow | undefined> {
  const { rows } = await client.query<AuthUserRow>(
    'SELECT id::text, email, "emailVerified" FROM neon_auth."user" WHERE lower(email) = lower($1)',
    [email.trim()],
  )
  return rows[0]
}

async function writeRole(client: pg.PoolClient, userId: string, role: Role, actorId: string | null) {
  if (role === 'client') {
    await client.query('DELETE FROM user_roles WHERE user_id = $1', [userId])
    return
  }
  await client.query(
    `INSERT INTO user_roles (user_id, role, updated_by) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [userId, role, actorId],
  )
}

/**
 * Changes a user's role. All role mutations take the same advisory lock, so the
 * "at least one administrator" check and the write are atomic even under concurrency.
 */
export async function changeUserRole(targetId: string, newRole: Role, actorId: string): Promise<RoleChangeResult> {
  return withTransaction(async (client) => {
    await lockRoles(client)
    const target = await findAuthUserById(client, targetId)
    if (!target) throw new RoleChangeError('not_found', 'El usuario no existe.')
    const role = await currentRole(client, targetId)
    if (role === newRole) return { id: target.id, email: target.email, role }
    if (role === 'admin' && newRole !== 'admin' && (await adminCount(client)) <= 1) {
      throw new RoleChangeError('last_admin', 'Debe quedar al menos un administrador.')
    }
    await writeRole(client, targetId, newRole, actorId)
    return { id: target.id, email: target.email, role: newRole }
  })
}

/**
 * First-administrator bootstrap (operator command). Allowed only while no administrator
 * exists. The person must have an existing verified account (email/password or email OTP).
 */
export async function bootstrapFirstAdmin(email: string): Promise<RoleChangeResult> {
  return withTransaction(async (client) => {
    await lockRoles(client)
    if ((await adminCount(client)) > 0) {
      throw new RoleChangeError('already_bootstrapped', 'Ya existe un administrador. Usa `bun run admin:recover` si se perdió el acceso.')
    }
    const user = await findAuthUserByEmail(client, email)
    if (!user) throw new RoleChangeError('not_found', `No existe una cuenta con el correo ${email}. La persona debe crear su cuenta primero en /entrar.`)
    if (!user.emailVerified) throw new RoleChangeError('not_verified', 'La cuenta aún no ha verificado su correo.')
    await writeRole(client, user.id, 'admin', null)
    return { id: user.id, email: user.email, role: 'admin' }
  })
}

/**
 * Deployment-operator recovery: grant administrator to an existing verified account without an
 * administrator session. Restricted by requiring the deployment's database credentials.
 */
export async function recoverAdmin(email: string): Promise<RoleChangeResult> {
  return withTransaction(async (client) => {
    await lockRoles(client)
    const user = await findAuthUserByEmail(client, email)
    if (!user) throw new RoleChangeError('not_found', `No existe una cuenta con el correo ${email}.`)
    if (!user.emailVerified) {
      throw new RoleChangeError('not_verified', 'La cuenta aún no ha verificado su correo. Pide a la persona que verifique su correo o entre con un código primero.')
    }
    await writeRole(client, user.id, 'admin', null)
    return { id: user.id, email: user.email, role: 'admin' }
  })
}

/** Role for a Neon Auth user id; users without a stored staff role are clients. */
export async function roleFor(userId: string): Promise<Role> {
  const { rows } = await query<{ role: Role }>('SELECT role FROM user_roles WHERE user_id = $1', [userId])
  return rows[0]?.role ?? 'client'
}
