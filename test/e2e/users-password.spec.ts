import { expect, expectAccessible, gotoHydrated, signInAs, state, test } from './fixtures'

test.describe('/panel/usuarios assign password dialog', () => {
  test('opens dialog, validates short/mismatched passwords in Spanish, toggles visibility, resets on close, and reports success', async ({ page, context }) => {
    const { admin, client } = state().users
    await signInAs(context, admin)
    await gotoHydrated(page, '/panel/usuarios')

    await expect(page.getByRole('heading', { name: 'Usuarios y roles', level: 1 })).toBeVisible()

    const trigger = page.getByRole('button', { name: `Asignar contraseña a ${client.email}` })
    await expect(trigger).toBeVisible()
    await trigger.click()

    const dialog = page.getByRole('dialog', { name: 'Asignar contraseña' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveCSS('opacity', '1')
    await expect(dialog.locator('.modal-box')).toHaveCSS('opacity', '1')
    await expect(dialog).toContainText(client.email)
    await expectAccessible(page, '/panel/usuarios (assign password dialog open)')

    const newPasswordInput = dialog.getByLabel('Nueva contraseña')
    const confirmPasswordInput = dialog.getByLabel('Confirmar contraseña')
    const submitButton = dialog.getByRole('button', { name: 'Guardar contraseña' })

    // Visibility toggle
    await expect(newPasswordInput).toHaveAttribute('type', 'password')
    await expect(confirmPasswordInput).toHaveAttribute('type', 'password')
    const showButton = dialog.getByRole('button', { name: 'Mostrar contraseñas' })
    await expect(showButton).toHaveAttribute('aria-pressed', 'false')
    await showButton.click()
    await expect(newPasswordInput).toHaveAttribute('type', 'text')
    await expect(confirmPasswordInput).toHaveAttribute('type', 'text')
    const hideButton = dialog.getByRole('button', { name: 'Ocultar contraseñas' })
    await expect(hideButton).toHaveAttribute('aria-pressed', 'true')
    await hideButton.click()
    await expect(newPasswordInput).toHaveAttribute('type', 'password')
    await expect(confirmPasswordInput).toHaveAttribute('type', 'password')

    // Short password validation
    await newPasswordInput.fill('1234567')
    await confirmPasswordInput.fill('1234567')
    await submitButton.click()
    const alert = dialog.getByRole('alert')
    await expect(alert).toContainText('La contraseña debe tener al menos 8 caracteres.')
    await expect(newPasswordInput).toHaveAttribute('aria-invalid', 'true')

    // Mismatched password validation
    await newPasswordInput.fill('ClaveValida123!')
    await confirmPasswordInput.fill('OtraClave123!')
    await submitButton.click()
    await expect(alert).toContainText('Las contraseñas no coinciden.')
    await expect(confirmPasswordInput).toHaveAttribute('aria-invalid', 'true')
    await expectAccessible(page, '/panel/usuarios (assign password dialog validation error)')

    // Closing clears inputs, visibility toggle, and errors
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialog).not.toBeVisible()

    await trigger.click()
    await expect(dialog).toBeVisible()
    await expect(newPasswordInput).toHaveValue('')
    await expect(confirmPasswordInput).toHaveValue('')
    await expect(dialog.getByRole('alert')).toHaveCount(0)

    // Submitting valid matching passwords calls the admin endpoint and updates status
    let capturedBody: { newPassword?: string } | null = null
    await page.route(`**/api/admin/users/${encodeURIComponent(client.id)}/password`, async (route) => {
      capturedBody = route.request().postDataJSON() as { newPassword?: string }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify({ ok: true }),
      })
    })

    await newPasswordInput.fill('ClaveValida123!')
    await confirmPasswordInput.fill('ClaveValida123!')
    await submitButton.click()

    await expect(dialog).not.toBeVisible()
    expect(capturedBody).toEqual({ newPassword: 'ClaveValida123!' })
    await expect(page.getByRole('status').filter({ hasText: `Contraseña actualizada para ${client.email}.` })).toBeVisible()

    // Reopening confirms inputs were cleared on success too
    await trigger.click()
    await expect(newPasswordInput).toHaveValue('')
    await expect(confirmPasswordInput).toHaveValue('')
  })
})
