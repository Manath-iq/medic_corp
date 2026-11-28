import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright-core'

const origin = process.env.ACCESSIBILITY_TEST_URL || 'https://clinic.manath.site/'
const output = 'test-results/accessibility'
await fs.mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true })
const errors = []
const report = []
const content = await (await fetch('https://clinic.manath.site/api/site')).json()
const routes = ['', 'services/', 'specialists/', 'patients/', 'about/', 'oms/', 'contacts/', 'offers/', 'news/',
  `services/?service=${encodeURIComponent(content.services[0].id)}`,
  `specialists/?doctor=${encodeURIComponent(content.doctors[0].id)}`,
  ...content.pages.map(page => `pages/?page=${encodeURIComponent(page.id)}`)]

async function ready(page, route = '') {
  const response = await page.goto(origin + route)
  assert.equal(response.status(), 200, route)
  await page.waitForFunction(() => document.documentElement.dataset.clientReady === 'true')
}

async function layout(page, label) {
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const outside = [...document.querySelectorAll('#root *')].filter(element => {
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      return rect.width && rect.height && style.visibility !== 'hidden' && !element.closest('.skip-link,.svc-sr') && (rect.right > width + 2 || rect.left < -2)
    }).slice(0, 8).map(element => `${element.tagName}.${element.className}`)
    return { width, scrollWidth: document.documentElement.scrollWidth, outside }
  })
  report.push({ label, ...result })
  assert.deepEqual(result.outside, [], `Overflow ${label}: ${JSON.stringify(result)}`)
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  if (origin.includes('127.0.0.1')) {
    // The isolated SSR candidate uses the existing published CMS, read-only.
    await context.route('**/api/**', async route => {
      const url = new URL(route.request().url())
      await route.fulfill({ response: await route.fetch({ url: `https://clinic.manath.site${url.pathname}${url.search}` }) })
    })
  }
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await ready(page)
  await page.screenshot({ path: `${output}/normal-desktop.png` })
  const toggle = page.getByRole('button', { name: 'Версия для слабовидящих', exact: true })
  await toggle.focus()
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.documentElement.dataset.accessibility === 'true')
  assert.equal(await page.locator('.reading-directions li').count(), content.directions.filter(direction => direction.showOnHome).length)
  assert.equal(await page.locator('.fan-stage').count(), 0)
  await page.getByRole('button', { name: 'Очень крупный', exact: true }).click()
  await page.getByRole('button', { name: 'Увеличенные', exact: true }).click()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    for (const route of routes) {
      await ready(page, route)
      assert.equal(await page.locator('html').getAttribute('data-reading-size'), 'extra')
      await layout(page, `${width} ${route || 'home'}`)
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await ready(page)
  await page.getByRole('button', { name: 'Настройки вида' }).click()
  for (const [label, theme] of [['Чёрный на белом', 'light'], ['Белый на чёрном', 'dark'], ['Тёмный на голубом', 'blue']]) {
    await page.getByRole('button', { name: label, exact: true }).click()
    assert.equal(await page.locator('html').getAttribute('data-reading-theme'), theme)
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const audit = await page.evaluate(async () => {
      const result = await window.axe.run('.accessibility-tools', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })
      return result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))
    })
    assert.deepEqual(audit, [], `Toolbar axe ${theme}`)
    await page.screenshot({ path: `${output}/${theme}-desktop.png` })
  }
  await page.getByRole('button', { name: 'Скрыть', exact: true }).click()
  assert.equal(await page.locator('.hero-image').isVisible(), false)
  await page.getByRole('button', { name: 'Чёрно-белые', exact: true }).click()
  assert.equal(await page.locator('.hero-image').evaluate(el => getComputedStyle(el).filter), 'grayscale(1)')
  await page.getByRole('button', { name: 'Сбросить настройки' }).click()
  assert.equal(await page.locator('html').getAttribute('data-reading-size'), 'normal')
  await page.getByRole('button', { name: 'Крупный', exact: true }).click()
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#reading-settings').isVisible(), false)
  assert.equal(await page.getByRole('button', { name: 'Настройки вида' }).evaluate(el => el === document.activeElement), true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${output}/reading-mobile.png` })
  await page.getByRole('button', { name: 'Обычная версия', exact: true }).click()
  await page.waitForSelector('.fan-stage')
  assert.equal(await page.locator('html').getAttribute('data-accessibility'), 'false')
  await ready(page)
  assert.equal(await page.locator('html').getAttribute('data-accessibility'), 'false')
  await page.screenshot({ path: `${output}/normal-mobile.png` })
  await page.getByRole('button', { name: 'Открыть меню' }).click()
  assert.equal(await page.locator('#mobile-nav').isVisible(), true)
  await page.setViewportSize({ width: 390, height: 568 })
  assert.ok(await page.locator('#mobile-nav').evaluate(el => el.getBoundingClientRect().bottom <= window.innerHeight), 'Mobile menu fits below the accessibility bar')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#mobile-nav').count(), 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await ready(page, 'services/')
  await page.getByRole('button', { name: 'Версия для слабовидящих', exact: true }).click()
  await page.getByRole('searchbox').fill('репродуктолог')
  assert.ok(await page.locator('.svc-row').count() > 0)
  const otherTab = await context.newPage()
  await ready(otherTab)
  await otherTab.getByRole('button', { name: 'Обычная версия', exact: true }).click()
  await page.waitForFunction(() => document.documentElement.dataset.accessibility === 'false')
  await otherTab.close()
  await page.evaluate(() => localStorage.setItem('ksm-accessibility-v1', '{invalid'))
  await ready(page)
  assert.equal(await page.locator('html').getAttribute('data-accessibility'), 'false')
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('Storage blocked', 'SecurityError') }
    Storage.prototype.setItem = () => { throw new DOMException('Storage blocked', 'SecurityError') }
  })
  await ready(page)
  await page.getByRole('button', { name: 'Версия для слабовидящих', exact: true }).click()
  await page.getByRole('button', { name: 'Крупный', exact: true }).click()
  assert.equal(await page.locator('html').getAttribute('data-reading-size'), 'large')
  await page.getByRole('button', { name: 'Свернуть настройки' }).click()
  await page.setViewportSize({ width: 720, height: 900 })
  await page.addStyleTag({ content: 'html { font-size: 200%; }' })
  await layout(page, '200% browser text size at 720px')
  await page.emulateMedia({ forcedColors: 'active' })
  assert.equal(await page.locator('.reading-toggle').isVisible(), true)
  assert.deepEqual(errors, [], 'Browser errors')
  await fs.writeFile(`${output}/report.json`, JSON.stringify({ origin, layouts: report, errors, toolbarThemes: 'axe passed', controls: 'passed' }, null, 2))
  console.log(`Passed ${report.length} enlarged-text layouts, 3 contrast themes, keyboard, persistence, images, reset, menu and search.`)
  await context.close()
} finally {
  await browser.close()
}
