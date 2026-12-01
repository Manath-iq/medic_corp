import assert from 'node:assert/strict'
import { siteDirectory, searchDirectory, directoryTitleFor } from '../src/site-directory'
import { resolveSeo, sitemap } from '../src/seo'
import { preparationGuides } from './compliance-content'
import type { Content } from '../src/content'

const content: Content = await (await fetch(process.env.SEO_TEST_CMS || 'https://clinic.manath.site/api/site')).json()
const entries = siteDirectory(content, '/')
const config = { siteUrl: 'https://clinic.example/', indexable: true }
const seo = (url: string) => resolveSeo(content, new URL(url, config.siteUrl), config)
assert.equal(searchDirectory(entries, '   ').length, 0)
assert.ok(searchDirectory(entries, 'СоЛоВьЁв').some(entry => entry.href === '/specialists/?doctor=solovev'))
assert.ok(searchDirectory(entries, 'лицензия').length)
assert.ok(searchDirectory(entries, content.clinic.inn).some(entry => entry.href === '/about/'))
assert.ok(searchDirectory(entries, 'права обязанности').length)
assert.equal(searchDirectory(entries, '<script>not-found</script>').length, 0)
assert.equal(entries.filter(entry => entry.group === 'Услуги').length, content.services.length)
assert.equal(entries.filter(entry => entry.group === 'Документы').length, content.documents.length)
assert.equal(directoryTitleFor('constructor'), undefined)
assert.equal(seo('/pages/?page=constructor').missing, true)
for (const page of ['search', 'site-map', 'schedule']) assert.equal(seo(`/pages/?page=${page}`).missing, false)
assert.equal(seo('/pages/?page=search&q=ЭКО').noindex, true)
assert.ok(sitemap(content, config).includes('pages/?page=site-map'))
assert.ok(!sitemap(content, config).includes('pages/?page=search'))
assert.ok(preparationGuides.find(guide => guide.anchor === 'testicular-biopsy')!.pattern.test('Биопсия яичка, придатка яичка (TESA, PESA)'))
assert.ok(!preparationGuides.find(guide => guide.anchor === 'testicular-biopsy')!.pattern.test('Оплодотворение ооцитов тестикулярными сперматозоидами (после биопсии яичка)'))
console.log('Compliance checks passed: search, directory, SEO, source-to-service mapping.')
