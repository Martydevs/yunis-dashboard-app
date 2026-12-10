/**
 * TEST-ONLY identity injection. Bundled into the server ONLY when the app is built with
 * YUNIS_TEST_AUTH=1 (see nuxt.config.ts); production builds never contain this file.
 *
 * Real sign-in needs an emailed OTP that automated tests cannot read (Neon stores it hashed), so
 * e2e tests present a user id via cookie, guarded by a runtime secret. The role is still read from
 * the database on every request, exactly like the real path.
 */
import { getCookie } from 'h3'
import { roleFor } from '../../server/lib/roles'

export default defineNitroPlugin((nitro) => {
  const secret = process.env.YUNIS_TEST_AUTH_SECRET
  if (!secret || secret.length < 24) throw new Error('Test-auth build requires YUNIS_TEST_AUTH_SECRET (24+ chars).')
  console.warn('[yunis] TEST AUTH BUILD — never deploy this build.')

  nitro.hooks.hook('request', async (event) => {
    const raw = getCookie(event, 'yunis-test-user')
    if (!raw || getCookie(event, 'yunis-test-secret') !== secret) return
    const u = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { id: string, email: string, name: string }
    event.context.currentUser = { id: u.id, email: u.email, name: u.name, role: await roleFor(u.id) }
  })
})
