import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAuthUser, createSchemaAndMigrate, sql, teardown } from './setup'

const { bootstrapFirstAdmin, changeUserRole, recoverAdmin, RoleChangeError, roleFor } = await import('../../server/lib/roles')
const { consumeOtpSend } = await import('../../server/lib/otp-throttle')

beforeAll(createSchemaAndMigrate)
afterAll(teardown)

async function adminCount() {
  const { rows } = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM user_roles WHERE role = 'admin'`)
  return rows[0]!.n
}

describe('first administrator bootstrap and operator recovery', () => {
  it('bootstraps the first admin only once', async () => {
    const first = await createAuthUser()
    const second = await createAuthUser()
    await expect(bootstrapFirstAdmin(first.email)).resolves.toMatchObject({ id: first.id, role: 'admin' })
    await expect(bootstrapFirstAdmin(second.email)).rejects.toMatchObject({ code: 'already_bootstrapped' })
    expect(await roleFor(second.id)).toBe('client')
  })

  it('recovery promotes an existing verified account without an admin session', async () => {
    const user = await createAuthUser()
    await expect(recoverAdmin(user.email.toUpperCase())).resolves.toMatchObject({ id: user.id, role: 'admin' })
    expect(await roleFor(user.id)).toBe('admin')
  })

  it('recovery refuses unknown and unverified accounts', async () => {
    const unverified = await createAuthUser({ verified: false })
    await expect(recoverAdmin('nobody-here@example.com')).rejects.toMatchObject({ code: 'not_found' })
    await expect(recoverAdmin(unverified.email)).rejects.toMatchObject({ code: 'not_verified' })
    expect(await roleFor(unverified.id)).toBe('client')
  })
})

describe('role management', () => {
  it('new accounts are clients and role changes take effect on the next lookup', async () => {
    const actor = await createAuthUser()
    const user = await createAuthUser()
    expect(await roleFor(user.id)).toBe('client')
    await changeUserRole(user.id, 'accountant', actor.id)
    expect(await roleFor(user.id)).toBe('accountant')
    await changeUserRole(user.id, 'client', actor.id)
    expect(await roleFor(user.id)).toBe('client')
  })

  it('rejects unknown users', async () => {
    const actor = await createAuthUser()
    await expect(changeUserRole('00000000-0000-4000-8000-00000000abcd', 'admin', actor.id)).rejects.toBeInstanceOf(RoleChangeError)
  })

  it('never leaves the salon without an administrator, even under concurrent demotions', async () => {
    // Reduce to exactly two administrators inside this isolated schema.
    await sql(`DELETE FROM user_roles WHERE role = 'admin'`)
    const a = await createAuthUser()
    const b = await createAuthUser()
    await changeUserRole(a.id, 'admin', a.id)
    await changeUserRole(b.id, 'admin', a.id)
    expect(await adminCount()).toBe(2)

    for (let round = 0; round < 3; round++) {
      const results = await Promise.allSettled([
        changeUserRole(a.id, 'client', b.id),
        changeUserRole(b.id, 'accountant', a.id),
      ])
      const ok = results.filter(r => r.status === 'fulfilled')
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      expect(ok).toHaveLength(1)
      expect(rejected).toHaveLength(1)
      expect(rejected[0]!.reason).toMatchObject({ code: 'last_admin' })
      expect(await adminCount()).toBe(1)
      // Restore two admins for the next round.
      await sql(`DELETE FROM user_roles WHERE role = 'admin'`)
      await changeUserRole(a.id, 'admin', a.id)
      await changeUserRole(b.id, 'admin', a.id)
    }
  })

  it('rejects demoting the only administrator', async () => {
    await sql(`DELETE FROM user_roles WHERE role = 'admin'`)
    const only = await createAuthUser()
    await changeUserRole(only.id, 'admin', only.id)
    await expect(changeUserRole(only.id, 'client', only.id)).rejects.toMatchObject({ code: 'last_admin' })
    expect(await roleFor(only.id)).toBe('admin')
  })
})

describe('OTP abuse limits (per email)', () => {
  it('allows 5 sends per window, then refuses, and resets after the window', async () => {
    const email = `throttle-${Date.now()}@example.com`
    const results = []
    for (let i = 0; i < 6; i++) results.push(await consumeOtpSend(email))
    expect(results).toEqual([true, true, true, true, true, false])
    // Case-insensitive: the same mailbox shares the counter.
    expect(await consumeOtpSend(email.toUpperCase())).toBe(false)
    await sql(`UPDATE auth_email_throttle SET window_start = now() - interval '16 minutes' WHERE email = $1`, [email])
    expect(await consumeOtpSend(email)).toBe(true)
  })

  it('counts concurrent sends atomically', async () => {
    const email = `throttle-burst-${Date.now()}@example.com`
    const results = await Promise.all(Array.from({ length: 10 }, () => consumeOtpSend(email)))
    expect(results.filter(Boolean)).toHaveLength(5)
  })
})
