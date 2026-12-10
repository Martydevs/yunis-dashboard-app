import { z } from 'zod'

/**
 * Server-only environment, using the NUXT_* names written by `neon env pull`.
 * Validated lazily per integration so a missing provider fails loudly at the point of use
 * instead of being simulated. Never import this from app/ code.
 */
const databaseSchema = z.object({
  NUXT_DATABASE_URL: z.string().url('NUXT_DATABASE_URL debe ser la cadena de conexión de Neon Postgres'),
})

const authSchema = z.object({
  NUXT_AUTH_URL: z.string().url('NUXT_AUTH_URL debe ser la URL de Neon Auth (Managed Better Auth) de la rama'),
  NUXT_AUTH_COOKIE_SECRET: z.string().min(32, 'NUXT_AUTH_COOKIE_SECRET debe tener al menos 32 caracteres (openssl rand -base64 32)'),
  /** Seconds the signed session-data cookie is trusted before re-validating upstream. */
  NUXT_AUTH_SESSION_TTL: z.coerce.number().int().min(10).max(300).default(60),
})

/** Only required when the Neon Auth `send.otp` webhook is enabled (branded Spanish OTP emails). */
const emailSchema = z.object({
  NUXT_RESEND_API_KEY: z.string().min(1, 'NUXT_RESEND_API_KEY es obligatorio para el webhook de correo'),
  NUXT_EMAIL_FROM: z.string().min(3, 'NUXT_EMAIL_FROM es obligatorio (p. ej. "Yunis Nails <no-reply@tu-dominio.com>")'),
})

const storageSchema = z.object({
  NUXT_AWS_ENDPOINT_URL_S3: z.string().url('NUXT_AWS_ENDPOINT_URL_S3 es obligatorio'),
  NUXT_AWS_REGION: z.string().min(1, 'NUXT_AWS_REGION es obligatorio'),
  NUXT_AWS_ACCESS_KEY_ID: z.string().min(1, 'NUXT_AWS_ACCESS_KEY_ID es obligatorio'),
  NUXT_AWS_SECRET_ACCESS_KEY: z.string().min(1, 'NUXT_AWS_SECRET_ACCESS_KEY es obligatorio'),
  NUXT_BUCKET: z.string().min(3, 'NUXT_BUCKET es obligatorio (bucket PRIVADO)'),
})

const schemas = {
  database: databaseSchema,
  auth: authSchema,
  email: emailSchema,
  storage: storageSchema,
} as const

type Schemas = typeof schemas
export type EnvGroup = keyof Schemas

/** Groups the app cannot run without. `email` is only needed for the OTP webhook. */
export const REQUIRED_GROUPS: readonly EnvGroup[] = ['database', 'auth', 'storage']

const cache = new Map<EnvGroup, unknown>()

export class EnvConfigError extends Error {
  constructor(group: string, issues: string[]) {
    super(`Configuración inválida (${group}): ${issues.join('; ')}`)
    this.name = 'EnvConfigError'
  }
}

export function getEnv<K extends EnvGroup>(group: K): z.infer<Schemas[K]> {
  const cached = cache.get(group)
  if (cached) return cached as z.infer<Schemas[K]>
  const result = schemas[group].safeParse(process.env)
  if (!result.success) {
    throw new EnvConfigError(group, result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`))
  }
  cache.set(group, result.data)
  return result.data as z.infer<Schemas[K]>
}

export function validateEnv(groups: readonly EnvGroup[] = Object.keys(schemas) as EnvGroup[]): string[] {
  const errors: string[] = []
  for (const group of groups) {
    try {
      getEnv(group)
    }
    catch (e) {
      errors.push((e as Error).message)
    }
  }
  return errors
}
