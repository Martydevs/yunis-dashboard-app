import type { Locator, Page } from '@playwright/test'
import { expect, expectAccessible, gotoHydrated, setTheme, signInAs, state, test } from './fixtures'

interface Box {
  x: number
  y: number
  width: number
  height: number
}

function rectsOverlap(a: Box, b: Box, tolerance = 0.5): boolean {
  return (
    a.x < b.x + b.width - tolerance
    && a.x + a.width > b.x + tolerance
    && a.y < b.y + b.height - tolerance
    && a.y + a.height > b.y + tolerance
  )
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth, `${contextLabel}: horizontal overflow (${scrollWidth} > ${clientWidth})`).toBeLessThanOrEqual(clientWidth)
}

async function assertIntervalsSeparated(page: Page, contextLabel: string) {
  const rows = page.locator('[data-interval-uid]')
  const count = await rows.count()
  expect(count, `${contextLabel}: expected at least one open interval`).toBeGreaterThan(0)

  for (let i = 0; i < count; i++) {
    const row = rows.nth(i)
    const labels = row.locator('label.input')
    const inputs = row.locator('input[type="time"]')
    const removeBtn = row.getByRole('button', { name: /^Quitar intervalo/ })

    const openLabelBox = await labels.nth(0).boundingBox()
    const closeLabelBox = await labels.nth(1).boundingBox()
    const openInputBox = await inputs.nth(0).boundingBox()
    const closeInputBox = await inputs.nth(1).boundingBox()
    const removeBtnBox = await removeBtn.boundingBox()

    expect(openLabelBox, `${contextLabel}: row ${i} open label box`).not.toBeNull()
    expect(closeLabelBox, `${contextLabel}: row ${i} close label box`).not.toBeNull()
    expect(openInputBox, `${contextLabel}: row ${i} open input box`).not.toBeNull()
    expect(closeInputBox, `${contextLabel}: row ${i} close input box`).not.toBeNull()
    expect(removeBtnBox, `${contextLabel}: row ${i} remove button box`).not.toBeNull()

    // Native time inputs must stay contained within their wrapping daisyUI labels.
    expect(openInputBox!.x + openInputBox!.width, `${contextLabel}: row ${i} open input overflows label`).toBeLessThanOrEqual(openLabelBox!.x + openLabelBox!.width + 1)
    expect(closeInputBox!.x + closeInputBox!.width, `${contextLabel}: row ${i} close input overflows label`).toBeLessThanOrEqual(closeLabelBox!.x + closeLabelBox!.width + 1)

    // No time label/input may overlap each other or the remove button.
    expect(rectsOverlap(openLabelBox!, closeLabelBox!), `${contextLabel}: row ${i} open and close labels overlap`).toBe(false)
    expect(rectsOverlap(openLabelBox!, removeBtnBox!), `${contextLabel}: row ${i} open label overlaps remove button`).toBe(false)
    expect(rectsOverlap(closeLabelBox!, removeBtnBox!), `${contextLabel}: row ${i} close label overlaps remove button`).toBe(false)
    expect(rectsOverlap(openInputBox!, removeBtnBox!), `${contextLabel}: row ${i} open input overlaps remove button`).toBe(false)
    expect(rectsOverlap(closeInputBox!, removeBtnBox!), `${contextLabel}: row ${i} close input overlaps remove button`).toBe(false)
  }
}

function dayCard(page: Page, weekday: number): Locator {
  return page.locator(`[data-weekday="${weekday}"]`)
}

async function readDayIntervals(page: Page, weekday: number): Promise<[string, string][]> {
  const rows = dayCard(page, weekday).locator('[data-interval-uid]')
  const count = await rows.count()
  const out: [string, string][] = []
  for (let i = 0; i < count; i++) {
    const inputs = rows.nth(i).locator('input[type="time"]')
    out.push([await inputs.nth(0).inputValue(), await inputs.nth(1).inputValue()])
  }
  return out
}

for (const theme of ['yunis', 'yunis-dark'] as const) {
  test(`layout, zero overlap, zero overflow, and WCAG 2.1 AA in ${theme}`, async ({ page, context }, testInfo) => {
    await signInAs(context, state().users.admin)
    await setTheme(context, theme)
    await gotoHydrated(page, '/panel/ajustes')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

    const label = `${testInfo.project.name}/${theme}`
    await assertNoHorizontalOverflow(page, label)
    await assertIntervalsSeparated(page, label)
    await expectAccessible(page, `/panel/ajustes default (${label})`)

    // Open copy menu and verify layout + accessibility remain clean.
    const monday = dayCard(page, 1)
    await monday.getByRole('button', { name: /Copiar horario del Lunes/ }).click()
    await expect(monday.getByRole('region', { name: 'Copiar horario del Lunes' })).toBeVisible()
    await assertNoHorizontalOverflow(page, `${label} copy menu open`)
    await expectAccessible(page, `/panel/ajustes copy menu (${label})`)
    await page.keyboard.press('Escape')
    await expect(monday.getByRole('region', { name: 'Copiar horario del Lunes' })).toHaveCount(0)

    // Trigger inline validation error and verify error state contrast/a11y.
    const firstClose = monday.locator('input[type="time"]').nth(1)
    await firstClose.fill('08:00')
    await expect(monday.getByText('La hora de cierre debe ser posterior a la de apertura.')).toBeVisible()
    await expectAccessible(page, `/panel/ajustes validation error (${label})`)
  })
}

