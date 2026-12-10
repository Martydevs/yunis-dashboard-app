import { existsSync, readFileSync } from 'node:fs'
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { parse } from 'dotenv'
import { e2ePool, loadState } from './db'

async function deleteObjects(keys: string[]) {
  if (!keys.length) return
  const env = existsSync('.env.development') ? parse(readFileSync('.env.development')) : {}
  const s3 = new S3Client({
    region: env.NUXT_AWS_REGION,
    endpoint: env.NUXT_AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    credentials: { accessKeyId: env.NUXT_AWS_ACCESS_KEY_ID!, secretAccessKey: env.NUXT_AWS_SECRET_ACCESS_KEY! },
  })
  for (const Key of keys) await s3.send(new DeleteObjectCommand({ Bucket: env.NUXT_BUCKET, Key })).catch(() => {})
  s3.destroy()
}

/** Removes everything the e2e run created on the dev branch and restores salon settings. */
export default async function globalTeardown() {
  const state = loadState()
  const pool = e2ePool()
  const ids = Object.values(state.users).map(u => u.id)
  try {
    await pool.query('DELETE FROM appointments WHERE client_id = ANY($1::uuid[]) OR created_by = ANY($1::uuid[])', [ids])
    await pool.query('DELETE FROM closures WHERE created_by = ANY($1::uuid[])', [ids])
    // sale_audit is append-only by trigger; disable it only for this cleanup of test data.
    await pool.query('BEGIN')
    await pool.query('ALTER TABLE sale_audit DISABLE TRIGGER sale_audit_no_update')
    await pool.query('DELETE FROM sale_audit WHERE sale_id IN (SELECT id FROM sales WHERE created_by = ANY($1::uuid[]))', [ids])
    await pool.query('ALTER TABLE sale_audit ENABLE TRIGGER sale_audit_no_update')
    await pool.query('COMMIT')
    await pool.query('DELETE FROM sales WHERE created_by = ANY($1::uuid[])', [ids])
    const { rows: designs } = await pool.query<{ image_key: string }>('DELETE FROM designs WHERE created_by = ANY($1::uuid[]) RETURNING image_key', [ids])
    await deleteObjects(designs.map(d => d.image_key))
    await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [ids])
    await pool.query('DELETE FROM neon_auth."user" WHERE id = ANY($1::uuid[])', [ids])
    const s = state.settings as Record<string, unknown>
    await pool.query(
      'UPDATE salon_settings SET name = $1, timezone = $2, currency = $3, appointment_minutes = $4, booking_horizon_days = $5 WHERE id = 1',
      [s.name, s.timezone, s.currency, s.appointment_minutes, s.booking_horizon_days],
    )
    await pool.query('DELETE FROM business_hours')
    for (const h of state.hours as { weekday: number, opens_at: string, closes_at: string }[]) {
      await pool.query('INSERT INTO business_hours (weekday, opens_at, closes_at) VALUES ($1, $2, $3)', [h.weekday, h.opens_at, h.closes_at])
    }
  }
  catch (error) {
    await pool.query('ROLLBACK').catch(() => {})
    throw error
  }
  finally {
    await pool.end()
  }
}
