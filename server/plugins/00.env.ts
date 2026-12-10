import { REQUIRED_GROUPS, validateEnv } from '../utils/env'

/**
 * Fail fast in production when required provider configuration is missing; warn in development
 * so the UI can still be worked on. Integrations validate again at the point of use.
 */
export default defineNitroPlugin(() => {
  const errors = validateEnv(REQUIRED_GROUPS)
  if (!errors.length) return
  const message = `Configuración incompleta:\n- ${errors.join('\n- ')}`
  if (process.env.NODE_ENV === 'production') throw new Error(message)
  console.warn(`[yunis] ${message}`)
})
