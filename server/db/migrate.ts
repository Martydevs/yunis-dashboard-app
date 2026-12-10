import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type pg from 'pg'

const MIGRATION_LOCK = 7_310_001 // arbitrary app-wide advisory lock id

export interface MigrationResult {
  applied: string[]
  skipped: string[]
}

/**
 * Applies `*.sql` files in lexical order, each in its own transaction, recording them in
 * `schema_migrations`. A session advisory lock prevents concurrent runners.
 */
export async function runMigrations(pool: pg.Pool, dir: string): Promise<MigrationResult> {
  const client = await pool.connect()
  const result: MigrationResult = { applied: [], skipped: [] }
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK])
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`)
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations')
    const done = new Set(rows.map(r => r.name))
    const files = (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()
    for (const file of files) {
      if (done.has(file)) {
        result.skipped.push(file)
        continue
      }
      const sql = await readFile(join(dir, file), 'utf8')
      try {
        await client.query('BEGIN')
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
        await client.query('COMMIT')
        result.applied.push(file)
      }
      catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        throw new Error(`La migración ${file} falló: ${(error as Error).message}`)
      }
    }
    return result
  }
  finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => {})
    client.release()
  }
}
