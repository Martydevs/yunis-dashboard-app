import { expect, expectAccessible, gotoHydrated, signInAs, test } from './fixtures'

test.describe('/entrar authentication UI', () => {
  test.beforeEach(async ({ context }) => {
    await signInAs(context, null)
  })

  test('defaults to email and password sign-in, switches to sign-up and back, and toggles secondary email OTP', async ({ page }) => {
    await gotoHydrated(page, '/entrar')

    const modeGroup = page.getByRole('group', { name: 'Tipo de acceso' })
    const signInToggle = modeGroup.getByRole('button', { name: 'Iniciar sesión' })
    const signUpToggle = modeGroup.getByRole('button', { name: 'Crear cuenta' })

    await expect(page.getByRole('heading', { name: 'Entrar', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Correo electrónico')).toBeVisible()
    await expect(page.getByLabel('Contraseña')).toBeVisible()
    await expect(page.getByLabel('Tu nombre (opcional)')).toHaveCount(0)
    await expect(signInToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(signUpToggle).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('form button[type="submit"]')).toHaveText('Entrar')
    await expectAccessible(page, '/entrar (password sign-in)')

    // Switch to sign-up mode
    await signUpToggle.click()
    await expect(signUpToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Tu nombre (opcional)')).toBeVisible()
    await expect(page.getByText('Mínimo 8 caracteres.')).toBeVisible()
    await expect(page.locator('form button[type="submit"]')).toHaveText('Crear cuenta')
    await expectAccessible(page, '/entrar (password sign-up)')

    // Switch back to sign-in mode
    await signInToggle.click()
    await expect(page.getByLabel('Tu nombre (opcional)')).toHaveCount(0)
    await expect(page.locator('form button[type="submit"]')).toHaveText('Entrar')

    // Switch to secondary email OTP form
    await page.getByRole('button', { name: 'Entrar con código por correo' }).click()
    await expect(page.getByLabel('Contraseña')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Enviar código' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Usar correo y contraseña' })).toBeVisible()
    await expectAccessible(page, '/entrar (secondary otp)')

    // Switch back to primary password form
    await page.getByRole('button', { name: 'Usar correo y contraseña' }).click()
    await expect(page.getByLabel('Contraseña')).toBeVisible()
    await expect(page.locator('form button[type="submit"]')).toHaveText('Entrar')
  })

  test('shows Spanish validation errors for invalid email and short sign-up password without leaving /entrar', async ({ page }) => {
    await gotoHydrated(page, '/entrar')

    // Invalid email on sign-in
    await page.getByLabel('Correo electrónico').fill('correo-invalido')
    await page.getByLabel('Contraseña').fill('password123')
    await page.locator('form button[type="submit"]').click()

    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Escribe un correo válido.')
    await expect(page.getByLabel('Correo electrónico')).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(/\/entrar$/)

    // Short password on sign-up
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await page.getByLabel('Correo electrónico').fill('cliente@ejemplo.com')
    await page.getByLabel('Contraseña').fill('1234567')
    await page.locator('form button[type="submit"]').click()

    await expect(alert).toContainText('La contraseña debe tener al menos 8 caracteres.')
    await expect(page.getByLabel('Contraseña')).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(/\/entrar$/)
  })
})
