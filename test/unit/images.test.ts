import { describe, expect, it } from 'vitest'
import { detectImage, MAX_IMAGE_BYTES, validateImage } from '../../server/lib/images'

const png = Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0])
const jpg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10])
const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56])

describe('image upload validation', () => {
  it('detects supported formats by content', () => {
    expect(detectImage(png)?.contentType).toBe('image/png')
    expect(detectImage(jpg)?.contentType).toBe('image/jpeg')
    expect(detectImage(webp)?.contentType).toBe('image/webp')
  })

  it('rejects unsupported content regardless of file name or claimed type', () => {
    const gif = new TextEncoder().encode('GIF89a......')
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
    const html = new TextEncoder().encode('<!doctype html><p>hi')
    for (const bytes of [gif, svg, html]) expect(validateImage(bytes)).toMatchObject({ ok: false, status: 415 })
  })

  it('rejects empty and oversized files', () => {
    expect(validateImage(undefined)).toMatchObject({ ok: false, status: 422 })
    expect(validateImage(new Uint8Array())).toMatchObject({ ok: false, status: 422 })
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1)
    big.set(png)
    expect(validateImage(big)).toMatchObject({ ok: false, status: 413 })
    const max = new Uint8Array(MAX_IMAGE_BYTES)
    max.set(png)
    expect(validateImage(max)).toMatchObject({ ok: true })
  })
})
