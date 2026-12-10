import { z } from 'zod'
import { parseAmountToMinor } from '../../shared/money'
import { SaleError, type SaleInput } from '../lib/sales'
import { loadSettings } from '../lib/salon'
import { fail } from './http'

export const SaleBodySchema = z.object({
  saleDate: z.iso.date('Fecha inválida.'),
  description: z.string().trim().min(1, 'Describe la venta.').max(500, 'Máximo 500 caracteres.'),
  amount: z.string().trim().min(1, 'Escribe el monto.').max(30),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Moneda inválida.').optional(),
  clientName: z.string().trim().max(120).nullish(),
})

/** Validates and converts the decimal amount string to exact minor units. */
export async function toSaleInput(body: z.infer<typeof SaleBodySchema>): Promise<SaleInput> {
  const currency = body.currency ?? (await loadSettings()).currency
  const parsed = parseAmountToMinor(body.amount, currency)
  if (!parsed.ok) fail(422, parsed.error, { fields: { amount: parsed.error } })
  return {
    saleDate: body.saleDate,
    description: body.description,
    amountMinor: parsed.minor,
    currency,
    clientName: body.clientName?.trim() || null,
  }
}

export function rethrowSale(error: unknown): never {
  if (error instanceof SaleError) fail(error.status, error.message)
  throw error
}
