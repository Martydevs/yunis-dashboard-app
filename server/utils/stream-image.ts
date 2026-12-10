import type { H3Event } from 'h3'
import { getObjectStream } from '../lib/storage'
import { fail } from './http'

/** Streams a private object with no-store caching. Never redirects to storage. */
export async function streamImage(event: H3Event, key: string, contentType: string) {
  let obj
  try {
    obj = await getObjectStream(key)
  }
  catch (error) {
    console.error('[storage] read failed', key, (error as Error).message)
    fail(502, 'No se pudo leer la imagen.')
  }
  setResponseHeaders(event, {
    'content-type': obj.contentType ?? contentType,
    'cache-control': 'no-store, max-age=0',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'",
  })
  if (obj.contentLength) setResponseHeader(event, 'content-length', obj.contentLength)
  const body = obj.body as { transformToWebStream?: () => ReadableStream } | undefined
  if (!body?.transformToWebStream) fail(502, 'No se pudo leer la imagen.')
  return sendStream(event, body.transformToWebStream())
}