test('open/closed toggle preserves intervals in session and defaults to 10:00–19:00 without snapshot', async ({ page, context }) => {
  await signInAs(context, state().users.admin)
  await setTheme(context, 'yunis')
  await gotoHydrated(page, '/panel/ajustes')

  const monday = dayCard(page, 1)
  const mondayToggle = monday.getByRole('checkbox', { name: 'Abierto el Lunes' })
  await expect(mondayToggle).toBeChecked()

  // Configure two custom intervals on Monday.
  await monday.locator('input[type="time"]').nth(0).fill('08:30')
  await monday.locator('input[type="time"]').nth(1).fill('13:30')
  await monday.getByRole('button', { name: /Agregar intervalo para Lunes/ }).click()
  const rows = monday.locator('[data-interval-uid]')
  await expect(rows).toHaveCount(2)
  await rows.nth(1).locator('input[type="time"]').nth(0).fill('15:00')
  await rows.nth(1).locator('input[type="time"]').nth(1).fill('20:00')

  // Toggle off → displays Cerrado and hides intervals/copy control.
  await mondayToggle.uncheck()
  await expect(monday.getByText('Cerrado')).toBeVisible()
  await expect(monday.locator('[data-interval-uid]')).toHaveCount(0)
  await expect(monday.getByRole('button', { name: /Copiar horario del Lunes/ })).toHaveCount(0)

  // Toggle back on → restores both custom intervals.
  await mondayToggle.check()
  expect(await readDayIntervals(page, 1)).toEqual([['08:30', '13:30'], ['15:00', '20:00']])

  // Toggle a closed day (Sunday) on → adds default 10:00–19:00.
  const sunday = dayCard(page, 0)
  const sundayToggle = sunday.getByRole('checkbox', { name: 'Abierto el Domingo' })
  if (await sundayToggle.isChecked()) {
    // Ensure a fresh closed state without snapshot only if needed.
    await sunday.getByRole('button', { name: /Quitar intervalo del Domingo/ }).first().click()
  }
  await expect(sunday.getByText('Cerrado')).toBeVisible()
  await sundayToggle.check()
  expect(await readDayIntervals(page, 0)).toEqual([['10:00', '19:00']])
})

