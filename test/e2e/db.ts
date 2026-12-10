import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'dotenv'
import pg from 'pg'

/** Direct DB access for e2e setup/teardown on the Neon dev branch. */
export function e2ePool() {
  const env = existsSync('.env.development') ? parse(readFileSync('.env.development')) : {}
  const raw = env.NUXT_DATABASE_URL ?? process.env.NUXT_DATABASE_URL
  if (!raw) throw new Error('NUXT_DATABASE_URL missing (.env.development)')
  const u = new URL(raw)
  u.searchParams.set('sslmode', 'verify-full')
  return new pg.Pool({ connectionString: u.toString(), max: 2 })
}

export interface E2EUser { id: string, email: string, name: string, role: 'admin' | 'accountant' | 'client' }
export interface E2EState {
  users: Record<'admin' | 'accountant' | 'client' | 'client2', E2EUser>
  settings: unknown
  hours: unknown[]
  hadAdmins: boolean
}

const STATE = 'test/e2e/.state.json'
export const saveState = (s: E2EState) => writeFileSync(STATE, JSON.stringify(s, null, 2))
export const loadState = (): E2EState => JSON.parse(readFileSync(STATE, 'utf8'))
