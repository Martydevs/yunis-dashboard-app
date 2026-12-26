import { handleAuthProxyRequest } from '@neon/auth/server'
import { authProxySettings } from '../../lib/neon-auth'
import { consumeOtpSend } from '../../lib/otp-throttle'

/**
 * Same-origin proxy to Neon Managed Better Auth.
 * Only the endpoints the app uses are forwarded; everything else (social login,
 * organizations, admin, user updates, …) is rejected at this boundary.
 */
const ALLOWED: Record<string, readonly string[]> = {
  'sign-in/email': ['POST'],
  'sign-up/email': ['POST'],
  'email-otp/send-verification-otp': ['POST'],
  'email-otp/reset-password': ['POST'],
  'sign-in/email-otp': ['POST'],
  'get-session': ['GET'],
  'sign-out': ['POST'],
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const OTP_RE = /^\d{6}$/
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128
const NAME_MAX_LENGTH = 120

function reject(status: number, message: string, code?: string) {
  const defaultCode = status === 429 ? 'RATE_LIMITED' : status === 400 ? 'INVALID_INPUT' : 'NOT_ALLOWED'
  return new Response(JSON.stringify({ message, code: code ?? defaultCode }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

function parseJsonObject(raw: string | undefined): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw || '{}')
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null
  }
  catch {
    return null
  }
}

function normalizeEmail(raw: unknown): string | null {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return EMAIL_RE.test(email) && email.length <= 254 ? email : null
}

export default defineEventHandler(async (event) => {
  const path = (getRouterParam(event, 'all') ?? '').replace(/^\/+|\/+$/g, '')
  const method = event.method.toUpperCase()
  if (!ALLOWED[path]?.includes(method)) return reject(404, 'Operación de autenticación no disponible.')

  const settings = authProxySettings()
  const url = getRequestURL(event)
  let body: string | undefined
  let rewrittenBody = false

  if (method !== 'GET' && method !== 'HEAD') {
    body = (await readRawBody(event, 'utf8')) ?? ''
  }

  if (path === 'sign-in/email' || path === 'sign-up/email') {
    const parsed = parseJsonObject(body)
    if (!parsed) return reject(400, 'Solicitud inválida.')

    const email = normalizeEmail(parsed.email)
    if (!email) return reject(400, 'Escribe un correo válido.')

    const password = typeof parsed.password === 'string' ? parsed.password : ''
    if (!password) {
      return reject(400, path === 'sign-in/email' ? 'Escribe tu contraseña.' : 'Escribe una contraseña.')
    }

    if (path === 'sign-up/email') {
      if (password.length < PASSWORD_MIN_LENGTH) {
        return reject(400, `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`, 'PASSWORD_TOO_SHORT')
      }
      if (password.length > PASSWORD_MAX_LENGTH) {
        return reject(400, `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`, 'PASSWORD_TOO_LONG')
      }
      if (parsed.name !== undefined && parsed.name !== null && typeof parsed.name !== 'string') {
        return reject(400, 'El nombre no es válido.')
      }
      const trimmedName = typeof parsed.name === 'string' ? parsed.name.trim() : ''
      if (trimmedName.length > NAME_MAX_LENGTH) {
        return reject(400, `El nombre no puede superar ${NAME_MAX_LENGTH} caracteres.`)
      }
      const name = trimmedName || email.split('@')[0]!.slice(0, NAME_MAX_LENGTH)
      body = JSON.stringify({ email, password, name })
    }
    else {
      body = JSON.stringify({ email, password })
    }
    rewrittenBody = true
  }

  if (path === 'email-otp/send-verification-otp') {
    const parsed = parseJsonObject(body)
    if (!parsed) return reject(400, 'Solicitud inválida.')
    if (parsed.type !== 'sign-in' && parsed.type !== 'forget-password') {
      return reject(400, 'Tipo de código no disponible.')
    }
    const email = normalizeEmail(parsed.email)
    if (!email) return reject(400, 'Escribe un correo válido.')
    if (!(await consumeOtpSend(email))) {
      return reject(429, 'Se solicitaron demasiados códigos para este correo. Intenta de nuevo más tarde.')
    }
    body = JSON.stringify({ email, type: parsed.type })
    rewrittenBody = true
  }

  if (path === 'email-otp/reset-password') {
    const parsed = parseJsonObject(body)
    if (!parsed) return reject(400, 'Solicitud inválida.')

    const email = normalizeEmail(parsed.email)
    if (!email) return reject(400, 'Escribe un correo válido.')

    const otp = typeof parsed.otp === 'string' ? parsed.otp.trim() : ''
    if (!OTP_RE.test(otp)) {
      return reject(400, 'El código tiene 6 dígitos.')
    }

    const password = typeof parsed.password === 'string' ? parsed.password : ''
    if (!password) {
      return reject(400, 'Escribe una nueva contraseña.')
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      return reject(400, `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`, 'PASSWORD_TOO_SHORT')
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      return reject(400, `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`, 'PASSWORD_TOO_LONG')
    }

    body = JSON.stringify({ email, otp, password })
    rewrittenBody = true
  }

  const headers = new Headers()
  for (const [key, value] of Object.entries(getRequestHeaders(event))) {
    if (value !== undefined) headers.set(key, value)
  }
  if (rewrittenBody) {
    headers.delete('content-length')
    headers.set('content-type', 'application/json')
  }

  const request = new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : body,
  })

  const response = await handleAuthProxyRequest({ request, path, ...settings })
  response.headers.set('cache-control', 'no-store')
  return response
})
