import AxeBuilder from '@axe-core/playwright'
import { type BrowserContext, expect, type Page, test as base } from '@playwright/test'
import { type E2EUser, loadState } from './db'

export const state = () => loadState()

/** Signs a browser context in as a test user (test-auth build only). */
export async function signInAs(context: BrowserContext, user: E2EUser | null) {
  await context.clearCookies({ name: 'yunis-test-user' })
  if (!user) return
  const url = new URL(test.info().project.use.baseURL!)
  await context.addCookies([
    { name: 'yunis-test-user', value: Buffer.from(JSON.stringify({ id: user.id, email: user.email, name: user.name })).toString('base64url'), domain: url.hostname, path: '/' },
    { name: 'yunis-test-secret', value: process.env.YUNIS_TEST_AUTH_SECRET!, domain: url.hostname, path: '/' },
  ])
}

export async function setTheme(context: BrowserContext, theme: 'yunis' | 'yunis-dark') {
  const url = new URL(test.info().project.use.baseURL!)
  await context.addCookies([{ name: 'yunis-theme', value: theme, domain: url.hostname, path: '/' }])
}

/** WCAG 2.1 A/AA automated checks (axe-core). Third-party calendar internals are excluded. */
export async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('.wx-calendar')
    .exclude('nuxt-devtools-frame')
    .analyze()
  const summary = results.violations.map(v => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
  expect(summary, `${label}: axe violations`).toEqual([])
}

/** Navigates and waits until Nuxt has hydrated, so clicks reach Vue handlers. */
export async function gotoHydrated(page: Page, path: string) {
  const res = await page.goto(path)
  await page.waitForFunction(() => {
    const el = document.querySelector('#__nuxt') as (Element & { __vue_app__?: { $nuxt?: { isHydrating?: boolean } } }) | null
    return el?.__vue_app__?.$nuxt?.isHydrating === false
  })
  return res
}

export const test = base
export { expect }
