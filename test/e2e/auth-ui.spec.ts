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
    await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeVisible()
    await expect(page.locator('form button[type="submit"]')).toHaveText('Entrar')
    await expectAccessible(page, '/entrar (password sign-in)')

    // Switch to sign-up mode
    await signUpToggle.click()
    await expect(signUpToggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Tu nombre (opcional)')).toBeVisible()
    await expect(page.getByText('Mínimo 8 caracteres.')).toBeVisible()
    await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toHaveCount(0)
    await expect(page.locator('form button[type="submit"]')).toHaveText('Crear cuenta')
    await expectAccessible(page, '/entrar (password sign-up)')

    // Switch back to sign-in mode
    await signInToggle.click()
    await expect(page.getByLabel('Tu nombre (opcional)')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeVisible()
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

  test('navigates to password reset with email pre-fill, validates inputs, toggles visibility, handles errors, and completes reset', async ({ page }) => {
    await gotoHydrated(page, '/entrar')

    // Pre-fill email in sign-in and open password reset flow
    await page.getByLabel('Correo electrónico').fill('Cliente@Ejemplo.com')
    await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click()

    await expect(page.getByRole('heading', { name: 'Restablecer contraseña', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Correo electrónico')).toHaveValue('Cliente@Ejemplo.com')
    await expect(page.getByRole('button', { name: 'Volver a iniciar sesión' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Entrar con código por correo' })).toHaveCount(0)
    await expectAccessible(page, '/entrar (reset password step 1)')

    // Invalid email validation on step 1
    await page.getByLabel('Correo electrónico').fill('correo-invalido')
    await page.getByRole('button', { name: 'Enviar código' }).click()
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('Escribe un correo válido.')
    await expect(page.getByLabel('Correo electrónico')).toHaveAttribute('aria-invalid', 'true')

    // Mock send-verification-otp and advance to step 2
    let capturedOtpSend: { email?: string, type?: string } | null = null
    await page.route('**/api/auth/email-otp/send-verification-otp', async (route) => {
      capturedOtpSend = route.request().postDataJSON() as { email?: string, type?: string }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify({ success: true }),
      })
    })

    await page.getByLabel('Correo electrónico').fill('Cliente@Ejemplo.com')
    await page.getByRole('button', { name: 'Enviar código' }).click()

    expect(capturedOtpSend).toEqual({ email: 'cliente@ejemplo.com', type: 'forget-password' })
    await expect(page.getByRole('status').filter({ hasText: 'Si existe una cuenta con ese correo, te enviamos un código de 6 dígitos.' })).toBeVisible()

    const codeInput = page.getByLabel('Código de 6 dígitos')
    const newPasswordInput = page.getByLabel('Nueva contraseña')
    const confirmPasswordInput = page.getByLabel('Confirmar contraseña')
    const saveButton = page.getByRole('button', { name: 'Guardar nueva contraseña' })

    await expect(codeInput).toBeVisible()
    await expect(newPasswordInput).toBeVisible()
    await expect(confirmPasswordInput).toBeVisible()
    await expectAccessible(page, '/entrar (reset password step 2)')

    // Password visibility toggle
    await expect(newPasswordInput).toHaveAttribute('type', 'password')
    await expect(confirmPasswordInput).toHaveAttribute('type', 'password')
    const showButton = page.getByRole('button', { name: 'Mostrar contraseñas' })
    await expect(showButton).toHaveAttribute('aria-pressed', 'false')
    await showButton.click()
    await expect(newPasswordInput).toHaveAttribute('type', 'text')
    await expect(confirmPasswordInput).toHaveAttribute('type', 'text')
    const hideButton = page.getByRole('button', { name: 'Ocultar contraseñas' })
    await expect(hideButton).toHaveAttribute('aria-pressed', 'true')
    await hideButton.click()
    await expect(newPasswordInput).toHaveAttribute('type', 'password')
    await expect(confirmPasswordInput).toHaveAttribute('type', 'password')

    // Invalid OTP validation
    await codeInput.fill('12345')
    await newPasswordInput.fill('NuevaClave123!')
    await confirmPasswordInput.fill('NuevaClave123!')
    await saveButton.click()
    await expect(alert).toContainText('El código tiene 6 dígitos.')
    await expect(codeInput).toHaveAttribute('aria-invalid', 'true')

    // Short password validation
    await codeInput.fill('123456')
    await newPasswordInput.fill('1234567')
    await confirmPasswordInput.fill('1234567')
    await saveButton.click()
    await expect(alert).toContainText('La contraseña debe tener al menos 8 caracteres.')
    await expect(newPasswordInput).toHaveAttribute('aria-invalid', 'true')

    // Mismatched password validation
    await newPasswordInput.fill('NuevaClave123!')
    await confirmPasswordInput.fill('OtraClave123!')
    await saveButton.click()
    await expect(alert).toContainText('Las contraseñas no coinciden.')
    await expect(confirmPasswordInput).toHaveAttribute('aria-invalid', 'true')
    await expectAccessible(page, '/entrar (reset password validation error)')

    // Mock invalid OTP upstream response, then successful reset
    let resetAttempts = 0
    let capturedReset: { email?: string, otp?: string, password?: string } | null = null
    await page.route('**/api/auth/email-otp/reset-password', async (route) => {
      resetAttempts += 1
      capturedReset = route.request().postDataJSON() as { email?: string, otp?: string, password?: string }
      if (resetAttempts === 1) {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          headers: { 'cache-control': 'no-store' },
          body: JSON.stringify({ code: 'INVALID_OTP', message: 'Invalid OTP' }),
        })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify({ status: true }),
      })
    })

    await confirmPasswordInput.fill('NuevaClave123!')
    await saveButton.click()
    await expect(alert).toContainText('El código no es válido. Revisa e intenta de nuevo.')
    await expect(codeInput).toHaveAttribute('aria-invalid', 'true')

    // Retry succeeds and returns to sign-in with email pre-filled and success notice
    await saveButton.click()
    expect(capturedReset).toEqual({
      email: 'cliente@ejemplo.com',
      otp: '123456',
      password: 'NuevaClave123!',
    })
    await expect(page.getByRole('heading', { name: 'Entrar', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Correo electrónico')).toHaveValue('cliente@ejemplo.com')
    await expect(page.getByRole('status').filter({ hasText: 'Actualizamos tu contraseña. Ya puedes iniciar sesión con tu nueva contraseña.' })).toBeVisible()
    await expectAccessible(page, '/entrar (post-reset sign-in)')

    // Navigating into reset and clicking "Volver a iniciar sesión" returns cleanly
    await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click()
    await expect(page.getByRole('heading', { name: 'Restablecer contraseña', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Volver a iniciar sesión' }).click()
    await expect(page.getByRole('heading', { name: 'Entrar', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Contraseña')).toBeVisible()
  })
})
