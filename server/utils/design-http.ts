import type { H3Event } from 'h3'
import { z } from 'zod'
import { DesignError, type DesignFields } from '../lib/designs'
import { type ImageKind, MAX_IMAGE_BYTES, validateImage } from '../lib/images'
import { fail } from './http'

const FieldsSchema = z.object({
  title: z.string().trim().min(1, 'Escribe un título.').max(120, 'Máximo 120 caracteres.'),
  description: z.string().trim().max(2000, 'Máximo 2000 caracteres.').default(''),
  imageAlt: z.string().trim().min(1, 'Describe la imagen para personas que usan lector de pantalla.').max(300, 'Máximo 300 caracteres.'),
})

/** Parses a multipart design form. Rejects oversized bodies before buffering them. */
export async function readDesignForm(event: H3Event, imageRequired: boolean): Promise<{ fields: DesignFields, image: { bytes: Uint8Array, kind: ImageKind } | null }> {
  const length = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (length > MAX_IMAGE_BYTES + 64 * 1024) fail(413, 'La imagen supera el máximo de 5 MB.', { fields: { image: 'La imagen supera el máximo de 5 MB.' } })
  const parts = (await readMultipartFormData(event)) ?? []
  const text = (name: string) => {
    const p = parts.find(x => x.name === name && !x.filename)
    return p ? new TextDecoder().decode(p.data) : undefined
  }
  const parsed = FieldsSchema.safeParse({ title: text('title'), description: text('description'), imageAlt: text('imageAlt') })
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const i of parsed.error.issues) fields[i.path.join('.')] ??= i.message
    fail(422, 'Revisa los datos del diseño.', { fields })
  }
  const file = parts.find(x => x.name === 'image' && x.filename)
  if (!file || file.data.length === 0) {
    if (imageRequired) fail(422, 'Selecciona una imagen.', { fields: { image: 'Selecciona una imagen.' } })
    return { fields: parsed.data, image: null }
  }
  const check = validateImage(file.data)
  if (!check.ok) fail(check.status, check.message, { fields: { image: check.message } })
  return { fields: parsed.data, image: { bytes: new Uint8Array(file.data), kind: check.kind } }
}

export function rethrowDesign(error: unknown): never {
  if (error instanceof DesignError) fail(error.status, error.message)
  throw error
}
