import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright-core'

const origin = process.env.COMPLIANCE_TEST_URL || 'https://clinic.manath.site/'
const output = 'test-results/compliance'
await fs.mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true })
const errors = []
const report = []
const routes = ['pages/?page=search', 'pages/?page=site-map', 'pages/?page=schedule', 'pages/?page=quality', 'pages/?page=vacancies', 'pages/?page=preparation', 'about/', 'patients/']
try {
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    for (const route of routes) {
      const response = await page.goto(new URL(route, origin).href)
      assert.equal(response.status(), 200, route)
      await page.waitForFunction(() => document.documentElement.dataset.clientReady === 'true')
      assert.equal(await page.locator('h1').count(), 1)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${route} at ${width}`)
      report.push({ route, width, status: response.status() })
    }
    await page.goto(new URL('pages/?page=search', origin).href)
    await page.getByLabel('Что вы ищете?').fill('Соловьёв')
    await page.getByRole('button', { name: 'Найти', exact: true }).click()
    await page.getByRole('heading', { name: /Найдено/ }).waitFor()
    assert.ok(await page.locator('.directory-results').getByRole('link', { name: 'Соловьев Анатолий Аркадьевич', exact: true }).count())
    await page.screenshot({ path: `${output}/search-${width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Версия для слабовидящих', exact: true }).click()
    await page.getByRole('button', { name: 'Очень крупный', exact: true }).click()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    for (const route of routes) {
      await page.goto(new URL(route, origin).href)
      await page.waitForFunction(() => document.documentElement.dataset.clientReady === 'true')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Reading: ${route} at ${width}`)
    }
    await context.close()
  }
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(new URL('pages/?page=search', origin).href)
  await page.getByLabel('Что вы ищете?').fill('права обязанности')
  await page.getByRole('button', { name: 'Найти', exact: true }).click()
  assert.ok(await page.locator('.directory-results li').count(), 'Search works without JavaScript')
  await page.goto(new URL('pages/?page=search&q=исследование', origin).href)
  assert.equal(await page.locator('.directory-results li').count(), 40)
  await page.getByRole('link', { name: 'Далее →', exact: true }).click()
  assert.ok(page.url().includes('p=2'))
  assert.equal(await page.locator('.directory-results li').count(), 40)
  await page.goto(new URL('pages/?page=search&q=несуществующийзапрос', origin).href)
  assert.ok(await page.getByText('Найдено: 0', { exact: true }).count())
  assert.equal((await page.goto(new URL('pages/?page=constructor', origin).href)).status(), 404)
  await context.close()
  const a11y = await browser.newPage()
  for (const route of routes) {
    await a11y.goto(new URL(route, origin).href)
    await a11y.waitForFunction(() => document.documentElement.dataset.clientReady === 'true')
    await a11y.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const violations = await a11y.evaluate(async () => (await window.axe.run(document.querySelector('main'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })))
    assert.deepEqual(violations, [], `axe: ${route}`)
  }
  assert.deepEqual(errors, [])
  await fs.writeFile(`${output}/report.json`, JSON.stringify({ report, errors, noJavaScriptSearch: true, pagination: true, axeMain: 'passed' }, null, 2))
  console.log('Passed: 24 normal layouts + 24 large-text layouts, search, pagination, no-JS fallback, 404, axe on 8 pages; no browser errors.')
} finally {
  await browser.close()
}
