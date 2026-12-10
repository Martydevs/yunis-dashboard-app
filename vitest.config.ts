import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parse } from 'dotenv'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

/** DB tests run against the Neon dev branch configured in .env.development. */
function devEnv(): Record<string, string> {
  const file = `${root}.env.development`
  if (!existsSync(file)) return {}
  return Object.fromEntries(Object.entries(parse(readFileSync(file))).filter(([k]) => k.startsWith('NUXT_')))
}

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          root,
          include: ['test/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'db',
          root,
          include: ['test/db/**/*.test.ts'],
          environment: 'node',
          // DB tests share one database; run files sequentially.
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 120_000,
          env: devEnv(),
        },
      },
    ],
  },
})
