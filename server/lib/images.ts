/** Server-side image validation by content (magic bytes), never trusting the client's MIME type. */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export type ImageKind = { contentType: 'image/jpeg', ext: 'jpg' } | { contentType: 'image/png', ext: 'png' } | { contentType: 'image/webp', ext: 'webp' }

export function detectImage(bytes: Uint8Array): ImageKind | null {
  const b = bytes
  if (b.length >= 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return { contentType: 'image/jpeg', ext: 'jpg' }
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 && b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A) {
    return { contentType: 'image/png', ext: 'png' }
  }
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return { contentType: 'image/webp', ext: 'webp' }
  }
  return null
}

export type ImageCheck = { ok: true, kind: ImageKind } | { ok: false, status: number, message: string }

export function validateImage(bytes: Uint8Array | undefined): ImageCheck {
  if (!bytes || bytes.length === 0) return { ok: false, status: 422, message: 'Selecciona una imagen.' }
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, status: 413, message: 'La imagen supera el máximo de 5 MB.' }
  const kind = detectImage(bytes)
  if (!kind) return { ok: false, status: 415, message: 'Formato no admitido. Usa JPG, PNG o WebP.' }
  return { ok: true, kind }
}
