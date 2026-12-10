// Usage: bun run storage:cleanup [--dry-run]
// Deletes objects under designs/ that no design references and are older than 1 hour
// (failed uploads or replaced images whose deletion failed).
import { referencedKeys } from '../server/lib/designs'
import { DESIGN_PREFIX, deleteObjectQuietly, listObjects } from '../server/lib/storage'
import { closePool } from '../server/utils/db'

const dryRun = process.argv.includes('--dry-run')
const cutoff = Date.now() - 60 * 60 * 1000
try {
  const referenced = await referencedKeys()
  let orphans = 0
  let deleted = 0
  for await (const obj of listObjects(DESIGN_PREFIX)) {
    if (referenced.has(obj.key)) continue
    if (obj.lastModified && obj.lastModified.getTime() > cutoff) continue
    orphans++
    if (dryRun) console.log(`huérfano: ${obj.key}`)
    else if (await deleteObjectQuietly(obj.key)) deleted++
  }
  console.log(dryRun ? `${orphans} objetos huérfanos (sin borrar)` : `${deleted}/${orphans} objetos huérfanos borrados`)
}
catch (error) {
  console.error(`✗ ${(error as Error).message}`)
  process.exitCode = 1
}
finally {
  await closePool()
}
