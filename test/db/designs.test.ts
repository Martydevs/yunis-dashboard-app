import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAuthUser, createSchemaAndMigrate, sql, teardown, type TestUser } from './setup'

const designs = await import('../../server/lib/designs')
const storage = await import('../../server/lib/storage')
const { validateImage } = await import('../../server/lib/images')

// Smallest valid PNG (1x1 transparent pixel).
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'))
const image = () => {
  const v = validateImage(PNG)
  if (!v.ok) throw new Error(v.message)
  return { bytes: PNG, kind: v.kind }
}

let adminUser: TestUser
const keysToCleanup: string[] = []

async function keyOf(id: string) {
  const { rows } = await sql<{ image_key: string }>('SELECT image_key FROM designs WHERE id = $1', [id])
  return rows[0]!.image_key
}
async function objectExists(key: string) {
  try {
    const o = await storage.getObjectStream(key)
    ;(o.body as { destroy?: () => void } | undefined)?.destroy?.()
    return true
  }
  catch {
    return false
  }
}

beforeAll(async () => {
  await createSchemaAndMigrate()
  adminUser = await createAuthUser({ name: 'Admin' })
})
afterAll(async () => {
  try {
    const { rows } = await sql<{ image_key: string }>('SELECT image_key FROM designs')
    for (const k of [...rows.map(r => r.image_key), ...keysToCleanup]) await storage.deleteObjectQuietly(k)
  }
  finally {
    await teardown()
  }
})

describe('design storage and publication', () => {
  it('the configured bucket is private', async () => {
    await expect(storage.assertPrivateBucket()).resolves.toBeUndefined()
  })

  it('new designs are drafts: not listed publicly and their image is not served publicly', async () => {
    const d = await designs.createDesign({ title: 'Borrador', description: '', imageAlt: 'Uñas rosas' }, image(), adminUser.id)
    expect(d.published).toBe(false)
    expect(await objectExists(await keyOf(d.id))).toBe(true)
    expect((await designs.listPublished(1, 50)).items.map(i => i.id)).not.toContain(d.id)
    expect(await designs.imageFor(d.id, true)).toBeNull() // public endpoint lookup
    expect(await designs.imageFor(d.id, false)).not.toBeNull() // admin preview
  })

  it('publishing exposes it; unpublishing revokes the same public image URL immediately', async () => {
    const d = await designs.createDesign({ title: 'Francesa', description: 'Clásica', imageAlt: 'Francesa blanca' }, image(), adminUser.id)
    const published = await designs.setPublished(d.id, true)
    const list = await designs.listPublished(1, 50)
    const item = list.items.find(i => i.id === d.id)
    expect(item?.imageUrl).toBe(`/api/catalog/images/${d.id}`)
    expect(item?.imageAlt).toBe('Francesa blanca')
    expect(published.publishedAt).not.toBeNull()
    expect(await designs.imageFor(d.id, true)).not.toBeNull()

    await designs.setPublished(d.id, false)
    expect((await designs.listPublished(1, 50)).items.map(i => i.id)).not.toContain(d.id)
    expect(await designs.imageFor(d.id, true)).toBeNull()
  })

  it('removes the uploaded object when the metadata write fails', async () => {
    const before = new Set<string>()
    for await (const o of storage.listObjects(storage.DESIGN_PREFIX)) before.add(o.key)
    // Title longer than the DB check allows → INSERT fails after the upload.
    await expect(designs.createDesign({ title: 'x'.repeat(500), description: '', imageAlt: 'alt' }, image(), adminUser.id)).rejects.toThrow()
    const leftovers: string[] = []
    for await (const o of storage.listObjects(storage.DESIGN_PREFIX)) if (!before.has(o.key)) leftovers.push(o.key)
    keysToCleanup.push(...leftovers)
    expect(leftovers).toEqual([])
  })

  it('replacing an image deletes the old object only after the new one is committed', async () => {
    const d = await designs.createDesign({ title: 'Cambio', description: '', imageAlt: 'alt' }, image(), adminUser.id)
    const oldKey = await keyOf(d.id)
    await designs.updateDesign(d.id, { title: 'Cambio 2', description: 'nuevo', imageAlt: 'alt 2' }, image())
    const newKey = await keyOf(d.id)
    expect(newKey).not.toBe(oldKey)
    expect(await objectExists(newKey)).toBe(true)
    expect(await objectExists(oldKey)).toBe(false)
  })

  it('editing an unknown design fails and cleans up the uploaded replacement', async () => {
    const before = new Set<string>()
    for await (const o of storage.listObjects(storage.DESIGN_PREFIX)) before.add(o.key)
    await expect(designs.updateDesign('00000000-0000-4000-8000-0000000000ff', { title: 't', description: '', imageAlt: 'a' }, image())).rejects.toMatchObject({ status: 404 })
    const leftovers: string[] = []
    for await (const o of storage.listObjects(storage.DESIGN_PREFIX)) if (!before.has(o.key)) leftovers.push(o.key)
    keysToCleanup.push(...leftovers)
    expect(leftovers).toEqual([])
  })
})
