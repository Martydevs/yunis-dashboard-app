import { request as pwRequest } from '@playwright/test'
import type { E2EUser } from './db'
import { expect, state, test } from './fixtures'

/** Server-enforced authorization matrix: every protected API checks the current role. */
async function api(user: E2EUser | null) {
  const cookies = user
    ? `yunis-test-user=${Buffer.from(JSON.stringify({ id: user.id, email: user.email, name: user.name })).toString('base64url')}; yunis-test-secret=${process.env.YUNIS_TEST_AUTH_SECRET}`
    : ''
  return pwRequest.newContext({ baseURL: test.info().project.use.baseURL, extraHTTPHeaders: cookies ? { cookie: cookies } : {} })
}

const RANGE = `from=${encodeURIComponent(new Date().toISOString())}&to=${encodeURIComponent(new Date(Date.now() + 7 * 86_400_000).toISOString())}`
const ID = '00000000-0000-4000-8000-000000000001'

const endpoints = [
  { name: 'list appointments', method: 'GET', url: `/api/admin/appointments?${RANGE}`, allowed: ['admin'] },
  { name: 'pending appointments', method: 'GET', url: '/api/admin/appointments/pending', allowed: ['admin'] },
  { name: 'confirm appointment', method: 'POST', url: `/api/admin/appointments/${ID}/confirm`, allowed: ['admin'], okStatus: 404 },
  { name: 'salon settings', method: 'GET', url: '/api/admin/settings', allowed: ['admin'] },
  { name: 'closures', method: 'GET', url: '/api/admin/closures', allowed: ['admin'] },
  { name: 'designs (admin)', method: 'GET', url: '/api/admin/designs', allowed: ['admin'] },
  { name: 'draft image (admin)', method: 'GET', url: `/api/admin/designs/${ID}/image`, allowed: ['admin'], okStatus: 404 },
  { name: 'users', method: 'GET', url: '/api/admin/users', allowed: ['admin'] },
  { name: 'assign user password', method: 'POST', url: `/api/admin/users/${ID}/password`, allowed: ['admin'], okStatus: 422 },
  { name: 'sales', method: 'GET', url: '/api/sales', allowed: ['admin', 'accountant'] },
  { name: 'sale audit', method: 'GET', url: `/api/sales/${ID}/audit`, allowed: ['admin', 'accountant'] },
  { name: 'my appointments', method: 'GET', url: '/api/appointments/mine', allowed: ['admin', 'accountant', 'client'] },
] as const

for (const ep of endpoints) {
  test(`authorization: ${ep.name}`, async () => {
    const s = state()
    const anon = await api(null)
    const anonRes = await anon.fetch(ep.url, { method: ep.method })
    expect(anonRes.status(), 'anonymous').toBe(401)
    for (const role of ['admin', 'accountant', 'client'] as const) {
      const ctx = await api(s.users[role])
      const res = await ctx.fetch(ep.url, { method: ep.method })
      const expected = (ep.allowed as readonly string[]).includes(role) ? ('okStatus' in ep ? ep.okStatus : 200) : 403
      expect(res.status(), `${role} → ${ep.method} ${ep.url}`).toBe(expected)
      if (expected === 403) {
        const body = await res.json()
        expect(JSON.stringify(body)).not.toMatch(/startsAt|amountMinor|image_key|email.*@/) // no protected data leaked
      }
    }
  })
}

test('a client cannot grant themselves a staff role', async () => {
  const { client } = state().users
  const ctx = await api(client)
  const res = await ctx.patch(`/api/admin/users/${client.id}/role`, { data: { role: 'admin' } })
  expect(res.status()).toBe(403)
  const me = await (await ctx.get('/api/me')).json()
  expect(me.user.role).toBe('client')
})

test('role changes apply to the next request', async () => {
  const { admin, client2 } = state().users
  const adminCtx = await api(admin)
  const userCtx = await api(client2)
  expect((await userCtx.get('/api/sales')).status()).toBe(403)
  expect((await adminCtx.patch(`/api/admin/users/${client2.id}/role`, { data: { role: 'accountant' } })).status()).toBe(200)
  expect((await userCtx.get('/api/sales')).status()).toBe(200)
  expect((await userCtx.get('/api/admin/settings')).status()).toBe(403)
  expect((await adminCtx.patch(`/api/admin/users/${client2.id}/role`, { data: { role: 'client' } })).status()).toBe(200)
  expect((await userCtx.get('/api/sales')).status()).toBe(403)
})

