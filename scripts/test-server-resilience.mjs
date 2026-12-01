import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

let calls = 0
let failed = false
let release
let entered
let gate
const cms = http.createServer(async (req, res) => {
  assert.equal(req.headers.cookie, undefined, 'SSR must not forward session cookies')
  calls++
  entered?.()
  await gate
  res.writeHead(failed ? 503 : 200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ schemaVersion: 1, preview: false, clinic: {}, services: [], pages: [] }))
})
cms.listen(0, '127.0.0.1')
await once(cms, 'listening')
const child = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, PORT: '4176', HOST: '127.0.0.1', SITE_URL: 'https://clinic.example/', SEO_INDEXABLE: 'true', CMS_INTERNAL_URL: `http://127.0.0.1:${cms.address().port}` },
  stdio: ['ignore', 'pipe', 'pipe'],
})
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server startup timed out')), 15000)
    child.stdout.on('data', data => {
      if (String(data).includes('SEO server ready:')) { clearTimeout(timeout); resolve() }
    })
    child.once('error', error => { clearTimeout(timeout); reject(error) })
    child.once('exit', code => { clearTimeout(timeout); reject(new Error(`Server exited: ${code}`)) })
  })
  const request = path => fetch(`http://127.0.0.1:4176${path}`, { signal: AbortSignal.timeout(20000), redirect: 'manual' })
  assert.equal((await request('/healthz')).status, 200)
  assert.equal(calls, 0)

  gate = new Promise(resolve => { release = resolve })
  const firstEntered = new Promise(resolve => { entered = resolve })
  const first = request('/readyz')
  await firstEntered
  // The first CMS read remains pending while subsequent requests arrive.
  const simultaneous = Array.from({ length: 8 }, () => request('/readyz'))
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.equal(calls, 1, 'Concurrent public reads must share the pending fetch')
  release()
  for (const result of await Promise.all([first, ...simultaneous])) assert.equal(result.status, 200)
  assert.equal((await request('/readyz')).status, 200)
  assert.equal(calls, 2, 'Completed snapshots must not become a stale TTL cache')

  failed = true
  const ready = await request('/readyz')
  assert.equal(ready.status, 503)
  assert.equal(ready.headers.get('retry-after'), '60')
  assert.equal((await request('/healthz')).status, 200)
  const unavailable = await request('/')
  assert.equal(unavailable.status, 503)
  assert.ok(unavailable.headers.get('x-robots-tag').includes('noindex'))
  const redirects = JSON.parse(await fs.readFile('src/legacy-redirects.json', 'utf8'))
  for (const [old, target] of Object.entries(redirects)) {
    const response = await request(old)
    assert.equal(response.status, 301, old)
    assert.equal(response.headers.get('location'), target, old)
  }
  failed = false
  assert.equal((await request('/readyz')).status, 200, 'Recovery must retry CMS after a rejected fetch')
  console.log(`Readiness, concurrent reads, recovery, 503 and ${Object.keys(redirects).length} HTTP redirects passed.`)
} finally {
  release?.()
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    await exited
  }
  await new Promise(resolve => cms.close(resolve))
}