test('quick copy supports Lunes a viernes, custom day selection, and Todos los días without auto-saving', async ({ page, context }) => {
  await signInAs(context, state().users.admin)
  await setTheme(context, 'yunis')
  await gotoHydrated(page, '/panel/ajustes')

  let saveRequests = 0
  page.on('request', (req) => {
    if (req.url().includes('/api/admin/settings') && req.method() === 'PUT') {
      saveRequests++
    }
  })

  // Set two intervals on Monday.
  const monday = dayCard(page, 1)
  await monday.locator('input[type="time"]').nth(0).fill('09:00')
  await monday.locator('input[type="time"]').nth(1).fill('13:00')
  await monday.getByRole('button', { name: /Agregar intervalo para Lunes/ }).click()
  const mondayRows = monday.locator('[data-interval-uid]')
  await mondayRows.nth(1).locator('input[type="time"]').nth(0).fill('15:00')
  await mondayRows.nth(1).locator('input[type="time"]').nth(1).fill('19:30')

  const expected: [string, string][] = [['09:00', '13:00'], ['15:00', '19:30']]

  // 1. Preset: Lunes a viernes.
  const copyTrigger = monday.getByRole('button', { name: /Copiar horario del Lunes/ })
  await copyTrigger.click()
  await monday.getByRole('button', { name: 'Lunes a viernes' }).click()

  await expect(page.getByRole('status').filter({ hasText: 'Horario del Lunes copiado a Lunes–Viernes.' })).toBeVisible()
  for (const weekday of [2, 3, 4, 5]) {
    expect(await readDayIntervals(page, weekday)).toEqual(expected)
  }

  // 2. Custom selection: copy Monday to Sábado only.
  await copyTrigger.click()
  const menu = monday.getByRole('region', { name: 'Copiar horario del Lunes' })
  await menu.getByLabel('Sábado').check()
  await menu.getByRole('button', { name: 'Aplicar' }).click()

  await expect(page.getByRole('status').filter({ hasText: 'Horario del Lunes copiado a Sábado.' })).toBeVisible()
  expect(await readDayIntervals(page, 6)).toEqual(expected)

  // 3. Preset: Todos los días (including Sunday).
  await copyTrigger.click()
  await monday.getByRole('button', { name: 'Todos los días' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Horario del Lunes copiado a todos los días.' })).toBeVisible()
  expect(await readDayIntervals(page, 0)).toEqual(expected)

  // 4. Escape closes menu and returns focus to trigger.
  await copyTrigger.click()
  await expect(menu).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(copyTrigger).toBeFocused()

  expect(saveRequests, 'quick copy must not save automatically').toBe(0)
})

test('inline validation catches inverted, overlapping, and cleared times and blocks submission', async ({ page, context }) => {
  await signInAs(context, state().users.admin)
  await setTheme(context, 'yunis')
  await gotoHydrated(page, '/panel/ajustes')

  let saveRequests = 0
  page.on('request', (req) => {
    if (req.url().includes('/api/admin/settings') && req.method() === 'PUT') {
      saveRequests++
    }
  })

  const monday = dayCard(page, 1)
  const copyTrigger = monday.getByRole('button', { name: /Copiar horario del Lunes/ })
  const saveButton = page.getByRole('button', { name: 'Guardar ajustes' })

  // 1. Close time <= open time.
  const firstOpen = monday.locator('input[type="time"]').nth(0)
  const firstClose = monday.locator('input[type="time"]').nth(1)
  await firstOpen.fill('14:00')
  await firstClose.fill('10:00')

  await expect(monday.getByText('La hora de cierre debe ser posterior a la de apertura.')).toBeVisible()
  await expect(firstClose).toHaveAttribute('aria-invalid', 'true')
  const describedBy = await firstClose.getAttribute('aria-describedby')
  expect(describedBy).toBeTruthy()
  await expect(page.locator(`#${describedBy}`)).toContainText('La hora de cierre debe ser posterior a la de apertura.')
  await expect(copyTrigger).toBeDisabled()

  await saveButton.click()
  expect(saveRequests, 'inverted interval must block PUT /api/admin/settings').toBe(0)
  await expect(page.locator('[aria-invalid="true"]').first()).toBeFocused()

  // 2. Overlapping intervals on the same day.
  await firstOpen.fill('10:00')
  await firstClose.fill('15:00')
  await expect(copyTrigger).toBeEnabled()

  await monday.getByRole('button', { name: /Agregar intervalo para Lunes/ }).click()
  const secondRow = monday.locator('[data-interval-uid]').nth(1)
  await secondRow.locator('input[type="time"]').nth(0).fill('14:00')
  await secondRow.locator('input[type="time"]').nth(1).fill('19:00')

  await expect(monday.getByText('Los horarios de un mismo día no pueden traslaparse.').first()).toBeVisible()
  await expect(copyTrigger).toBeDisabled()

  await saveButton.click()
  expect(saveRequests, 'overlapping intervals must block PUT /api/admin/settings').toBe(0)

  // 3. Removing second interval restores validity; clearing time flags empty input without coercing to 00:00.
  await secondRow.getByRole('button', { name: /Quitar intervalo del Lunes/ }).click()
  await expect(copyTrigger).toBeEnabled()

  await firstOpen.fill('')
  expect(await firstOpen.inputValue()).toBe('')
  await expect(monday.getByText('Indica hora de apertura y cierre.')).toBeVisible()
  await expect(firstOpen).toHaveAttribute('aria-invalid', 'true')
  await expect(copyTrigger).toBeDisabled()

  await saveButton.click()
  expect(saveRequests, 'empty time must block PUT /api/admin/settings').toBe(0)
})

test('saving modified hours persists across reload', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Persistence test runs once on desktop')

  await signInAs(context, state().users.admin)
  await setTheme(context, 'yunis')
  await gotoHydrated(page, '/panel/ajustes')

  const originalRes = await page.request.get('/api/admin/settings')
  expect(originalRes.ok()).toBe(true)
  const original = await originalRes.json()

  try {
    const monday = dayCard(page, 1)
    await monday.locator('input[type="time"]').nth(0).fill('09:30')
    await monday.locator('input[type="time"]').nth(1).fill('18:30')
    await monday.getByRole('button', { name: /Copiar horario del Lunes/ }).click()
    await monday.getByRole('button', { name: 'Lunes a viernes' }).click()

    await page.getByRole('button', { name: 'Guardar ajustes' }).click()
    await expect(page.getByText('Ajustes guardados. Las citas existentes no se modificaron.')).toBeVisible()

    await gotoHydrated(page, '/panel/ajustes')
    for (const weekday of [1, 2, 3, 4, 5]) {
      expect(await readDayIntervals(page, weekday)).toEqual([['09:30', '18:30']])
    }
  }
  finally {
    const restoreRes = await page.request.put('/api/admin/settings', { data: original })
    expect(restoreRes.ok()).toBe(true)
  }
})
