import pg from 'pg'
import { getEnv } from './env'

let pool: pg.Pool | undefined

/**
 * pg currently treats sslmode=require as verify-full and warns that this will change.
 * Pin the secure behaviour explicitly (Neon uses publicly trusted certificates).
 */
export function normalizeConnectionString(url: string): string {
  const parsed = new URL(url)
  const mode = parsed.searchParams.get('sslmode')
  if (mode === 'require' || mode === 'prefer' || mode === 'verify-ca') parsed.searchParams.set('sslmode', 'verify-full')
  return parsed.toString()
}

export function getPool(): pg.Pool {
  if (!pool) {
    const { NUXT_DATABASE_URL } = getEnv('database')
    pool = new pg.Pool({
      connectionString: normalizeConnectionString(NUXT_DATABASE_URL),
      max: Number(process.env.NUXT_DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
    })
  }
  return pool
}

export type Queryable = Pick<pg.PoolClient, 'query'>

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  client: Queryable = getPool(),
): Promise<pg.QueryResult<T>> {
  return client.query<T>(text, params)
}

/** Run `fn` inside a single transaction; rolls back on any thrown error. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  }
  catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  }
  finally {
    client.release()
  }
}

/** Postgres error codes we translate into domain errors. */
export const PG = {
  exclusionViolation: '23P01',
  uniqueViolation: '23505',
  checkViolation: '23514',
  foreignKeyViolation: '23503',
} as const

export function pgCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined
}

export async function closePool(): Promise<void> {
  await pool?.end()
  pool = undefined
}
