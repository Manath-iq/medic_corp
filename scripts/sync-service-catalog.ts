// Apply the reviewed catalog through Payload so the CMS-backed site sees it too.
// All catalog writes share one transaction; retrying updates the same stable keys.
import { createLocalReq, getPayload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import path from 'node:path'
import config from '../cms/payload.config'
import catalog from '../src/services.json'

// Transactions are opt-in in Payload's SQLite adapter. Enable them for this
// import process without changing the running CMS configuration.
const importConfig = await config
importConfig.db = sqliteAdapter({
  client: { url: process.env.DATABASE_URL || `file:${path.resolve('cms/data/clinic.db')}` },
  transactionOptions: { behavior: 'immediate' },
  push: false,
})
const payload = await getPayload({ config: importConfig })
const req = await createLocalReq({}, payload)
const transactionID = await payload.db.beginTransaction()
if (!transactionID) {
  await payload.destroy()
  throw new Error('Catalog import requires a database transaction')
}
req.transactionID = transactionID

async function upsert(collection: string, key: string, data: Record<string, unknown>) {
  const result = await payload.find({ collection, where: { key: { equals: key } }, depth: 0, limit: 1, req })
  const existing = result.docs[0]
  if (existing) {
    return payload.update({ collection, id: existing.id, data: { ...data, _status: 'published' }, req })
  }
  return payload.create({ collection, data: { key, ...data, _status: 'published' }, req })
}

try {
  const directionIds = new Map<string, string | number>()
  for (const [order, category] of catalog.categories.entries()) {
    const result = await payload.find({ collection: 'directions', where: { key: { equals: category.id } }, depth: 0, limit: 1, req })
    const direction = result.docs[0] || await upsert('directions', category.id, {
      title: category.title, description: category.description, showOnHome: false, order,
    })
    directionIds.set(category.id, direction.id)
  }
  for (const [order, service] of catalog.services.entries()) {
    // Informational cards (such as ОМС) have no price-list code.
    if (!service.sourceCode) continue
    const price = await upsert('prices', service.id, {
      title: service.title, sourceCode: service.sourceCode,
      amount: service.price.amount, kind: service.price.kind, note: service.price.note, order,
    })
    await upsert('services', service.id, {
      title: service.title, summary: service.summary, description: service.description,
      direction: directionIds.get(service.categoryId),
      includes: service.includes.map(text => ({ text })), preparation: service.preparation,
      prices: [price.id], showOnHome: service.showOnHome ?? false, order,
    })
  }
  await payload.db.commitTransaction(transactionID)
  console.log(`Catalog synchronized: ${catalog.services.filter(service => service.sourceCode).length} services.`)
} catch (error) {
  await payload.db.rollbackTransaction(transactionID)
  throw error
} finally {
  await payload.destroy()
}
