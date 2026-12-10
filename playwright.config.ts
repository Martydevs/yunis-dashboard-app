import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
import { parse } from 'dotenv'

/**
 * E2E against a production build of the app made with the test-only identity plugin
 * (YUNIS_TEST_AUTH=1 → .output-e2e), using the Neon dev branch from .env.development.
 */
const devEnv = existsSync('.env.development') ? parse(readFileSync('.env.development')) : {}
process.env.YUNIS_TEST_AUTH_SECRET ??= randomBytes(24).toString('base64url')
const PORT = 3210

export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  globalSetup: './test/e2e/global-setup.ts',
  globalTeardown: './test/e2e/global-teardown.ts',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    locale: 'es-MX',
    timezoneId: 'Europe/Madrid', // deliberately not the salon timezone
  },
  projects: [
    { name: 'flows', testMatch: /flows\.spec\.ts|authz\.spec\.ts|catalog\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', testMatch: /responsive\.spec\.ts/, use: { ...devices['Pixel 7'] } },
    { name: 'tablet', testMatch: /responsive\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } } },
    { name: 'desktop', testMatch: /responsive\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'bun run build:e2e && node .output-e2e/server/index.mjs',
    url: `http://localhost:${PORT}/api/salon`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      ...devEnv,
      PORT: String(PORT),
      NODE_ENV: 'production',
      YUNIS_TEST_AUTH: '1',
      YUNIS_TEST_AUTH_SECRET: process.env.YUNIS_TEST_AUTH_SECRET,
    },
  },
})
