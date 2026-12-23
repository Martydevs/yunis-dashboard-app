import {
  createAuthServer,
  extractNeonAuthCookies,
  type NeonAuthServer,
  type RequestContext,
  serializeSetCookie,
} from '@neon/auth/server'
import { appendResponseHeader, createError, getRequestHeader, getRequestURL } from 'h3'
import { useEvent } from 'nitropack/runtime'
import { getEnv } from '../utils/env'

/**
 * Neon Managed Better Auth, accessed server-side through the framework-agnostic
 * `@neon/auth/server` toolkit (beta; version pinned in package.json).
 *
 * The request context is resolved through Nitro's async context (`useEvent()`),
 * enabled with `nitro.experimental.asyncContext` in nuxt.config.ts.
 */

export const AUTH_SAME_SITE = 'lax' as const

export function authProxySettings() {
  const { NUXT_AUTH_URL, NUXT_AUTH_COOKIE_SECRET, NUXT_AUTH_SESSION_TTL } = getEnv('auth')
  return {
    baseUrl: NUXT_AUTH_URL,
    cookieSecret: NUXT_AUTH_COOKIE_SECRET,
    sessionDataTtl: NUXT_AUTH_SESSION_TTL,
    sameSite: AUTH_SAME_SITE,
  }
}

function requestContext(): RequestContext {
  const event = useEvent()
  return {
    getCookies: () => extractNeonAuthCookies(getRequestHeader(event, 'cookie') ?? ''),
    setCookie: (name, value, options) => {
      appendResponseHeader(event, 'set-cookie', serializeSetCookie({ name, value, ...options }))
    },
    getHeader: name => getRequestHeader(event, name) ?? null,
    getOrigin: () => getRequestHeader(event, 'origin') ?? getRequestURL(event).origin,
    getFramework: () => 'nuxt',
  }
}

let server: NeonAuthServer | undefined

export function getNeonAuth(): NeonAuthServer {
  if (!server) {
    const settings = authProxySettings()
    server = createAuthServer({ ...settings, context: requestContext })
  }
  return server
}

export interface AuthSessionUser {
  id: string
  email: string
  name: string
  emailVerified: boolean
}

/** Returns the signed-in Neon Auth user for the current request, or null. */
export async function getAuthSessionUser(): Promise<AuthSessionUser | null> {
  const { data, error } = await getNeonAuth().getSession()
  if (error) {
    // Network/upstream failures must not be mistaken for "signed out" silently.
    console.warn('[auth] getSession failed:', error.code, error.message)
    if (error.code && /^NETWORK_/.test(error.code)) {
      throw createError({ statusCode: 503, message: 'El servicio de autenticación no está disponible.', data: { message: 'El servicio de autenticación no está disponible. Intenta de nuevo.' } })
    }
    return null
  }
  const user = data?.user
  if (!user?.id) return null
  return {
    id: String(user.id),
    email: String(user.email ?? ''),
    name: String(user.name ?? ''),
    emailVerified: Boolean(user.emailVerified),
  }
}

/**
 * Delegates setting or replacing a user's password to Neon Managed Better Auth.
 * Requires the acting session to hold the `admin` role in Neon Auth as well as
 * Yunis's `user_roles` table. Never logs or echoes the password.
 */
export async function setAuthUserPassword(userId: string, newPassword: string): Promise<void> {
  let result: Awaited<ReturnType<NeonAuthServer['admin']['setUserPassword']>>
  try {
    result = await getNeonAuth().admin.setUserPassword({ userId, newPassword })
  }
  catch {
    throw createError({
      statusCode: 503,
      message: 'El servicio de autenticación no está disponible.',
      data: { message: 'El servicio de autenticación no está disponible. Intenta de nuevo.' },
    })
  }

  if (!result.error) return

  const err = result.error as { status?: number, code?: string, message?: string }
  console.warn('[auth] admin.setUserPassword failed:', err.status ?? 'unknown', err.code ?? 'unknown')

  if (err.code && /^NETWORK_/.test(err.code)) {
    throw createError({
      statusCode: 503,
      message: 'El servicio de autenticación no está disponible.',
      data: { message: 'El servicio de autenticación no está disponible. Intenta de nuevo.' },
    })
  }
  if (err.status === 401 || err.status === 403 || err.code === 'FORBIDDEN' || err.code === 'UNAUTHORIZED') {
    throw createError({
      statusCode: 403,
      message: 'Tu cuenta también necesita el rol de administrador en Neon Auth para asignar contraseñas.',
      data: { message: 'Tu cuenta también necesita el rol de administrador en Neon Auth para asignar contraseñas.' },
    })
  }
  if (err.status === 404 || err.code === 'USER_NOT_FOUND') {
    throw createError({
      statusCode: 404,
      message: 'El usuario no existe.',
      data: { message: 'El usuario no existe.' },
    })
  }
  if (err.status === 400 || err.code === 'PASSWORD_TOO_SHORT' || err.code === 'PASSWORD_TOO_LONG' || err.code === 'INVALID_PASSWORD') {
    const message = err.code === 'PASSWORD_TOO_SHORT'
      ? 'La contraseña debe tener al menos 8 caracteres.'
      : err.code === 'PASSWORD_TOO_LONG'
        ? 'La contraseña no puede superar 128 caracteres.'
        : 'La contraseña no es válida.'
    throw createError({ statusCode: 400, message, data: { message } })
  }
  throw createError({
    statusCode: 502,
    message: 'No se pudo asignar la contraseña en el servicio de autenticación.',
    data: { message: 'No se pudo asignar la contraseña en el servicio de autenticación. Intenta de nuevo.' },
  })
}
