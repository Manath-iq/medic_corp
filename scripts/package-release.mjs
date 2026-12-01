import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

// Package the reviewed working tree, including new source files, without secrets,
// local databases, uploads, correspondence or build output. No Git mutation/push.
const root = process.cwd()
const roots = ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'index.html', '.dockerignore',
  'src', 'public', 'cms', 'server', 'deploy', 'scripts', 'specialists', 'services', 'about', 'patients', 'oms', 'prices', 'offers', 'contacts', 'news', 'pages']
const excluded = new Set(['cms/data', 'cms/uploads', 'cms/.next', 'cms/node_modules'])
const files = []
async function collect(relative) {
  const basename = path.basename(relative)
  if (excluded.has(relative) || basename.startsWith('.env') || basename === '.DS_Store' || basename.endsWith('.tsbuildinfo') || basename === '__pycache__') return
  const stat = await fs.lstat(path.join(root, relative))
  if (stat.isSymbolicLink()) throw new Error(`Release source cannot be a symlink: ${relative}`)
  if (stat.isDirectory()) {
    for (const entry of (await fs.readdir(path.join(root, relative))).sort()) await collect(`${relative}/${entry}`)
  } else if (stat.isFile()) files.push(relative)
}
for (const relative of roots) await collect(relative)
const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'medic-release-'))
const stage = path.join(directory, 'app')
const manifest = []
try {
  for (const relative of files.sort()) {
    const data = await fs.readFile(path.join(root, relative))
    const target = path.join(stage, relative)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, data)
    manifest.push(`${createHash('sha256').update(data).digest('hex')}  ${relative}`)
  }
  await fs.writeFile(path.join(stage, 'SHA256SUMS'), manifest.join('\n') + '\n')
  const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
  const output = path.join(root, 'test-results/releases', `medic-source-${stamp}.tar.gz`)
  await fs.mkdir(path.dirname(output), { recursive: true })
  execFileSync('tar', ['-czf', output, '-C', directory, 'app'], { stdio: 'pipe' })
  const digest = createHash('sha256').update(await fs.readFile(output)).digest('hex')
  await fs.writeFile(output + '.sha256', `${digest}  ${path.basename(output)}\n`)
  console.log(`${files.length} source files packaged: ${output}\nSHA256: ${digest}\nCMS storage/runtime.env must be transferred separately from the current server backup.`)
} finally {
  await fs.rm(directory, { recursive: true, force: true })
}
