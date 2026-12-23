import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, gotoHydrated, setTheme, signInAs, state, test } from './fixtures'
import {
  auditButtons,
  auditIcons,
  auditNetworkAndConsole,
  collectWebVitals,
} from './helpers/audit'

const PUBLIC_PAGES = ['/', '/catalogo', '/reservar', '/entrar', '/mis-citas'] as const
const PANEL_PAGES = ['/panel', '/panel/citas', '/panel/ventas', '/panel/disenos', '/panel/usuarios', '/panel/ajustes'] as const
const THEMES = ['yunis', 'yunis-dark'] as const

const STORAGE_STATE_PATH = process.env.UX_AUDIT_STORAGE_STATE
const AUDIT_SCOPE = (process.env.UX_AUDIT_SCOPE ?? 'all') as 'public' | 'panel' | 'all'
const AUDIT_PHASE = process.env.UX_AUDIT_PHASE ?? 'run'
const REPORT_ONLY = process.env.UX_AUDIT_REPORT_ONLY === '1'
const OUT_DIR = join('test-results', 'ux-audit', AUDIT_PHASE)
const REPORT_FILE = join('test-results', 'ux-audit', `${AUDIT_PHASE}-report.jsonl`)

function ensureOutDir() {
  mkdirSync(OUT_DIR, { recursive: true })
}

function slugifyPath(path: string) {
  return path === '/' ? 'home' : path.replace(/^\//, '').replace(/\//g, '-')
}

async function applyAuth(context: import('@playwright/test').BrowserContext, authenticated: boolean) {
  if (!authenticated) {
    await context.clearCookies()
    return
  }

  if (STORAGE_STATE_PATH && existsSync(STORAGE_STATE_PATH)) {
    const raw = JSON.parse(readFileSync(STORAGE_STATE_PATH, 'utf8')) as {
      cookies?: Parameters<import('@playwright/test').BrowserContext['addCookies']>[0]
    }
    if (raw.cookies?.length) {
      await context.addCookies(raw.cookies)
    }
    return
  }

  await signInAs(context, state().users.admin)
}

async function runPageAudit(
  page: import('@playwright/test').Page,
  vitalsHandle: Awaited<ReturnType<typeof collectWebVitals>>,
  netHandle: ReturnType<typeof auditNetworkAndConsole>,
  path: string,
  theme: (typeof THEMES)[number],
  viewportName: string,
) {
  ensureOutDir()
  netHandle.reset()

  await gotoHydrated(page, path)
  // Allow client-only widgets (e.g. SVAR Calendar), fonts, and images to settle
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(500)

  const actualUrl = new URL(page.url()).pathname
  const screenshotPath = join(OUT_DIR, `${viewportName}-${theme}-${slugifyPath(path)}.png`)
  await page.screenshot({ path: screenshotPath, fullPage: true })

  const [vitals, icons, buttons] = await Promise.all([
    vitalsHandle.read(),
    auditIcons(page),
    auditButtons(page, { checkHover: viewportName === 'desktop' }),
  ])
  const network = netHandle.read()

  const appAxe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('.wx-calendar')
    .exclude('nuxt-devtools-frame')
    .analyze()

  const hasCalendar = (await page.locator('.wx-calendar').count()) > 0
  let calendarAxeViolations: { id: string, impact: string | null | undefined, targets: string[] }[] = []
  if (hasCalendar) {
    const calAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .include('.wx-calendar')
      .analyze()
    calendarAxeViolations = calAxe.violations.map(v => ({
      id: v.id,
      impact: v.impact,
      targets: v.nodes.slice(0, 5).map(n => n.target.join(' ')),
    }))
  }

  const appAxeViolations = appAxe.violations.map(v => ({
    id: v.id,
    impact: v.impact,
    targets: v.nodes.slice(0, 5).map(n => n.target.join(' ')),
  }))

  const record = {
    phase: AUDIT_PHASE,
    viewport: viewportName,
    theme,
    path,
    actualUrl,
    screenshotPath,
    vitals,
    icons,
    buttons,
    network,
    appAxeViolations,
    calendarAxeViolations,
  }

  appendFileSync(REPORT_FILE, `${JSON.stringify(record)}\n`)

  if (!REPORT_ONLY) {
    expect(icons.issues, `${path} (${theme}/${viewportName}): broken/invisible icons`).toEqual([])

    const activeAppButtonIssues = buttons.issues.filter(i => !i.disabled && !i.insideCalendar)
    expect(activeAppButtonIssues, `${path} (${theme}/${viewportName}): button contrast issues`).toEqual([])

    expect(appAxeViolations, `${path} (${theme}/${viewportName}): axe violations`).toEqual([])
    expect(vitals.cls, `${path} (${theme}/${viewportName}): CLS should stay below 0.1`).toBeLessThan(0.1)
    expect(network.pageErrors, `${path} (${theme}/${viewportName}): uncaught page errors`).toEqual([])
  }
}

for (const theme of THEMES) {
  test.describe(`UX Audit [${theme}]`, () => {
    if (AUDIT_SCOPE === 'all' || AUDIT_SCOPE === 'public') {
      test(`public pages audit (${theme})`, async ({ page, context }, testInfo) => {
        test.setTimeout(180_000)
        await applyAuth(context, false)
        await setTheme(context, theme)
        const vitalsHandle = await collectWebVitals(page)
        const netHandle = auditNetworkAndConsole(page)
        for (const path of PUBLIC_PAGES) {
          await runPageAudit(page, vitalsHandle, netHandle, path, theme, testInfo.project.name)
        }
      })
    }

    if (AUDIT_SCOPE === 'all' || AUDIT_SCOPE === 'panel') {
      test(`panel pages audit (${theme})`, async ({ page, context }, testInfo) => {
        test.setTimeout(240_000)
        await applyAuth(context, true)
        await setTheme(context, theme)
        const vitalsHandle = await collectWebVitals(page)
        const netHandle = auditNetworkAndConsole(page)
        for (const path of PANEL_PAGES) {
          await runPageAudit(page, vitalsHandle, netHandle, path, theme, testInfo.project.name)
        }
      })
    }
  })
}
