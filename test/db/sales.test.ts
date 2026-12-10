import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAuthUser, createSchemaAndMigrate, sql, teardown, type TestUser } from './setup'

const sales = await import('../../server/lib/sales')
const { parseAmountToMinor } = await import('../../shared/money')

let alice: TestUser
let bob: TestUser
const actor = (u: TestUser) => ({ id: u.id, email: u.email })
function input(amount: string, extra: Partial<{ saleDate: string, description: string, clientName: string | null }> = {}) {
  const parsed = parseAmountToMinor(amount, 'MXN')
  if (!parsed.ok) throw new Error(parsed.error)
  return { saleDate: '2026-12-01', description: 'Gelish', amountMinor: parsed.minor, currency: 'MXN', clientName: null, ...extra }
}

beforeAll(async () => {
  await createSchemaAndMigrate()
  alice = await createAuthUser({ name: 'Alice' })
  bob = await createAuthUser({ name: 'Bob' })
})
afterAll(teardown)

describe('sales amounts', () => {
  it('stores exact minor units with no floating-point drift', async () => {
    const amounts = ['0.10', '0.20', '19.99', '4.35', '1.15', '1,250.50']
    const created = []
    for (const a of amounts) created.push(await sales.createSale(input(a, { saleDate: '2026-11-15' }), actor(alice)))
    expect(created.map(s => s.amountMinor)).toEqual([10, 20, 1999, 435, 115, 125050])
    const { totals } = await sales.listSales({ from: '2026-11-15', to: '2026-11-15', status: 'all', page: 1, pageSize: 50 })
    expect(totals).toEqual([{ currency: 'MXN', totalMinor: 10 + 20 + 1999 + 435 + 115 + 125050, count: 6 }])
  })

  it('database rejects non-positive amounts', async () => {
    await expect(sql(`INSERT INTO sales (sale_date, description, amount_minor, currency, created_by) VALUES ('2026-12-01','x',0,'MXN',$1)`, [alice.id]))
      .rejects.toMatchObject({ code: '23514' })
  })
})

describe('sales corrections, voids and audit history', () => {
  it('records actor and time for create, update and void, preserving the original', async () => {
    const s = await sales.createSale(input('350'), actor(alice))
    expect(s.createdByEmail).toBe(alice.email)
    const updated = await sales.updateSale(s.id, input('375.50', { description: 'Gelish + diseño' }), actor(bob))
    expect(updated.amountMinor).toBe(37550)
    const voided = await sales.voidSale(s.id, 'Registro duplicado', actor(alice))
    expect(voided.status).toBe('void')
    expect(voided.voidReason).toBe('Registro duplicado')

    const history = await sales.saleAudit(s.id)
    expect(history.map(h => [h.action, h.actorEmail])).toEqual([['create', alice.email], ['update', bob.email], ['void', alice.email]])
    expect(history[0]!.before).toBeNull()
    expect(history[0]!.after).toMatchObject({ amountMinor: 35000, description: 'Gelish', status: 'active' })
    expect(history[1]!.before).toMatchObject({ amountMinor: 35000, description: 'Gelish' })
    expect(history[1]!.after).toMatchObject({ amountMinor: 37550, description: 'Gelish + diseño' })
    expect(history[2]!.after).toMatchObject({ status: 'void', voidReason: 'Registro duplicado' })
    for (const h of history) expect(Date.parse(h.createdAt)).not.toBeNaN()
  })

  it('void sales are distinguishable, excluded from totals and cannot be edited or voided again', async () => {
    const s = await sales.createSale(input('100', { saleDate: '2026-10-01' }), actor(alice))
    const keep = await sales.createSale(input('50', { saleDate: '2026-10-01' }), actor(alice))
    await sales.voidSale(s.id, 'Error de captura', actor(bob))
    await expect(sales.voidSale(s.id, 'otra vez', actor(bob))).rejects.toMatchObject({ status: 409 })
    await expect(sales.updateSale(s.id, input('1'), actor(bob))).rejects.toMatchObject({ status: 409 })
    const page = await sales.listSales({ from: '2026-10-01', to: '2026-10-01', status: 'all', page: 1, pageSize: 50 })
    expect(page.items.find(i => i.id === s.id)?.status).toBe('void')
    expect(page.totals[0]).toMatchObject({ totalMinor: 5000, count: 1 })
    const onlyVoid = await sales.listSales({ from: '2026-10-01', to: '2026-10-01', status: 'void', page: 1, pageSize: 50 })
    expect(onlyVoid.items.map(i => i.id)).toEqual([s.id])
    expect(keep.status).toBe('active')
  })

  it('filters by date range', async () => {
    await sales.createSale(input('10', { saleDate: '2026-09-01' }), actor(alice))
    await sales.createSale(input('20', { saleDate: '2026-09-15' }), actor(alice))
    const r = await sales.listSales({ from: '2026-09-10', to: '2026-09-30', status: 'all', page: 1, pageSize: 50 })
    expect(r.items.map(i => i.saleDate)).toEqual(['2026-09-15'])
  })

  it('the audit trail is append-only at the database level', async () => {
    const s = await sales.createSale(input('5'), actor(alice))
    await expect(sql(`UPDATE sale_audit SET actor_email = 'x' WHERE sale_id = $1`, [s.id])).rejects.toThrow(/append-only/)
    await expect(sql(`DELETE FROM sale_audit WHERE sale_id = $1`, [s.id])).rejects.toThrow(/append-only/)
  })
})
