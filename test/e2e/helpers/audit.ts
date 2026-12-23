import type { Page } from '@playwright/test'

export interface ClsEntry {
  value: number
  startTime: number
  sources: string[]
}

export interface LongTaskEntry {
  duration: number
  startTime: number
}

export interface WebVitalsReport {
  ttfbMs: number | null
  fcpMs: number | null
  lcpMs: number | null
  lcpElement: string | null
  cls: number
  clsEntries: ClsEntry[]
  longTasks: LongTaskEntry[]
  domContentLoadedMs: number | null
  loadMs: number | null
}

export interface IconIssue {
  reason: 'zero-size' | 'hidden' | 'empty-svg' | 'unresolved-iconify'
  selector: string
  parentText: string
  parentTag: string
  width: number
  height: number
  outerHtmlSnippet: string
}

export interface IconAuditReport {
  totalChecked: number
  issues: IconIssue[]
}

export interface ButtonContrastIssue {
  state: 'default' | 'hover' | 'focus-visible'
  target: 'text' | 'icon'
  selector: string
  label: string
  fg: string
  bg: string
  ratio: number
  required: number
  disabled: boolean
  insideCalendar: boolean
}

export interface ButtonAuditReport {
  totalChecked: number
  issues: ButtonContrastIssue[]
}

export interface RequestTiming {
  url: string
  method: string
  status: number
  resourceType: string
  startTime: number
  endTime: number
  durationMs: number
}

export interface WaterfallChain {
  first: string
  second: string
  gapMs: number
}

export interface NetworkConsoleReport {
  consoleErrors: string[]
  pageErrors: string[]
  failedResponses: { url: string, status: number, method: string }[]
  slowestRequests: RequestTiming[]
  apiWaterfalls: WaterfallChain[]
}

/**
 * Injects PerformanceObserver hooks before navigation so CLS, LCP, FCP, TTFB, and long tasks
 * are captured from the very beginning of document load.
 */
export async function collectWebVitals(page: Page) {
  await page.addInitScript(() => {
    const store = {
      cls: 0,
      clsEntries: [] as { value: number, startTime: number, sources: string[] }[],
      lcpMs: null as number | null,
      lcpElement: null as string | null,
      fcpMs: null as number | null,
      longTasks: [] as { duration: number, startTime: number }[],
    }
    ;(window as unknown as Record<string, unknown>).__uxVitals = store

    const describeEl = (el: Node | null): string => {
      if (!el) return 'unknown'
      if (el.nodeType !== 1) return el.nodeName.toLowerCase()
      const elem = el as Element
      const tag = (elem.tagName || elem.nodeName || 'node').toLowerCase()
      const id = elem.id ? `#${elem.id}` : ''
      const cls = typeof elem.className === 'string' && elem.className.trim()
        ? `.${elem.className.trim().split(/\s+/).slice(0, 3).join('.')}`
        : ''
      return `${tag}${id}${cls}`
    }

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as Array<{
          value: number
          hadRecentInput: boolean
          startTime: number
          sources?: Array<{ node?: Element | null }>
        }>) {
          if (entry.hadRecentInput) continue
          store.cls += entry.value
          if (entry.value > 0.001) {
            store.clsEntries.push({
              value: Math.round(entry.value * 10000) / 10000,
              startTime: Math.round(entry.startTime),
              sources: (entry.sources ?? []).map(s => describeEl(s.node ?? null)),
            })
          }
        }
      }).observe({ type: 'layout-shift', buffered: true })
    }
    catch {}

    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries() as unknown as Array<{ startTime: number, element?: Element | null }>
        const last = entries[entries.length - 1]
        if (last) {
          store.lcpMs = Math.round(last.startTime)
          store.lcpElement = describeEl(last.element ?? null)
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true })
    }
    catch {}

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.name === 'first-contentful-paint') {
            store.fcpMs = Math.round(entry.startTime)
          }
        }
      }).observe({ type: 'paint', buffered: true })
    }
    catch {}

    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            store.longTasks.push({
              duration: Math.round(entry.duration),
              startTime: Math.round(entry.startTime),
            })
          }
        }
      }).observe({ type: 'longtask', buffered: true })
    }
    catch {}
  })

  return {
    async read(): Promise<WebVitalsReport> {
      return await page.evaluate(() => {
        const store = (window as unknown as Record<string, {
          cls: number
          clsEntries: { value: number, startTime: number, sources: string[] }[]
          lcpMs: number | null
          lcpElement: string | null
          fcpMs: number | null
          longTasks: { duration: number, startTime: number }[]
        }>).__uxVitals ?? {
          cls: 0,
          clsEntries: [],
          lcpMs: null,
          lcpElement: null,
          fcpMs: null,
          longTasks: [],
        }

        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
        const fcpEntry = performance.getEntriesByName('first-contentful-paint')[0]

        return {
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
          fcpMs: store.fcpMs ?? (fcpEntry ? Math.round(fcpEntry.startTime) : null),
          lcpMs: store.lcpMs,
          lcpElement: store.lcpElement,
          cls: Math.round(store.cls * 10000) / 10000,
          clsEntries: store.clsEntries,
          longTasks: store.longTasks,
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
          loadMs: nav ? Math.round(nav.loadEventEnd) : null,
        }
      })
    },
  }
}

