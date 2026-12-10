import { randomUUID } from 'node:crypto'
import type { DesignDto } from '../../shared/types'
import { query, withTransaction } from '../utils/db'
import type { ImageKind } from './images'
import { DESIGN_PREFIX, deleteObjectQuietly, putObject } from './storage'

export class DesignError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
    this.name = 'DesignError'
  }
}

export interface DesignFields {
  title: string
  description: string
  imageAlt: string
}

interface Row {
  id: string
  title: string
  description: string
  image_alt: string
  image_key: string
  published: boolean
  published_at: Date | null
  updated_at: Date
}

export function publicImageUrl(id: string) {
  return `/api/catalog/images/${id}`
}
export function adminImageUrl(id: string, updatedAt: Date) {
  return `/api/admin/designs/${id}/image?v=${updatedAt.getTime()}`
}

function toDto(r: Row, imageUrl: string): DesignDto {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    imageAlt: r.image_alt,
    imageUrl,
    published: r.published,
    publishedAt: r.published_at?.toISOString() ?? null,
    updatedAt: r.updated_at.toISOString(),
  }
}

const COLUMNS = 'id, title, description, image_alt, image_key, published, published_at, updated_at'

/**
 * Upload first, then write metadata. If the database write fails, the uploaded object is removed;
 * the user never sees an unsaved design presented as saved.
 */
export async function createDesign(fields: DesignFields, image: { bytes: Uint8Array, kind: ImageKind }, actorId: string): Promise<DesignDto> {
  const key = `${DESIGN_PREFIX}${randomUUID()}.${image.kind.ext}`
  await putObject(key, image.bytes, image.kind.contentType)
  try {
    const { rows } = await query<Row>(
      `INSERT INTO designs (title, description, image_alt, image_key, image_content_type, image_bytes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
      [fields.title, fields.description, fields.imageAlt, key, image.kind.contentType, image.bytes.length, actorId],
    )
    const row = rows[0]!
    return toDto(row, adminImageUrl(row.id, row.updated_at))
  }
  catch (error) {
    await deleteObjectQuietly(key)
    throw error
  }
}

export async function updateDesign(id: string, fields: DesignFields, image: { bytes: Uint8Array, kind: ImageKind } | null): Promise<DesignDto> {
  const newKey = image ? `${DESIGN_PREFIX}${randomUUID()}.${image.kind.ext}` : null
  if (image && newKey) await putObject(newKey, image.bytes, image.kind.contentType)
  try {
    const { row, oldKey } = await withTransaction(async (client) => {
      const { rows: existing } = await client.query<Row>(`SELECT ${COLUMNS} FROM designs WHERE id = $1 FOR UPDATE`, [id])
      if (!existing[0]) throw new DesignError(404, 'El diseño no existe.')
      const replacedKey = image ? existing[0].image_key : null
      const { rows } = await client.query<Row>(
        `UPDATE designs SET title = $2, description = $3, image_alt = $4,
           image_key = COALESCE($5, image_key), image_content_type = COALESCE($6, image_content_type),
           image_bytes = COALESCE($7, image_bytes), updated_at = now()
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, fields.title, fields.description, fields.imageAlt, newKey, image?.kind.contentType ?? null, image?.bytes.length ?? null],
      )
      return { row: rows[0]!, oldKey: replacedKey }
    })
    // Old bytes are removed only after the new metadata is committed.
    if (oldKey) await deleteObjectQuietly(oldKey)
    return toDto(row, adminImageUrl(row.id, row.updated_at))
  }
  catch (error) {
    if (newKey) await deleteObjectQuietly(newKey)
    throw error
  }
}

export async function setPublished(id: string, published: boolean): Promise<DesignDto> {
  const { rows } = await query<Row>(
    `UPDATE designs SET published = $2, published_at = CASE WHEN $2 THEN COALESCE(published_at, now()) ELSE NULL END,
       updated_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, published],
  )
  if (!rows[0]) throw new DesignError(404, 'El diseño no existe.')
  return toDto(rows[0], adminImageUrl(rows[0].id, rows[0].updated_at))
}

export async function listAllDesigns(): Promise<DesignDto[]> {
  const { rows } = await query<Row>(`SELECT ${COLUMNS} FROM designs ORDER BY updated_at DESC LIMIT 500`)
  return rows.map(r => toDto(r, adminImageUrl(r.id, r.updated_at)))
}

export async function listPublished(page: number, pageSize: number) {
  const { rows } = await query<Row & { total: number }>(
    `SELECT ${COLUMNS}, count(*) OVER()::int AS total FROM designs WHERE published
     ORDER BY published_at DESC, id LIMIT $1 OFFSET $2`,
    [pageSize, (page - 1) * pageSize],
  )
  return {
    items: rows.map(r => toDto(r, publicImageUrl(r.id))),
    total: rows[0]?.total ?? (page > 1 ? (await query<{ n: number }>('SELECT count(*)::int AS n FROM designs WHERE published')).rows[0]?.n ?? 0 : 0),
    page,
    pageSize,
  }
}

/** Image lookup. `publishedOnly` enforces current publication at request time. */
export async function imageFor(id: string, publishedOnly: boolean): Promise<{ key: string, contentType: string } | null> {
  const { rows } = await query<{ image_key: string, image_content_type: string }>(
    `SELECT image_key, image_content_type FROM designs WHERE id = $1 ${publishedOnly ? 'AND published' : ''}`,
    [id],
  )
  return rows[0] ? { key: rows[0].image_key, contentType: rows[0].image_content_type } : null
}

/** Keys referenced by any design (for orphan cleanup). */
export async function referencedKeys(): Promise<Set<string>> {
  const { rows } = await query<{ image_key: string }>('SELECT image_key FROM designs')
  return new Set(rows.map(r => r.image_key))
}
