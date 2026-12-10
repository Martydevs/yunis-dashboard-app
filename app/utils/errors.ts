/** Extracts the user-facing message from $fetch / Better Auth errors. */
export function errorMessage(error: unknown, fallback = 'Ocurrió un error inesperado. Intenta de nuevo.'): string {
  if (error && typeof error === 'object') {
    const e = error as { data?: { message?: unknown }, message?: unknown, statusMessage?: unknown }
    if (typeof e.data?.message === 'string' && e.data.message) return e.data.message
    if (typeof e.statusMessage === 'string' && e.statusMessage && !/^(Fetch|Internal)/i.test(e.statusMessage)) return e.statusMessage
  }
  return fallback
}

export function fieldErrors(error: unknown): Record<string, string> {
  const fields = (error as { data?: { fields?: unknown } } | null)?.data?.fields
  return fields && typeof fields === 'object' ? fields as Record<string, string> : {}
}
