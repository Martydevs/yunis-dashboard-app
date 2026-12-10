import { expect, expectAccessible, gotoHydrated, setTheme, signInAs, state, test } from './fixtures'

/** Runs on phone, tablet and desktop projects, in both themes. */
for (const theme of ['yunis', 'yunis-dark'] as const) {
  test.describe(`theme ${theme}`, () => {
    test.beforeEach(async ({ context }) => {
      await setTheme(context, theme)
    })

    test('public pages render the chosen theme and pass automated accessibility checks', async ({ page, context }) => {
      await signInAs(context, null)
      for (const path of ['/', '/catalogo', '/reservar', '/entrar']) {
        await gotoHydrated(page, path)
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expectAccessible(page, `${path} (${theme})`)
      }
    })

    test('staff pages pass automated accessibility checks', async ({ page, context }) => {
      await signInAs(context, state().users.admin)
      for (const path of ['/panel', '/panel/citas', '/panel/ventas', '/panel/disenos', '/panel/usuarios', '/panel/ajustes']) {
        await gotoHydrated(page, path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expectAccessible(page, `${path} (${theme})`)
      }
    })
  })
}

test('theme choice persists across reloads', async ({ page, context }) => {
  await signInAs(context, null)
  await context.clearCookies({ name: 'yunis-theme' })
  await gotoHydrated(page, '/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'yunis')
  await page.getByRole('button', { name: 'Usar tema oscuro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'yunis-dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'yunis-dark')
})

test('keyboard users can reach every public destination with visible focus', async ({ page, context }) => {
  await signInAs(context, null)
  await gotoHydrated(page, '/')
  const isPhone = (page.viewportSize()?.width ?? 1024) < 768
  if (isPhone) {
    const menu = page.getByRole('button', { name: 'Abrir menú' })
    await menu.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Cerrar menú' })).toHaveAttribute('aria-expanded', 'true')
  }
  const nav = page.getByRole('navigation', { name: isPhone ? 'Principal (móvil)' : 'Principal' })
  for (const name of ['Catálogo', 'Reservar cita', 'Mis citas']) {
    const link = nav.getByRole('link', { name })
    await link.focus()
    await expect(link).toBeFocused()
    const outline = await link.evaluate(el => getComputedStyle(el).outlineStyle)
    expect(outline, `${name} focus outline`).not.toBe('none')
  }
  await nav.getByRole('link', { name: 'Catálogo' }).press('Enter')
  await expect(page).toHaveURL(/\/catalogo/)
})

test('staff navigation works by keyboard at this viewport', async ({ page, context }) => {
  await signInAs(context, state().users.admin)
  await gotoHydrated(page, '/panel')
  const isDesktop = (page.viewportSize()?.width ?? 0) >= 1024
  if (!isDesktop) {
    const open = page.getByRole('button', { name: 'Abrir navegación del panel' })
    await open.focus()
    await page.keyboard.press('Enter')
  }
  const link = page.getByRole('navigation', { name: 'Panel' }).getByRole('link', { name: 'Ventas' })
  await expect(link).toBeVisible()
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/panel\/ventas/)
})
