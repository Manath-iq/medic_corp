import fs from 'node:fs'
import { getPayload } from 'payload'
import config from '../cms/payload.config'

const marker = JSON.parse(fs.readFileSync('test-results/cms/test-created-news.json', 'utf8'))
if (!/^Проверка редактора \d+$/.test(marker.title)) throw new Error('Неверный идентификатор тестовой записи')
const payload = await getPayload({ config })
try {
  const docs = await payload.find({ collection: 'news', where: { title: { equals: marker.title } } })
  // Test cleanup only, in this CLI process: the HTTP server retains its own hooks.
  payload.collections.news.config.hooks.beforeDelete = []
  for (const doc of docs.docs) await payload.delete({ collection: 'news', id: doc.id })
  console.log(`Удалено тестовых записей: ${docs.totalDocs}`)
} finally { await payload.destroy() }