/**
 * Audits every visible icon (<svg>, .iconify, or icon placeholder inside buttons/links/nav/cards)
 * for zero-size, hidden opacity/visibility, empty <svg>, or unresolved @nuxt/icon spans.
 */
export async function auditIcons(page: Page): Promise<IconAuditReport> {
  return await page.evaluate(() => {
    const issues: IconIssue[] = []
    let totalChecked = 0

    const isAncestorHidden = (el: Element): boolean => {
      let cur: Element | null = el.parentElement
      while (cur && cur !== document.documentElement) {
        const style = getComputedStyle(cur)
        if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) {
          return true
        }
        if (cur.hasAttribute('hidden') || (cur.tagName === 'DIALOG' && !cur.hasAttribute('open'))) {
          return true
        }
        // Closed daisyUI dropdown content or collapsed containers
        const rect = cur.getBoundingClientRect()
        if (rect.width === 0 && rect.height === 0 && style.overflow === 'hidden') {
          return true
        }
        cur = cur.parentElement
      }
      return false
    }

    const cssSelector = (el: Element): string => {
      const parts: string[] = []
      let cur: Element | null = el
      for (let depth = 0; cur && depth < 4 && cur !== document.body; depth++) {
        let s = cur.tagName.toLowerCase()
        if (cur.id) {
          s += `#${cur.id}`
          parts.unshift(s)
          break
        }
        const cls = typeof cur.className === 'string'
          ? cur.className.trim().split(/\s+/).filter(c => c && !c.includes(':')).slice(0, 2)
          : []
        if (cls.length) s += `.${cls.join('.')}`
        parts.unshift(s)
        cur = cur.parentElement
      }
      return parts.join(' > ')
    }

    const candidates = Array.from(document.querySelectorAll('svg, .iconify, [class*="i-lucide-"]'))
    const seen = new Set<Element>()

    for (const el of candidates) {
      if (seen.has(el)) continue
      seen.add(el)
      if (el.closest('nuxt-devtools-frame, #nuxt-devtools-container')) continue
      if (isAncestorHidden(el)) continue

      const style = getComputedStyle(el)
      if (style.display === 'none') continue

      totalChecked++
      const rect = el.getBoundingClientRect()
      const parent = el.parentElement
      const parentText = (parent?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
      const parentTag = parent?.tagName.toLowerCase() ?? ''
      const snippet = el.outerHTML.slice(0, 140)

      const isSvg = el.tagName.toLowerCase() === 'svg'
      const isIconifySpan = !isSvg && (el.classList.contains('iconify') || /\bi-lucide-/.test(el.className))

      if (style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) {
        issues.push({
          reason: 'hidden',
          selector: cssSelector(el),
          parentText,
          parentTag,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          outerHtmlSnippet: snippet,
        })
        continue
      }

      if (rect.width === 0 || rect.height === 0) {
        issues.push({
          reason: 'zero-size',
          selector: cssSelector(el),
          parentText,
          parentTag,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          outerHtmlSnippet: snippet,
        })
        continue
      }

      if (isSvg) {
        const hasGeometry = el.querySelector('path, circle, rect, line, polyline, polygon, ellipse, use, text, image') !== null
        if (!hasGeometry) {
          issues.push({
            reason: 'empty-svg',
            selector: cssSelector(el),
            parentText,
            parentTag,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            outerHtmlSnippet: snippet,
          })
        }
      }
      else if (isIconifySpan) {
        const hasChildSvg = el.querySelector('svg') !== null
        const maskImg = style.maskImage || (style as unknown as Record<string, string>).webkitMaskImage || 'none'
        const bgImg = style.backgroundImage || 'none'
        if (!hasChildSvg && maskImg === 'none' && bgImg === 'none') {
          issues.push({
            reason: 'unresolved-iconify',
            selector: cssSelector(el),
            parentText,
            parentTag,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            outerHtmlSnippet: snippet,
          })
        }
      }
    }

    return { totalChecked, issues }
  })
}