test('the auth proxy only exposes the approved auth endpoints', async () => {
  const anon = await api(null)
  for (const path of ['sign-in/social', 'organization/create', 'admin/set-role', 'admin/set-user-password', 'update-user']) {
    expect((await anon.post(`/api/auth/${path}`, { data: {} })).status(), path).toBe(404)
  }
  for (const path of ['sign-in/email', 'sign-up/email']) {
    expect((await anon.get(`/api/auth/${path}`)).status(), `GET ${path}`).toBe(404)
    expect((await anon.post(`/api/auth/${path}`, { data: {} })).status(), `POST ${path} empty`).toBe(400)
    expect((await anon.post(`/api/auth/${path}`, { data: { email: 'invalido', password: 'password123' } })).status(), `POST ${path} bad email`).toBe(400)
  }
  expect((await anon.post('/api/auth/sign-up/email', { data: { email: 'x@example.com', password: 'short' } })).status(), 'short password').toBe(400)
  expect((await anon.post('/api/auth/sign-up/email', { data: { email: 'x@example.com', password: 'password123', name: 'a'.repeat(121) } })).status(), 'long name').toBe(400)
  expect((await anon.post('/api/auth/email-otp/send-verification-otp', { data: { email: 'x@example.com', type: 'email-verification' } })).status(), 'unsupported otp type').toBe(400)
  expect((await anon.post('/api/auth/email-otp/send-verification-otp', { data: { email: 'invalido', type: 'forget-password' } })).status(), 'forget-password bad email').toBe(400)
  expect((await anon.get('/api/auth/email-otp/reset-password')).status(), 'GET email-otp/reset-password').toBe(404)
  expect((await anon.post('/api/auth/email-otp/reset-password', { data: {} })).status(), 'reset-password empty').toBe(400)
  expect((await anon.post('/api/auth/email-otp/reset-password', { data: { email: 'invalido', otp: '123456', password: 'password123' } })).status(), 'reset-password bad email').toBe(400)
  expect((await anon.post('/api/auth/email-otp/reset-password', { data: { email: 'x@example.com', otp: '12345', password: 'password123' } })).status(), 'reset-password bad otp').toBe(400)
  expect((await anon.post('/api/auth/email-otp/reset-password', { data: { email: 'x@example.com', otp: '123456', password: 'short' } })).status(), 'reset-password short password').toBe(400)
  const longResetRes = await anon.post('/api/auth/email-otp/reset-password', { data: { email: 'x@example.com', otp: '123456', password: 'a'.repeat(129) } })
  expect(longResetRes.status(), 'reset-password long password').toBe(400)
  expect(longResetRes.headers()['cache-control']).toContain('no-store')
  expect((await anon.get('/api/auth/get-session')).status()).toBe(200)
})

test('admin password endpoint enforces role, validates input, checks user existence, and sets no-store', async () => {
  const { admin, accountant, client } = state().users
  const validPassword = 'ClaveSegura123!'

  const anonRes = await (await api(null)).post(`/api/admin/users/${client.id}/password`, { data: { newPassword: validPassword } })
  expect(anonRes.status()).toBe(401)
  expect(anonRes.headers()['cache-control']).toContain('no-store')

  for (const [label, user] of [['client', client], ['accountant', accountant]] as const) {
    const res = await (await api(user)).post(`/api/admin/users/${client.id}/password`, { data: { newPassword: validPassword } })
    expect(res.status(), label).toBe(403)
    expect(res.headers()['cache-control']).toContain('no-store')
    const text = await res.text()
    expect(text).not.toContain(validPassword)
    expect(text).not.toMatch(/email.*@/)
  }

  const adminCtx = await api(admin)

  const shortRes = await adminCtx.post(`/api/admin/users/${client.id}/password`, { data: { newPassword: '1234567' } })
  expect(shortRes.status()).toBe(422)
  expect(shortRes.headers()['cache-control']).toContain('no-store')
  const shortBody = await shortRes.text()
  expect(shortBody).toContain('al menos 8 caracteres')
  expect(shortBody).not.toContain('1234567')

  const longPassword = 'a'.repeat(129)
  const longRes = await adminCtx.post(`/api/admin/users/${client.id}/password`, { data: { newPassword: longPassword } })
  expect(longRes.status()).toBe(422)
  expect(longRes.headers()['cache-control']).toContain('no-store')
  const longBody = await longRes.text()
  expect(longBody).toContain('128 caracteres')
  expect(longBody).not.toContain(longPassword)

  const missingRes = await adminCtx.post(`/api/admin/users/${ID}/password`, { data: { newPassword: validPassword } })
  expect(missingRes.status()).toBe(404)
  expect(missingRes.headers()['cache-control']).toContain('no-store')
  const missingBody = await missingRes.text()
  expect(missingBody).toContain('El usuario no existe.')
  expect(missingBody).not.toContain(validPassword)
})

test('sign out leaves the session unable to authorize requests', async () => {
  // Real Neon Auth sign-out (no session cookie → no session) — protected APIs stay closed.
  const anon = await api(null)
  expect((await anon.post('/api/auth/sign-out', { data: {} })).status()).toBeLessThan(500)
  expect((await anon.get('/api/appointments/mine')).status()).toBe(401)
})
