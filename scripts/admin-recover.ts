// Usage: bun run admin:recover <email>
// Deployment-operator recovery: grants the administrator role to an existing, verified account.
import { recoverAdmin } from '../server/lib/roles'
import { closePool } from '../server/utils/db'

const [email] = process.argv.slice(2)
if (!email) {
  console.error('Uso: bun run admin:recover <correo>')
  process.exit(1)
}
try {
  const user = await recoverAdmin(email)
  console.log(`✓ ${user.email} ahora es administrador (${new Date().toISOString()}).`)
}
catch (error) {
  console.error(`✗ ${(error as Error).message}`)
  process.exitCode = 1
}
finally {
  await closePool()
}
