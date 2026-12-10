/**
 * Exact money handling: amounts travel as decimal strings and are stored as integer minor units.
 * No floating-point arithmetic is involved in parsing.
 */

export function currencyExponent(currency: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
  }
  catch {
    return 2
  }
}

export type ParseAmountResult = { ok: true, minor: number } | { ok: false, error: string }

/** Upper bound matching the database check (1,000,000,000.00 in a 2-decimal currency). */
export const MAX_MINOR = 100_000_000_000

/**
 * Parses "1234", "1234.5", "1,234.50" (comma thousands, dot decimal) into minor units.
 * Rejects more decimals than the currency allows instead of rounding.
 */
export function parseAmountToMinor(input: string, currency: string): ParseAmountResult {
  const exp = currencyExponent(currency)
  const value = input.trim().replace(/^\$\s*/, '')
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(value)
  if (!m) return { ok: false, error: 'Escribe un monto válido, por ejemplo 350 o 1,250.50.' }
  const whole = m[1]!.replace(/,/g, '')
  const frac = m[2] ?? ''
  if (frac.length > exp) {
    return { ok: false, error: exp === 0 ? 'Esta moneda no admite decimales.' : `Usa como máximo ${exp} decimales.` }
  }
  const digits = (whole + frac.padEnd(exp, '0')).replace(/^0+(?=\d)/, '')
  if (digits.length > 15) return { ok: false, error: 'El monto es demasiado grande.' }
  const minor = Number(digits)
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR) return { ok: false, error: 'El monto es demasiado grande.' }
  if (minor <= 0) return { ok: false, error: 'El monto debe ser mayor que cero.' }
  return { ok: true, minor }
}

/** Integer minor units → plain decimal string (no grouping), e.g. 125050 → "1250.50". */
export function minorToDecimal(minor: number, currency: string): string {
  const exp = currencyExponent(currency)
  if (exp === 0) return String(minor)
  const s = String(Math.abs(minor)).padStart(exp + 1, '0')
  return `${minor < 0 ? '-' : ''}${s.slice(0, -exp)}.${s.slice(-exp)}`
}

/** Display formatting from integer minor units, built from exact digits. */
export function formatMinor(minor: number, currency: string, locale = 'es-MX'): string {
  const exp = currencyExponent(currency)
  const nf = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: exp, maximumFractionDigits: exp })
  // Intl accepts decimal strings exactly (ES2023 "string numeric" support).
  return nf.format(minorToDecimal(minor, currency) as unknown as number)
}
