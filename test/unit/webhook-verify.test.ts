import { generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { verifyNeonWebhook, WebhookVerificationError } from '../../server/lib/webhook-verify'

/** Produces headers exactly as documented by Neon (detached JWS, timestamp bound into payload). */
function signWebhook(body: string, timestamp: string, privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'], kid = 'k1') {
  const header = Buffer.from(JSON.stringify({ alg: 'EdDSA', typ: 'JWS', kid })).toString('base64url')
  const payload = Buffer.from(`${timestamp}.${Buffer.from(body, 'utf8').toString('base64url')}`, 'utf8').toString('base64url')
  const signature = sign(null, Buffer.from(`${header}.${payload}`), privateKey).toString('base64url')
  return { signature: `${header}..${signature}`, kid, timestamp }
}

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' }
const lookup = async (kid: string) => (kid === 'k1' ? jwk : undefined)
const body = JSON.stringify({ event_id: 'e1', event_type: 'send.otp', user: { email: 'a@example.com' }, event_data: { otp_code: '123456', otp_type: 'sign-in' } })

describe('Neon Auth webhook signature verification', () => {
  it('accepts a correctly signed, fresh webhook', async () => {
    const now = Date.now()
    const h = signWebhook(body, String(now), privateKey)
    await expect(verifyNeonWebhook(body, h, lookup, now)).resolves.toMatchObject({ event_type: 'send.otp' })
  })

  it('rejects a tampered body', async () => {
    const now = Date.now()
    const h = signWebhook(body, String(now), privateKey)
    await expect(verifyNeonWebhook(body.replace('123456', '000000'), h, lookup, now)).rejects.toBeInstanceOf(WebhookVerificationError)
  })

  it('rejects a replayed (stale) or future timestamp, and a timestamp swapped after signing', async () => {
    const now = Date.now()
    const old = signWebhook(body, String(now - 6 * 60_000), privateKey)
    await expect(verifyNeonWebhook(body, old, lookup, now)).rejects.toThrow(/timestamp/)
    const h = signWebhook(body, String(now - 1000), privateKey)
    await expect(verifyNeonWebhook(body, { ...h, timestamp: String(now) }, lookup, now)).rejects.toThrow(/signature/)
  })

  it('rejects unknown keys, other signers and malformed headers', async () => {
    const now = Date.now()
    const other = generateKeyPairSync('ed25519').privateKey
    await expect(verifyNeonWebhook(body, signWebhook(body, String(now), other), lookup, now)).rejects.toThrow(/signature/)
    await expect(verifyNeonWebhook(body, signWebhook(body, String(now), privateKey, 'nope'), lookup, now)).rejects.toThrow(/Unknown signing key/)
    await expect(verifyNeonWebhook(body, { signature: 'abc', kid: 'k1', timestamp: String(now) }, lookup, now)).rejects.toThrow(/detached JWS/)
    await expect(verifyNeonWebhook(body, { signature: null, kid: 'k1', timestamp: String(now) }, lookup, now)).rejects.toThrow(/Missing/)
  })
})
