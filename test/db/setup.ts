/**
 * DB test harness (Neon dev branch from .env.development).
 *
 * Each test file runs in its own throwaway schema: a direct (non-pooled) connection with
 * `search_path=<schema>,public` so all app tables are isolated, while `neon_auth` (users) is
 * shared and test users are deleted afterwards. Import this module BEFORE any server module.
 */
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const base = process.env.NUXT_DATABASE_URL
if (!base) throw new Error('NUXT_DATABASE_URL missing: DB tests need .env.development (Neon dev branch).')

export const SCHEMA = `test_${randomUUID().replace(/-/g, '').slice(0, 12)}`

function directUrl(raw: string, searchPath?: string) {
  const u = new URL(raw)
  u.hostname = u.hostname.replace('-pooler', '') // PgBouncer does not accept startup options
  u.searchParams.set('sslmode', 'verify-full')
  u.searchParams.delete('channel_binding')
  if (searchPath) u.searchParams.set('options', `-c search_path=${searchPath}`)
  return u.toString()
}

// Everything the app imports from now on talks to the isolated schema.
process.env.NUXT_DATABASE_URL = directUrl(base, `${SCHEMA},public`)
process.env.NUXT_DATABASE_POOL_MAX = '6'

export const admin = new pg.Pool({ connectionString: directUrl(base), max: 2 })

export async function createSchemaAndMigrate() {
  await admin.query(`CREATE SCHEMA ${SCHEMA}`)
  const { runMigrations } = await import('../../server/db/migrate')
  const { getPool } = await import('../../server/utils/db')
  await runMigrations(getPool(), fileURLToPath(new URL('../../server/db/migrations', import.meta.url)))
}

const createdUsers: string[] = []

export interface TestUser { id: string, email: string, name: string }

/** Inserts a Neon Auth user row directly (dev branch only) to simulate a verified account. */
export async function createAuthUser(opts: { verified?: boolean, name?: string } = {}): Promise<TestUser> {
  const id = randomUUID()
  const email = `yunis-test-${id.slice(0, 8)}@example.com`
  const name = opts.name ?? `Test ${id.slice(0, 4)}`
  await admin.query(
    `INSERT INTO neon_auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, now(), now())`,
    [id, name, email, opts.verified ?? true],
  )
  createdUsers.push(id)
  return { id, email, name }
}

export async function teardown() {
  try {
    const { closePool } = await import('../../server/utils/db')
    await closePool()
  }
  finally {
    if (createdUsers.length) await admin.query('DELETE FROM neon_auth."user" WHERE id = ANY($1::uuid[])', [createdUsers])
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`)
    await admin.end()
  }
}

/** Runs SQL against the isolated schema. */
export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  const { getPool } = await import('../../server/utils/db')
  return getPool().query<T>(text, params)
}
