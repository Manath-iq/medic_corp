// Preview by default. Back up storage before --apply.
import path from 'node:path'
import { createLocalReq, getPayload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import config from '../cms/payload.config'

const apply = process.argv.includes('--apply')
const configuration = await config
configuration.db = sqliteAdapter({ client: { url: process.env.DATABASE_URL || `file:${path.resolve('cms/data/clinic.db')}` }, transactionOptions: { behavior: 'immediate' }, push: false })
const payload = await getPayload({ config: configuration })
const req = await createLocalReq({}, payload)
const transactionID = await payload.db.beginTransaction()
if (!transactionID) { await payload.destroy(); throw new Error('Transaction required') }
req.transactionID = transactionID
const credit = 'Портрет доработан через ChatGPT 17.12.2026 по запросу заказчика: кадрирование и медицинская одежда.'
try {
  for (const [key, filename] of [['khazieva-alfiya-garipovna', 'khazieva-review.webp'], ['ibragimova-saida-mirsaetovna', 'ibragimova-studio.webp']]) {
    const doctor = (await payload.find({ collection: 'specialists', where: { key: { equals: key } }, depth: 1, draft: true, req })).docs[0]
    if (!doctor || doctor._status !== 'published') throw new Error(`Missing or draft specialist: ${key}`)
    if (typeof doctor.photo === 'object' && doctor.photo?.credit === credit) continue
    console.log(`${apply ? 'Updating' : 'Would update'} portrait: ${key}`)
    if (apply) {
      const photo = await payload.create({ collection: 'media', data: { alt: key, credit, generated: true }, filePath: path.resolve('public/assets/clinic', filename), req })
      await payload.update({ collection: 'specialists', id: doctor.id, data: { photo: photo.id }, req })
    }
  }
  if (apply) await payload.db.commitTransaction(transactionID)
  else await payload.db.rollbackTransaction(transactionID)
} catch (error) {
  await payload.db.rollbackTransaction(transactionID)
  throw error
} finally {
  await payload.destroy()
}
