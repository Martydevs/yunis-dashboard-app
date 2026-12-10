// Usage: bun run db:migrate
import { fileURLToPath } from 'node:url'
import { runMigrations } from '../server/db/migrate'
import { closePool, getPool } from '../server/utils/db'

const dir = fileURLToPath(new URL('../server/db/migrations', import.meta.url))

try {
  const { applied, skipped } = await runMigrations(getPool(), dir)
  console.log(`Migraciones aplicadas: ${applied.length ? applied.join(', ') : 'ninguna'}`)
  console.log(`Ya aplicadas: ${skipped.length}`)
}
catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
finally {
  await closePool()
}
