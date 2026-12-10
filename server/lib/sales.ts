import type pg from 'pg'
import type { SaleAuditDto, SaleDto } from '../../shared/types'
import { query, withTransaction } from '../utils/db'

export class SaleError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
    this.name = 'SaleError'
  }
}

export interface Actor { id: string, email: string }

export interface SaleInput {
  saleDate: string // YYYY-MM-DD
  description: string
  amountMinor: number
  currency: string
  clientName: string | null
}

interface Row {
  id: string
  sale_date: string
  description: string
  amount_minor: string // bigint comes back as string
  currency: string
  client_name: string | null
  status: 'active' | 'void'
  void_reason: string | null
  created_at: Date
  created_by_email: string | null
  updated_at: Date
  voided_at: Date | null
}

const SELECT = `SELECT s.id, s.sale_date::text, s.description, s.amount_minor::text, s.currency, s.client_name, s.status,
  s.void_reason, s.created_at, s.updated_at, s.voided_at,
  (SELECT a.actor_email FROM sale_audit a WHERE a.sale_id = s.id AND a.action = 'create' LIMIT 1) AS created_by_email
  FROM sales s`

function toDto(r: Row): SaleDto {
  return {
    id: r.id,
    saleDate: r.sale_date,
    description: r.description,
    amountMinor: Number(r.amount_minor),
    currency: r.currency,
    clientName: r.client_name,
    status: r.status,
    voidReason: r.void_reason,
    createdAt: r.created_at.toISOString(),
    createdByEmail: r.created_by_email,
    updatedAt: r.updated_at.toISOString(),
    voidedAt: r.voided_at?.toISOString() ?? null,
  }
}

/** Snapshot of the business fields stored in the audit trail. */
function snapshot(r: Row) {
  return {
    saleDate: r.sale_date,
    description: r.description,
    amountMinor: Number(r.amount_minor),
    currency: r.currency,
    clientName: r.client_name,
    status: r.status,
    voidReason: r.void_reason,
  }
}

async function getRow(client: pg.PoolClient, id: string, lock = false): Promise<Row> {
  const { rows } = await client.query<Row>(`${SELECT} WHERE s.id = $1${lock ? ' FOR UPDATE OF s' : ''}`, [id])
  if (!rows[0]) throw new SaleError(404, 'La venta no existe.')
  return rows[0]
}

async function audit(client: pg.PoolClient, saleId: string, action: 'create' | 'update' | 'void', actor: Actor, before: object | null, after: object) {
  await client.query(
    `INSERT INTO sale_audit (sale_id, action, actor_id, actor_email, before, after) VALUES ($1, $2, $3, $4, $5, $6)`,
    [saleId, action, actor.id, actor.email, before ? JSON.stringify(before) : null, JSON.stringify(after)],
  )
}

export async function createSale(input: SaleInput, actor: Actor): Promise<SaleDto> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO sales (sale_date, description, amount_minor, currency, client_name, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id`,
      [input.saleDate, input.description, input.amountMinor, input.currency, input.clientName, actor.id],
    )
    const row = await getRow(client, rows[0]!.id)
    await audit(client, row.id, 'create', actor, null, snapshot(row))
    return toDto({ ...row, created_by_email: actor.email })
  })
}

export async function updateSale(id: string, input: SaleInput, actor: Actor): Promise<SaleDto> {
  return withTransaction(async (client) => {
    const before = await getRow(client, id, true)
    if (before.status === 'void') throw new SaleError(409, 'Una venta anulada no puede editarse.')
    await client.query(
      `UPDATE sales SET sale_date = $2, description = $3, amount_minor = $4, currency = $5, client_name = $6,
         updated_by = $7, updated_at = now() WHERE id = $1`,
      [id, input.saleDate, input.description, input.amountMinor, input.currency, input.clientName, actor.id],
    )
    const after = await getRow(client, id)
    await audit(client, id, 'update', actor, snapshot(before), snapshot(after))
    return toDto(after)
  })
}

export async function voidSale(id: string, reason: string, actor: Actor): Promise<SaleDto> {
  return withTransaction(async (client) => {
    const before = await getRow(client, id, true)
    if (before.status === 'void') throw new SaleError(409, 'La venta ya está anulada.')
    await client.query(
      `UPDATE sales SET status = 'void', void_reason = $2, voided_by = $3, voided_at = now(), updated_by = $3, updated_at = now() WHERE id = $1`,
      [id, reason, actor.id],
    )
    const after = await getRow(client, id)
    await audit(client, id, 'void', actor, snapshot(before), snapshot(after))
    return toDto(after)
  })
}

export interface SaleFilter {
  from?: string
  to?: string
  status: 'all' | 'active' | 'void'
  page: number
  pageSize: number
}

export async function listSales(f: SaleFilter) {
  const params: unknown[] = [f.from ?? null, f.to ?? null, f.status]
  const where = `($1::date IS NULL OR s.sale_date >= $1::date) AND ($2::date IS NULL OR s.sale_date <= $2::date)
    AND ($3::text = 'all' OR s.status = $3::text)`
  const [list, totals] = await Promise.all([
    query<Row>(
      `${SELECT} WHERE ${where}
       ORDER BY s.sale_date DESC, s.created_at DESC LIMIT $4 OFFSET $5`,
      [...params, f.pageSize, (f.page - 1) * f.pageSize],
    ),
    query<{ currency: string, total_minor: string, count: number, all_count: number }>(
      `SELECT s.currency, COALESCE(sum(s.amount_minor) FILTER (WHERE s.status = 'active'), 0)::text AS total_minor,
         count(*) FILTER (WHERE s.status = 'active')::int AS count, count(*)::int AS all_count
       FROM sales s WHERE ${where} GROUP BY s.currency ORDER BY s.currency`,
      params,
    ),
  ])
  return {
    items: list.rows.map(toDto),
    total: totals.rows.reduce((n, t) => n + t.all_count, 0),
    page: f.page,
    pageSize: f.pageSize,
    totals: totals.rows.map(t => ({ currency: t.currency, totalMinor: Number(t.total_minor), count: t.count })),
  }
}

export async function saleAudit(id: string): Promise<SaleAuditDto[]> {
  const { rows } = await query<{ id: string, action: SaleAuditDto['action'], actor_email: string, before: Record<string, unknown> | null, after: Record<string, unknown>, created_at: Date }>(
    'SELECT id::text, action, actor_email, before, after, created_at FROM sale_audit WHERE sale_id = $1 ORDER BY id',
    [id],
  )
  return rows.map(r => ({ id: Number(r.id), action: r.action, actorEmail: r.actor_email, before: r.before, after: r.after, createdAt: r.created_at.toISOString() }))
}
