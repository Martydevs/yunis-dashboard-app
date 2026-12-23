import { z } from 'zod'
import { setAuthUserPassword } from '../../../../lib/neon-auth'
import { query } from '../../../../utils/db'

const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128

const BodySchema = z.object({
  newPassword: z
    .string({ message: 'Escribe una contraseña válida.' })
    .min(PASSWORD_MIN_LENGTH, { message: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.` })
    .max(PASSWORD_MAX_LENGTH, { message: `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.` }),
})

function jsonNoStore(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store')
  await requireRole(event, 'admin')

  const parsedId = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!parsedId.success) return jsonNoStore(404, { message: 'Recurso no encontrado.' })
  const id = parsedId.data

  const { newPassword } = await parseBody(event, BodySchema)

  const { rows } = await query<{ id: string }>(
    'SELECT id::text FROM neon_auth."user" WHERE id = $1::uuid',
    [id],
  )
  if (!rows[0]) return jsonNoStore(404, { message: 'El usuario no existe.' })

  try {
    await setAuthUserPassword(id, newPassword)
  }
  catch (err) {
    const e = err as { statusCode?: number, data?: { message?: string }, message?: string }
    if (e?.statusCode && e.statusCode >= 400 && e.statusCode < 600) {
      return jsonNoStore(e.statusCode, { message: e.data?.message ?? e.message ?? 'No se pudo asignar la contraseña.' })
    }
    throw err
  }

  return jsonNoStore(200, { ok: true })
})
