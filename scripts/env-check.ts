// Usage: bun run env:check — validates provider variables without connecting.
import { REQUIRED_GROUPS, validateEnv } from '../server/utils/env'

const errors = validateEnv(REQUIRED_GROUPS)
const emailErrors = validateEnv(['email'])
for (const e of errors) console.error(`✗ ${e}`)
for (const e of emailErrors) console.warn(`! ${e} (solo necesario si activas el webhook send.otp de Neon Auth)`)
if (errors.length) process.exitCode = 1
else console.log('✓ Variables obligatorias válidas (base de datos, Neon Auth, almacenamiento)')
