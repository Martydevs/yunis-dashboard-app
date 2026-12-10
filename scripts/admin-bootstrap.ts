// Usage: bun run admin:bootstrap <email>
// Grants administrator to the FIRST administrator. Refuses once any administrator exists.
// The person must have signed in once with their email code so the account exists.
import { bootstrapFirstAdmin } from '../server/lib/roles'
import { closePool } from '../server/utils/db'

const [email] = process.argv.slice(2)
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Uso: bun run admin:bootstrap <correo>')
  process.exit(1)
}
try {
  const user = await bootstrapFirstAdmin(email)
  console.log(`✓ ${user.email} es el primer administrador.`)
}
catch (error) {
  console.error(`✗ ${(error as Error).message}`)
  process.exitCode = 1
}
finally {
  await closePool()
}
