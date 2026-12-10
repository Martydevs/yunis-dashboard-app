import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, gotoHydrated, signInAs, state, test } from './fixtures'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

test.describe.configure({ mode: 'serial' })

test('admin uploads a design; publication controls public access at the same image URL', async ({ page, context, request }) => {
  const { admin } = state().users
  await signInAs(context, admin)
  await gotoHydrated(page, '/panel/disenos')
  await expect(page.getByRole('heading', { name: 'Diseños', level: 1 })).toBeVisible()

  // Unsupported upload is rejected with a message and nothing is saved.
  await page.getByLabel('Título').fill('E2E Rechazado')
  await page.getByLabel('Descripción de la imagen (texto alternativo)').fill('archivo inválido')
  await page.locator('input[type=file]').setInputFiles({ name: 'nota.png', mimeType: 'image/png', buffer: Buffer.from('<svg></svg>') })
  await page.getByRole('button', { name: 'Guardar como borrador' }).click()
  await expect(page.getByRole('alert').first()).toContainText(/Formato no admitido/)
  await expect(page.getByRole('heading', { name: 'E2E Rechazado' })).toHaveCount(0)

  const title = `E2E Rosa ${Date.now()}`
  await page.getByLabel('Título').fill(title)
  await page.getByLabel('Descripción', { exact: true }).fill('Diseño de prueba')
  await page.getByLabel('Descripción de la imagen (texto alternativo)').fill('Uñas rosa pastel con brillos')
  await page.locator('input[type=file]').setInputFiles({ name: 'rosa.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: 'Guardar como borrador' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'borrador' })).toBeVisible()

  const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) })
  await expect(card.getByText('Borrador')).toBeVisible()
  const designs = await (await page.request.get('/api/admin/designs')).json() as { items: { id: string, title: string }[] }
  const id = designs.items.find(d => d.title === title)!.id
  const publicUrl = `/api/catalog/images/${id}`

  // Draft: not in the public catalog and its image is denied.
  const anon = await request.get(publicUrl, { headers: { cookie: '' } })
  expect(anon.status()).toBe(404)
  let catalog = await (await request.get('/api/catalog')).json() as { items: { id: string }[] }
  expect(catalog.items.map(i => i.id)).not.toContain(id)

  await card.getByRole('button', { name: /Publicar/ }).click()
  await expect(card.getByText('Publicado')).toBeVisible()

  const img = await request.get(publicUrl)
  expect(img.status()).toBe(200)
  expect(img.headers()['cache-control']).toContain('no-store')
  expect(img.headers()['content-type']).toBe('image/png')
  expect(Buffer.from(await img.body()).equals(PNG)).toBe(true)

  // Anonymous visitor sees it in the server-rendered catalog.
  await signInAs(context, null)
  await gotoHydrated(page, '/catalogo')
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Uñas rosa pastel con brillos' })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`Reservar con este diseño.*${title}`) })).toHaveAttribute('href', new RegExp(`diseno=${id}`))

  // Unpublish → the same URL immediately returns no image bytes.
  await signInAs(context, admin)
  await gotoHydrated(page, '/panel/disenos')
  await page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) }).getByRole('button', { name: /Despublicar/ }).click()
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) }).getByText('Borrador')).toBeVisible()
  const after = await request.get(publicUrl)
  expect(after.status()).toBe(404)
  expect((await after.body()).includes(PNG)).toBe(false)
  catalog = await (await request.get('/api/catalog')).json()
  expect(catalog.items.map(i => i.id)).not.toContain(id)
})

