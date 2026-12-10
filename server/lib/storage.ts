import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getEnv } from '../utils/env'

/**
 * Private, durable object storage (Neon Object Storage, S3-compatible, path-style).
 * Objects are never exposed through direct or presigned URLs; the app streams them after
 * checking authorization/publication on every request.
 */
let client: S3Client | undefined

export function storage(): { s3: S3Client, bucket: string } {
  const env = getEnv('storage')
  client ??= new S3Client({
    region: env.NUXT_AWS_REGION,
    endpoint: env.NUXT_AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    credentials: { accessKeyId: env.NUXT_AWS_ACCESS_KEY_ID, secretAccessKey: env.NUXT_AWS_SECRET_ACCESS_KEY },
  })
  return { s3: client, bucket: env.NUXT_BUCKET }
}

export const DESIGN_PREFIX = 'designs/'

let verifiedPrivate = false

export class PublicBucketError extends Error {
  constructor(bucket: string) {
    super(`El bucket "${bucket}" permite lectura anónima. Configura NUXT_BUCKET con un bucket PRIVADO.`)
    this.name = 'PublicBucketError'
  }
}

/**
 * Verifies (once per process) that anonymous reads are denied, by writing a probe object and
 * fetching it without credentials. Uploads are refused while the bucket is publicly readable.
 */
export async function assertPrivateBucket(fetchImpl: typeof fetch = fetch): Promise<void> {
  if (verifiedPrivate) return
  const { s3, bucket } = storage()
  const endpoint = getEnv('storage').NUXT_AWS_ENDPOINT_URL_S3.replace(/\/+$/, '')
  const key = `${DESIGN_PREFIX}.privacy-probe-${Date.now()}`
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: 'probe', ContentType: 'text/plain' }))
  try {
    const res = await fetchImpl(`${endpoint}/${encodeURIComponent(bucket)}/${key}`, { method: 'GET' })
    await res.body?.cancel().catch(() => {})
    if (res.ok) throw new PublicBucketError(bucket)
    verifiedPrivate = true
  }
  finally {
    await deleteObjectQuietly(key)
  }
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await assertPrivateBucket()
  const { s3, bucket } = storage()
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'no-store' }))
}

export async function getObjectStream(key: string) {
  const { s3, bucket } = storage()
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
  return { body: res.Body, contentType: res.ContentType, contentLength: res.ContentLength }
}

/** Best-effort delete; failures are logged and left for `bun run storage:cleanup`. */
export async function deleteObjectQuietly(key: string): Promise<boolean> {
  try {
    const { s3, bucket } = storage()
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    return true
  }
  catch (error) {
    console.error(`[storage] could not delete ${key}; it will be removed by storage:cleanup`, (error as Error).message)
    return false
  }
}

export async function* listObjects(prefix: string) {
  const { s3, bucket } = storage()
  let token: string | undefined
  do {
    const res = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }))
    for (const o of res.Contents ?? []) if (o.Key) yield { key: o.Key, lastModified: o.LastModified }
    token = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (token)
}
