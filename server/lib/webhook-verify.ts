import { createPublicKey, type JsonWebKeyInput, verify } from 'node:crypto'

type JsonWebKey = JsonWebKeyInput['key']

/**
 * Verifies a Neon Managed Better Auth webhook (Ed25519, detached JWS with the timestamp bound
 * into the payload). See https://neon.com/docs/auth/guides/webhooks#signature-verification
 */
export interface WebhookHeaders {
  signature: string | null
  kid: string | null
  timestamp: string | null
}

export type JwksLookup = (kid: string) => Promise<JsonWebKey | undefined>

export class WebhookVerificationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WebhookVerificationError'
  }
}

export const MAX_WEBHOOK_AGE_MS = 5 * 60 * 1000

export async function verifyNeonWebhook(
  rawBody: string,
  headers: WebhookHeaders,
  lookupKey: JwksLookup,
  now: number = Date.now(),
): Promise<unknown> {
  const { signature, kid, timestamp } = headers
  if (!signature || !kid || !timestamp) throw new WebhookVerificationError('Missing Neon-Better-Auth-* headers')

  const ts = Number.parseInt(timestamp, 10)
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_WEBHOOK_AGE_MS) {
    throw new WebhookVerificationError('Webhook timestamp outside the accepted window')
  }

  const parts = signature.split('.')
  if (parts.length !== 3 || parts[1] !== '' || !parts[0] || !parts[2]) {
    throw new WebhookVerificationError('Expected detached JWS (header..signature)')
  }
  const [headerB64, , signatureB64] = parts as [string, string, string]

  const jwk = await lookupKey(kid)
  if (!jwk) throw new WebhookVerificationError(`Unknown signing key ${kid}`)
  const publicKey = createPublicKey({ key: jwk, format: 'jwk' })

  const payloadB64 = Buffer.from(rawBody, 'utf8').toString('base64url')
  const signaturePayloadB64 = Buffer.from(`${timestamp}.${payloadB64}`, 'utf8').toString('base64url')
  const signingInput = `${headerB64}.${signaturePayloadB64}`

  const ok = verify(null, Buffer.from(signingInput), publicKey, Buffer.from(signatureB64, 'base64url'))
  if (!ok) throw new WebhookVerificationError('Invalid webhook signature')
  return JSON.parse(rawBody)
}

/** JWKS fetcher with caching; refreshes on unknown kid at most once per minute. */
export function createJwksLookup(jwksUrl: string, fetchImpl: typeof fetch = fetch): JwksLookup {
  let keys: (JsonWebKey & { kid?: string })[] = []
  let fetchedAt = 0
  return async (kid) => {
    let key = keys.find(k => k.kid === kid)
    if (!key && Date.now() - fetchedAt > 60_000) {
      const res = await fetchImpl(jwksUrl)
      if (!res.ok) throw new WebhookVerificationError(`JWKS fetch failed (${res.status})`)
      const body = await res.json() as { keys?: (JsonWebKey & { kid?: string })[] }
      keys = body.keys ?? []
      fetchedAt = Date.now()
      key = keys.find(k => k.kid === kid)
    }
    return key
  }
}
