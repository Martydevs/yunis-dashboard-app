import type { H3Event } from 'h3'
import type { z } from 'zod'

/** Throw an HTTP error whose `data.message` is a user-facing Spanish explanation. */
export function fail(statusCode: number, message: string, details?: Record<string, unknown>): never {
  throw createError({ statusCode, message, data: { message, ...details } })
}

function issuesToFields(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_'
    fields[key] ??= issue.message
  }
  return fields
}

export async function parseBody<S extends z.ZodType>(event: H3Event, schema: S): Promise<z.infer<S>> {
  const body = await readBody(event).catch(() => undefined)
  const result = schema.safeParse(body)
  if (!result.success) fail(422, 'Revisa los datos enviados.', { fields: issuesToFields(result.error) })
  return result.data
}

export function parseQuery<S extends z.ZodType>(event: H3Event, schema: S): z.infer<S> {
  const result = schema.safeParse(getQuery(event))
  if (!result.success) fail(422, 'Parámetros de consulta inválidos.', { fields: issuesToFields(result.error) })
  return result.data
}

export function parseParam<S extends z.ZodType>(event: H3Event, name: string, schema: S): z.infer<S> {
  const result = schema.safeParse(getRouterParam(event, name))
  if (!result.success) fail(404, 'Recurso no encontrado.')
  return result.data
}
