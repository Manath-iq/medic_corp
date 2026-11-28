import assert from 'node:assert/strict'
import fs from 'node:fs'
import { chromium } from 'playwright-core'
process.loadEnvFile('cms/.env.local')
fs.mkdirSync('test-results/cms', { recursive: true })
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
try {
  const page = await context.newPage()
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('http://localhost:3001/admin/login')
    assert.equal(await page.getByLabel('Логин', { exact: true }).getAttribute('autocomplete'), 'username')
    assert.equal(await page.getByLabel('Пароль', { exact: true }).getAttribute('autocomplete'), 'current-password')
    assert.equal(await page.locator('input').count(), 2)
    assert.equal(await page.getByText(/Забыли пароль|Восстановить пароль/).count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.screenshot({ path: `test-results/cms/login-${width}.png` })
  }
  for (const route of ['forgot', 'reset/fake-token']) {
    assert.equal((await context.request.get(`http://localhost:3001/admin/${route}`)).status(), 404)
  }
  for (const route of ['forgot-password', 'reset-password']) {
    const response = await context.request.post(`http://localhost:3001/api/users/${route}`, { data: { username: 'admin', email: 'admin@clinic.local', token: 'fake-token', password: 'should-not-be-used' } })
    assert.equal(response.status(), 403)
    assert.match(await response.text(), /Восстановление пароля отключено/)
  }
  const emailLogin = await context.request.post('http://localhost:3001/api/users/login', { data: { email: 'admin@clinic.local', password: process.env.SEED_ADMIN_PASSWORD } })
  assert.equal(emailLogin.ok(), false, 'Вход только по логину')
  await page.getByLabel('Логин', { exact: true }).fill('admin')
  await page.getByLabel('Пароль', { exact: true }).fill('incorrect-password')
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'Не удалось войти' }).waitFor()
  assert.equal(await page.getByLabel('Логин', { exact: true }).inputValue(), 'admin')
  await page.getByLabel('Пароль', { exact: true }).fill(process.env.SEED_ADMIN_PASSWORD)
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
  await page.waitForURL('http://localhost:3001/admin')
  await page.getByRole('heading', { name: 'Всё актуально. Всё под контролем.' }).waitFor()
  await page.goto('http://localhost:3001/admin/collections/users/create')
  await page.getByText('Создание нового Сотрудник').waitFor()
  assert.equal(await page.locator('input[type=email]').count(), 0)
  console.log('Вход admin с прежним паролем, форма 390/1440px, неверный пароль, отсутствие email и закрытые страницы/API восстановления — проверено.')
} finally { await browser.close() }
