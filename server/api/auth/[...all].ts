import { handleAuthProxyRequest } from '@neon/auth/server'
import { authProxySettings } from '../../lib/neon-auth'
import { consumeOtpSend } from '../../lib/otp-throttle'

/**
 * Same-origin proxy to Neon Managed Better Auth.
 * Only the endpoints the app uses are forwarded; everything else (password sign-up/in,
 * social login, organizations, admin, …) is rejected at this boundary.
 */
const ALLOWED: Record<string, readonly string[]> = {
  'email-otp/send-verification-otp': ['POST'],
  'sign-in/email-otp': ['POST'],
  'get-session': ['GET'],
  'sign-out': ['POST'],
}

function reject(status: number, message: string) {
  return new Response(JSON.stringify({ message, code: status === 429 ? 'RATE_LIMITED' : 'NOT_ALLOWED' }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

export default defineEventHandler(async (event) => {
  const path = (getRouterParam(event, 'all') ?? '').replace(/^\/+|\/+$/g, '')
  const method = event.method.toUpperCase()
  if (!ALLOWED[path]?.includes(method)) return reject(404, 'Operación de autenticación no disponible.')

  const settings = authProxySettings()
  const url = getRequestURL(event)
  let body: string | undefined

  if (method !== 'GET' && method !== 'HEAD') {
    body = (await readRawBody(event, 'utf8')) ?? ''
  }

  if (path === 'email-otp/send-verification-otp') {
    let parsed: { email?: unknown, type?: unknown } = {}
    try {
      parsed = JSON.parse(body || '{}')
    }
    catch {
      return reject(400, 'Solicitud inválida.')
    }
    if (parsed.type !== 'sign-in') return reject(400, 'Solo se admite el código de inicio de sesión.')
    const email = typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : ''
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return reject(400, 'Escribe un correo válido.')
    if (!(await consumeOtpSend(email))) {
      return reject(429, 'Se solicitaron demasiados códigos para este correo. Intenta de nuevo más tarde.')
    }
  }

  const request = new Request(url, {
    method,
    headers: getRequestHeaders(event) as Record<string, string>,
    body: body === undefined ? undefined : body,
  })

  const response = await handleAuthProxyRequest({ request, path, ...settings })
  response.headers.set('cache-control', 'no-store')
  return response
})