/**
 * Walks visible buttons, a.btn, and [role="button"] elements and computes WCAG contrast ratios
 * for text and child SVG icons against composited ancestor backgrounds.
 */
export async function auditButtons(page: Page, options?: { checkHover?: boolean }): Promise<ButtonAuditReport> {
  const defaultReport = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!

    const parseColor = (cssColor: string): [number, number, number, number] => {
      if (!cssColor || cssColor === 'transparent' || cssColor === 'none') return [0, 0, 0, 0]
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000000'
      ctx.fillStyle = cssColor
      ctx.fillRect(0, 0, 1, 1)
      const data = ctx.getImageData(0, 0, 1, 1).data
      return [data[0]!, data[1]!, data[2]!, data[3]! / 255]
    }

    const blend = (fg: [number, number, number, number], bg: [number, number, number, number]): [number, number, number, number] => {
      const a = fg[3] + bg[3] * (1 - fg[3])
      if (a === 0) return [255, 255, 255, 1]
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / a,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / a,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / a,
        a,
      ]
    }

    const luminance = (rgb: [number, number, number, number]): number => {
      const ch = [rgb[0], rgb[1], rgb[2]].map((v) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!
    }

    const contrastRatio = (c1: [number, number, number, number], c2: [number, number, number, number]): number => {
      const l1 = luminance(c1)
      const l2 = luminance(c2)
      const lighter = Math.max(l1, l2)
      const darker = Math.min(l1, l2)
      return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100
    }

    const effectiveOpacity = (el: Element): number => {
      let op = 1
      let cur: Element | null = el
      while (cur && cur !== document.documentElement) {
        const s = getComputedStyle(cur)
        op *= Number.parseFloat(s.opacity) || 1
        cur = cur.parentElement
      }
      return op
    }

    const getEffectiveBg = (el: Element): [number, number, number, number] => {
      const layers: [number, number, number, number][] = []
      let cur: Element | null = el
      while (cur && cur !== document.documentElement) {
        const style = getComputedStyle(cur)
        const c = parseColor(style.backgroundColor)
        const op = Number.parseFloat(style.opacity)
        if (c[3] > 0) {
          layers.push([c[0], c[1], c[2], c[3] * (Number.isNaN(op) ? 1 : op)])
        }
        cur = cur.parentElement
      }
      const rootBg = parseColor(getComputedStyle(document.documentElement).backgroundColor)
      let acc: [number, number, number, number] = rootBg[3] > 0 ? rootBg : [255, 255, 255, 1]
      for (let i = layers.length - 1; i >= 0; i--) {
        acc = blend(layers[i]!, acc)
      }
      return acc
    }

    const fmtRgb = (c: [number, number, number, number]) =>
      `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`

    const cssSelector = (el: Element): string => {
      let s = el.tagName.toLowerCase()
      if (el.id) return `${s}#${el.id}`
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\s+/).filter(c => c && !c.includes(':')).slice(0, 3)
        : []
      if (cls.length) s += `.${cls.join('.')}`
      return s
    }

    const isVisible = (el: Element): boolean => {
      const rect = el.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return false
      let cur: Element | null = el
      while (cur && cur !== document.documentElement) {
        const style = getComputedStyle(cur)
        if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) {
          return false
        }
        if (cur.hasAttribute('hidden') || (cur.tagName === 'DIALOG' && !cur.hasAttribute('open'))) {
          return false
        }
        cur = cur.parentElement
      }
      return true
    }

    const issues: ButtonContrastIssue[] = []
    let totalChecked = 0
    const buttons = Array.from(document.querySelectorAll('button, a.btn, [role="button"]'))

    for (const el of buttons) {
      if (el.closest('nuxt-devtools-frame, #nuxt-devtools-container')) continue
      if (!isVisible(el)) continue

      totalChecked++
      const style = getComputedStyle(el)
      const bg = getEffectiveBg(el)
      const op = effectiveOpacity(el)
      const rawFg = parseColor(style.color)
      const fg = blend([rawFg[0], rawFg[1], rawFg[2], rawFg[3] * op], bg)

      const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)
      const ariaLabel = el.getAttribute('aria-label') || el.getAttribute('title') || ''
      const label = text || ariaLabel || cssSelector(el)
      const disabled = (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true'
      const insideCalendar = el.closest('.wx-calendar') !== null

      const fontSize = Number.parseFloat(style.fontSize) || 14
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400
      const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700)

      if (text.length > 0) {
        const required = isLargeText ? 3.0 : 4.5
        const ratio = contrastRatio(fg, bg)
        if (ratio < required) {
          issues.push({
            state: 'default',
            target: 'text',
            selector: cssSelector(el),
            label,
            fg: fmtRgb(fg),
            bg: fmtRgb(bg),
            ratio,
            required,
            disabled,
            insideCalendar,
          })
        }
      }

      const svgs = Array.from(el.querySelectorAll('svg'))
      for (const svg of svgs) {
        const svgRect = svg.getBoundingClientRect()
        if (svgRect.width === 0 || svgRect.height === 0) continue
        const svgStyle = getComputedStyle(svg)
        const svgColor = parseColor(svgStyle.color)
        const svgOp = effectiveOpacity(svg)
        const effectiveIconColor = blend([svgColor[0], svgColor[1], svgColor[2], svgColor[3] * svgOp], bg)
        const ratio = contrastRatio(effectiveIconColor, bg)
        if (ratio < 3.0) {
          issues.push({
            state: 'default',
            target: 'icon',
            selector: cssSelector(el),
            label,
            fg: fmtRgb(effectiveIconColor),
            bg: fmtRgb(bg),
            ratio,
            required: 3.0,
            disabled,
            insideCalendar,
          })
          break
        }
      }
    }

    return { totalChecked, issues }
  })

  if (options?.checkHover) {
    const hoverLocator = page.locator('button:visible:not([disabled]), a.btn:visible, [role="button"]:visible')
    const count = Math.min(await hoverLocator.count(), 15)
    for (let i = 0; i < count; i++) {
      const btn = hoverLocator.nth(i)
      try {
        await btn.hover({ timeout: 1000 })
        const hoverIssue = await btn.evaluate((el) => {
          const canvas = document.createElement('canvas')
          canvas.width = 1
          canvas.height = 1
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!
          const parseColor = (cssColor: string): [number, number, number, number] => {
            if (!cssColor || cssColor === 'transparent' || cssColor === 'none') return [0, 0, 0, 0]
            ctx.clearRect(0, 0, 1, 1)
            ctx.fillStyle = cssColor
            ctx.fillRect(0, 0, 1, 1)
            const d = ctx.getImageData(0, 0, 1, 1).data
            return [d[0]!, d[1]!, d[2]!, d[3]! / 255]
          }
          const blend = (fg: [number, number, number, number], bg: [number, number, number, number]): [number, number, number, number] => {
            const a = fg[3] + bg[3] * (1 - fg[3])
            if (a === 0) return [255, 255, 255, 1]
            return [
              (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / a,
              (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / a,
              (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / a,
              a,
            ]
          }
          const lum = (rgb: [number, number, number, number]) => {
            const ch = [rgb[0], rgb[1], rgb[2]].map((v) => {
              const s = v / 255
              return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
            })
            return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!
          }
          const layers: [number, number, number, number][] = []
          let cur: Element | null = el
          while (cur && cur !== document.documentElement) {
            const c = parseColor(getComputedStyle(cur).backgroundColor)
            if (c[3] > 0) layers.push(c)
            cur = cur.parentElement
          }
          const rootBg = parseColor(getComputedStyle(document.documentElement).backgroundColor)
          let bg: [number, number, number, number] = rootBg[3] > 0 ? rootBg : [255, 255, 255, 1]
          for (let j = layers.length - 1; j >= 0; j--) bg = blend(layers[j]!, bg)

          const fg = blend(parseColor(getComputedStyle(el).color), bg)
          const l1 = lum(fg)
          const l2 = lum(bg)
          const ratio = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100
          const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)
          const required = text.length > 0 ? 4.5 : 3.0
          if (ratio < required) {
            return {
              state: 'hover' as const,
              target: (text.length > 0 ? 'text' : 'icon') as 'text' | 'icon',
              selector: el.tagName.toLowerCase(),
              label: text || el.getAttribute('aria-label') || 'button',
              fg: `rgb(${Math.round(fg[0])}, ${Math.round(fg[1])}, ${Math.round(fg[2])})`,
              bg: `rgb(${Math.round(bg[0])}, ${Math.round(bg[1])}, ${Math.round(bg[2])})`,
              ratio,
              required,
              disabled: false,
              insideCalendar: el.closest('.wx-calendar') !== null,
            }
          }
          return null
        })
        if (hoverIssue) defaultReport.issues.push(hoverIssue)
      }
      catch {
        // Element may have moved or detached
      }
    }
  }

  return defaultReport
}

/**
 * Attaches console, pageerror, and network listeners to a Page to detect runtime errors,
 * failed HTTP responses, slow requests, and sequential /api/ request waterfalls.
 */
export function auditNetworkAndConsole(page: Page) {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const failedResponses: { url: string, status: number, method: string }[] = []
  const inFlight = new Map<string, { startTime: number, method: string, resourceType: string }>()
  const timings: RequestTiming[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text())
    }
  })

  page.on('pageerror', (err) => {
    pageErrors.push(err.message)
  })

  page.on('request', (req) => {
    inFlight.set(`${req.method()} ${req.url()}`, {
      startTime: Date.now(),
      method: req.method(),
      resourceType: req.resourceType(),
    })
  })

  page.on('response', (res) => {
    const req = res.request()
    const key = `${req.method()} ${req.url()}`
    const meta = inFlight.get(key)
    const endTime = Date.now()
    const startTime = meta?.startTime ?? endTime
    const status = res.status()

    if (status >= 400) {
      failedResponses.push({ url: req.url(), status, method: req.method() })
    }

    timings.push({
      url: req.url(),
      method: req.method(),
      status,
      resourceType: meta?.resourceType ?? req.resourceType(),
      startTime,
      endTime,
      durationMs: Math.max(0, endTime - startTime),
    })
  })

  return {
    reset() {
      consoleErrors.length = 0
      pageErrors.length = 0
      failedResponses.length = 0
      inFlight.clear()
      timings.length = 0
    },
    read(): NetworkConsoleReport {
      const slowestRequests = [...timings]
        .sort((a, b) => b.durationMs - a.durationMs)
        .slice(0, 8)

      const apiReqs = timings
        .filter(t => t.url.includes('/api/'))
        .sort((a, b) => a.startTime - b.startTime)

      const apiWaterfalls: WaterfallChain[] = []
      for (let i = 1; i < apiReqs.length; i++) {
        const prev = apiReqs[i - 1]!
        const curr = apiReqs[i]!
        if (curr.startTime >= prev.endTime - 5) {
          apiWaterfalls.push({
            first: new URL(prev.url).pathname,
            second: new URL(curr.url).pathname,
            gapMs: Math.max(0, curr.startTime - prev.endTime),
          })
        }
      }

      return {
        consoleErrors: [...consoleErrors],
        pageErrors: [...pageErrors],
        failedResponses: [...failedResponses],
        slowestRequests,
        apiWaterfalls,
      }
    },
  }
}
