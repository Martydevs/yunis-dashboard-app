// Usage: bun run storage:check — verifies the configured bucket exists and denies anonymous reads.
import { assertPrivateBucket } from '../server/lib/storage'

try {
  await assertPrivateBucket()
  console.log(`✓ Bucket "${process.env.NUXT_BUCKET}" es privado (lectura anónima denegada).`)
}
catch (error) {
  console.error(`✗ ${(error as Error).message}`)
  process.exitCode = 1
}
process.exit()
