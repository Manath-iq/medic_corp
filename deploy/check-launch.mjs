import assert from 'node:assert/strict'

const origin = process.env.CHECK_ORIGIN
const expected = process.env.EXPECTED_INDEXABLE
if (!origin || !['true', 'false'].includes(expected)) throw new Error('Set CHECK_ORIGIN=https://your-domain and EXPECTED_INDEXABLE=true|false')
const base = new URL(origin)
if (base.protocol !== 'https:' || base.pathname !== '/' || base.search || base.hash || base.username || base.password) throw new Error('CHECK_ORIGIN must be a root HTTPS origin without credentials')
const indexable = expected === 'true'
async function get(path, options = {}) {
  return fetch(new URL(path, base), { signal: AbortSignal.timeout(20000), redirect: 'manual', ...options })
}
for (const route of ['/', '/services/', '/specialists/', '/about/', '/patients/', '/oms/', '/contacts/', '/pages/?page=search']) {
  const response = await get(route)
  assert.equal(response.status, 200, route)
  const html = await response.text()
  assert.ok(html.includes('data-ssr="true"') && html.includes('id="site-content"'), `Missing SSR: ${route}`)
  assert.ok(html.includes(`href="${base.origin}/`), `Wrong public origin: ${route}`)
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)
  if (canonical) assert.equal(new URL(canonical[1]).origin, base.origin, route)
  if (route === '/') {
    assert.equal(response.headers.get('x-robots-tag')?.includes('noindex') || false, !indexable)
    assert.equal(/<meta name="robots" content="noindex/.test(html), !indexable)
  }
}
const robots = await (await get('/robots.txt')).text()
assert.equal(robots.includes('Disallow: /\n'), !indexable)
const sitemap = await (await get('/sitemap.xml')).text()
assert.equal(sitemap.includes('<loc>'), indexable)
for (const match of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) assert.equal(new URL(match[1]).origin, base.origin)
const api = await get('/api/site')
assert.equal(api.status, 200)
const content = await api.json()
const media = [content.homepage.image, ...content.doctors.map(d => d.image), ...content.directions.map(d => d.image), ...content.documents.map(d => d.url)]
for (const url of media.filter(Boolean)) assert.equal(new URL(url).origin, base.origin, `Media still points to another origin: ${url}`)
for (const document of content.documents) {
  const head = await get(document.url, { method: 'HEAD' })
  assert.equal(head.status, 200, document.id)
}
assert.equal((await get('/api/site?preview=1')).status, 401)
assert.equal((await get('/api/users')).status, 403)
assert.equal((await get('/services/?service=nonexistent-launch-check')).status, 404)
const redirect = await get('/index.php/ceny')
assert.equal(redirect.status, 301)
assert.equal(redirect.headers.get('location'), '/services/')
console.log(`Read-only launch check passed for ${base.origin}: SSR, indexing=${indexable}, media origin, documents, access control, redirect and 404. No content changed.`)