test('client requests an appointment; it stays pending until an admin confirms it', async ({ page, context }) => {
  const { client, admin } = state().users

  await signInAs(context, null)
  await gotoHydrated(page, '/reservar')
  await page.getByRole('tab').filter({ hasNotText: 'sin horarios' }).nth(1).click()
  await page.locator('label.btn').first().click()
  await expect(page.getByRole('link', { name: 'Entrar para solicitar' })).toBeVisible() // prompted to sign in

  await signInAs(context, client)
  await gotoHydrated(page, '/reservar')
  await page.getByRole('tab').filter({ hasNotText: 'sin horarios' }).nth(1).click()
  const slot = page.locator('label.btn').first()
  const slotText = (await slot.textContent())!.trim()
  await slot.click()
  await page.getByLabel('Notas para el salón (opcional)').fill('E2E: francesa corta')
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(page.getByText('¡Solicitud enviada!')).toBeVisible()

  await gotoHydrated(page, '/mis-citas')
  await expect(page.getByText('Pendiente de confirmación').first()).toBeVisible()

  await signInAs(context, admin)
  await gotoHydrated(page, '/panel/citas')
  const pending = page.getByRole('region', { name: /Solicitudes pendientes/ })
  const row = pending.getByRole('listitem').filter({ hasText: client.name }).filter({ hasText: slotText.replace(/\s/g, ' ').slice(0, 4) })
  await row.first().getByRole('button', { name: /Confirmar/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Cita confirmada.' })).toBeVisible()

  await signInAs(context, client)
  await gotoHydrated(page, '/mis-citas')
  await expect(page.getByText('Confirmada').first()).toBeVisible()
})

test('staff calendar loads client-side only, with a server-rendered fallback', async ({ page, context, request }) => {
  const { admin } = state().users
  await signInAs(context, admin)
  const ssr = await page.request.get('/panel/citas')
  const html = await ssr.text()
  expect(html).toContain('Cargando calendario')
  expect(html).not.toMatch(/<[^>]+class="[^"]*\bwx-calendar\b/) // no calendar markup rendered on the server

  // The calendar chunk is not requested on pages that do not use it.
  const chunk = readdirSync('.output-e2e/public/_nuxt').filter(f => f.endsWith('.js')).find(f => readFileSync(join('.output-e2e/public/_nuxt', f), 'utf8').includes('wx-event-calendar') || readFileSync(join('.output-e2e/public/_nuxt', f), 'utf8').includes('eventCalendar'))
  expect(chunk, 'calendar chunk exists').toBeTruthy()
  const seen: string[] = []
  page.on('request', r => seen.push(r.url()))
  await gotoHydrated(page, '/panel/ventas')
  await page.waitForLoadState('networkidle')
  expect(seen.some(u => u.includes(chunk!))).toBe(false)

  await gotoHydrated(page, '/panel/citas')
  await expect(page.locator('.wx-calendar').first()).toBeVisible({ timeout: 20_000 })
  expect(seen.some(u => u.includes(chunk!))).toBe(true)
  await expect(page.getByRole('region', { name: 'Calendario de citas' })).toBeVisible()
  void request
})

test('accountant records, corrects and voids a sale with audit history', async ({ page, context }) => {
  const { accountant } = state().users
  await signInAs(context, accountant)
  await gotoHydrated(page, '/panel')
  const nav = page.getByRole('navigation', { name: 'Panel' })
  await expect(nav.getByRole('link', { name: 'Ventas' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Citas' })).toHaveCount(0) // role-aware navigation
  await expect(nav.getByRole('link', { name: 'Diseños' })).toHaveCount(0)

  await gotoHydrated(page, '/panel/ventas')
  const form = page.getByRole('region', { name: 'Registrar venta' })
  await form.getByLabel('Monto').fill('19.999')
  await form.getByLabel('Descripción').fill('E2E Gelish')
  await form.getByRole('button', { name: 'Registrar venta' }).click()
  await expect(form.getByRole('alert')).toContainText('decimales')

  await form.getByLabel('Monto').fill('1,250.50')
  await form.getByRole('button', { name: 'Registrar venta' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Venta registrada' })).toContainText('1,250.50')

  const item = page.getByRole('listitem').filter({ hasText: 'E2E Gelish' }).first()
  await item.getByRole('button', { name: 'Corregir' }).click()
  const dialog = page.getByRole('dialog', { name: 'Corregir venta' })
  await dialog.getByLabel('Monto').fill('1300')
  await dialog.getByRole('button', { name: 'Guardar corrección' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'corregida' })).toBeVisible()

  await page.getByRole('listitem').filter({ hasText: 'E2E Gelish' }).first().getByRole('button', { name: 'Anular' }).click()
  const voidDialog = page.getByRole('dialog', { name: 'Anular venta' })
  await voidDialog.getByLabel('Motivo').fill('Prueba e2e')
  await voidDialog.getByRole('button', { name: 'Anular venta' }).click()
  const voided = page.getByRole('listitem').filter({ hasText: 'E2E Gelish' }).first()
  await expect(voided.getByText('Anulada')).toBeVisible()

  await voided.getByRole('button', { name: 'Historial' }).click()
  const history = page.getByRole('dialog', { name: 'Historial de la venta' })
  await expect(history.getByText('Registro')).toBeVisible()
  await expect(history.getByText('Corrección')).toBeVisible()
  await expect(history.getByText('Anulación')).toBeVisible()
  await expect(history.getByText(accountant.email).first()).toBeVisible()
})

test('client accounts cannot open staff pages', async ({ page, context }) => {
  await signInAs(context, state().users.client)
  const res = await page.goto('/panel/ventas')
  expect(res?.status()).toBe(403)
  await expect(page.getByRole('heading', { name: 'No tienes permiso para ver esta página' })).toBeVisible()
})
