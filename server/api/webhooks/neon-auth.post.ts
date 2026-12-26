import { sendOtpEmail } from '../../lib/mailer'
import { createJwksLookup, verifyNeonWebhook, WebhookVerificationError } from '../../lib/webhook-verify'

/**
 * Neon Managed Better Auth webhook receiver. Subscribe it to `send.otp` (Neon Console →
 * Settings → Better Auth → Webhooks) to deliver Spanish, branded OTP emails through Resend.
 * Without the subscription Neon delivers codes with its built-in email provider.
 */
let lookup: ReturnType<typeof createJwksLookup> | undefined

interface SendOtpEvent {
  event_id: string
  event_type: string
  user?: { email?: string }
  event_data?: { otp_code?: string, otp_type?: string, expires_at?: string }
}

export default defineEventHandler(async (event) => {
  const raw = (await readRawBody(event, 'utf8')) ?? ''
  lookup ??= createJwksLookup(`${getEnv('auth').NUXT_AUTH_URL.replace(/\/+$/, '')}/.well-known/jwks.json`)

  let payload: SendOtpEvent
  try {
    payload = await verifyNeonWebhook(raw, {
      signature: getRequestHeader(event, 'neon-better-auth-signature') ?? null,
      kid: getRequestHeader(event, 'neon-better-auth-signature-kid') ?? null,
      timestamp: getRequestHeader(event, 'neon-better-auth-timestamp') ?? null,
    }, lookup) as SendOtpEvent
  }
  catch (error) {
    if (error instanceof WebhookVerificationError) {
      console.warn('[webhook] rejected:', error.message)
      throw createError({ statusCode: 401, statusMessage: 'Invalid signature' })
    }
    throw error
  }

  if (payload.event_type !== 'send.otp') return { ok: true, ignored: payload.event_type }

  // Idempotency: retries reuse event_id; only the first successful delivery sends an email.
  const { rows: seen } = await query('SELECT 1 FROM auth_webhook_events WHERE event_id = $1', [payload.event_id])
  if (seen.length) return { ok: true, duplicate: true }

  const email = payload.user?.email
  const code = payload.event_data?.otp_code
  const otpType = payload.event_data?.otp_type
  if (!email || !code || (otpType !== 'sign-in' && otpType !== 'forget-password')) {
    // The app only offers sign-in and password-reset codes; acknowledge without sending anything else.
    return { ok: true, skipped: true }
  }
  const expiresAt = payload.event_data?.expires_at ? Date.parse(payload.event_data.expires_at) : Number.NaN
  const minutes = Number.isFinite(expiresAt) ? Math.max(1, Math.round((expiresAt - Date.now()) / 60_000)) : 5

  try {
    await sendOtpEmail(email, code, minutes, otpType)
  }
  catch (error) {
    console.error('[webhook] OTP delivery failed:', (error as Error).message)
    // Non-2xx lets Neon retry and, ultimately, report the failure to the sign-in request.
    throw createError({ statusCode: 502, statusMessage: 'Email delivery failed' })
  }
  await query(
    'INSERT INTO auth_webhook_events (event_id, event_type) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [payload.event_id, payload.event_type],
  )
  return { ok: true }
})
