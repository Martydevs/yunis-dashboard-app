import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium, defineConfig, devices } from '@playwright/test'
import { parse } from 'dotenv'

function resolveChromiumExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  }
  const defaultExec = chromium.executablePath()
  if (defaultExec && existsSync(defaultExec)) return undefined
  const cacheDir = process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'ms-playwright')
    : join(homedir(), '.cache', 'ms-playwright')
  if (!existsSync(cacheDir)) return undefined
  const dirs = readdirSync(cacheDir)
    .filter(d => d.startsWith('chromium_headless_shell-'))
    .sort()
    .reverse()
  for (const dir of dirs) {
    const candidate = process.platform === 'win32'
      ? join(cacheDir, dir, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
      : join(cacheDir, dir, 'chrome-headless-shell-linux64', 'chrome-headless-shell')
    if (existsSync(candidate)) return candidate
  }
  return undefined
}

const CHROMIUM_EXECUTABLE = resolveChromiumExecutable()

/**
 * E2E against a production build of the app made with the test-only identity plugin
 * (YUNIS_TEST_AUTH=1 → .output-e2e), using the Neon dev branch from .env.
 */
const devEnv = existsSync('.env') ? parse(readFileSync('.env')) : {}
process.env.YUNIS_TEST_AUTH_SECRET ??= randomBytes(24).toString('base64url')
const PORT = 3210
const EXTERNAL_UX_URL = process.env.UX_AUDIT_BASE_URL

export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  globalSetup: EXTERNAL_UX_URL ? undefined : './test/e2e/global-setup.ts',
  globalTeardown: EXTERNAL_UX_URL ? undefined : './test/e2e/global-teardown.ts',
  use: {
    baseURL: EXTERNAL_UX_URL ?? `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    locale: 'es-MX',
    timezoneId: 'Europe/Madrid', // deliberately not the salon timezone
    launchOptions: CHROMIUM_EXECUTABLE ? { executablePath: CHROMIUM_EXECUTABLE } : undefined,
  },
  projects: [
    { name: 'flows', testMatch: /flows\.spec\.ts|authz\.spec\.ts|auth-ui\.spec\.ts|users-password\.spec\.ts|catalog\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', testMatch: /responsive\.spec\.ts|ux-audit\.spec\.ts|settings-hours\.spec\.ts/, use: { ...devices['Pixel 7'] } },
    { name: 'tablet', testMatch: /responsive\.spec\.ts|ux-audit\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } } },
    { name: 'desktop', testMatch: /responsive\.spec\.ts|ux-audit\.spec\.ts|settings-hours\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: EXTERNAL_UX_URL
    ? undefined
    : {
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
