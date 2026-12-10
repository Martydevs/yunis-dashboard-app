import { randomUUID } from 'node:crypto'
import { e2ePool, type E2EState, type E2EUser, saveState } from './db'

/** Creates e2e users (dev branch), snapshots salon settings, and opens the salon every day 09–18. */
export default async function globalSetup() {
  const pool = e2ePool()
  try {
    const mk = async (key: string, role: E2EUser['role']): Promise<E2EUser> => {
      const id = randomUUID()
      const user = { id, email: `yunis-e2e-${key}-${id.slice(0, 6)}@example.com`, name: `E2E ${key}`, role }
      await pool.query(
        `INSERT INTO neon_auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES ($1, $2, $3, true, now(), now())`,
        [user.id, user.name, user.email],
      )
      if (role !== 'client') await pool.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [id, role])
      return user
    }
    const { rows: settings } = await pool.query('SELECT * FROM salon_settings WHERE id = 1')
    const { rows: hours } = await pool.query('SELECT weekday, opens_at::text, closes_at::text FROM business_hours')
    const { rows: admins } = await pool.query(`SELECT count(*)::int AS n FROM user_roles WHERE role = 'admin'`)
    const state: E2EState = {
      users: {
        admin: await mk('admin', 'admin'),
        accountant: await mk('accountant', 'accountant'),
        client: await mk('client', 'client'),
        client2: await mk('client2', 'client'),
      },
      settings: settings[0],
      hours,
      hadAdmins: admins[0].n > 0,
    }
    await pool.query('DELETE FROM business_hours')
    for (let d = 0; d < 7; d++) await pool.query(`INSERT INTO business_hours (weekday, opens_at, closes_at) VALUES ($1, '09:00', '18:00')`, [d])
    await pool.query(`UPDATE salon_settings SET timezone = 'America/Monterrey', appointment_minutes = 60, booking_horizon_days = 60 WHERE id = 1`)
    saveState(state)
  }
  finally {
    await pool.end()
  }
}
