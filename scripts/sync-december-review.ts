// December 14 WhatsApp corrections. Preview by default; back up before --apply.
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
const changes: string[] = []
const skipped: string[] = []
const richText = (text: string) => ({ root: { type: 'root', version: 1, format: '', indent: 0, direction: null, children: [{ type: 'paragraph', version: 1, format: '', indent: 0, direction: null, children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }] }] } })
async function update(collection: string, doc: any, data: any) {
  if (Object.entries(data).every(([key, value]) => JSON.stringify(doc[key]) === JSON.stringify(value))) return
  changes.push(`${collection}: ${doc.key}`)
  if (apply) await payload.update({ collection, id: doc.id, data, req })
}
try {
  const pages = (await payload.find({ collection: 'pages', pagination: false, depth: 0, draft: true, req })).docs
  for (const page of pages) {
    if (!['about', 'patients'].includes(page.key)) continue
    if (page._status !== 'published') { skipped.push(`Draft page: ${page.key}`); continue }
    const sections = (page.sections || []).filter((s: any) => !(page.key === 'about' && s.anchor === 'organization')).map((s: any) => {
      if (page.key === 'about' && s.anchor === 'reception') return { ...s, body: richText('Приём граждан ведёт главный врач Ильченко Мария Владимировна: вторник и пятница с 12:00 до 14:00. Записаться заранее можно через регистратуру.') }
      if (page.key === 'about' && s.anchor === 'team') return { ...s, title: 'Специалисты' }
      if (page.key === 'patients' && s.anchor === 'appeals') return { ...s, title: 'Проверяющие органы' }
      return s
    })
    await update('pages', page, { sections, ...(page.key === 'about' ? { title: 'О клинике', ...(page.seoTitle === 'О клинике и лицензия' ? { seoTitle: 'О клинике' } : {}) } : {}) })
  }
  const directions = (await payload.find({ collection: 'directions', pagination: false, depth: 0, req })).docs
  const gynecology = directions.find(d => d.key === 'gynecology')
  const doctors = (await payload.find({ collection: 'specialists', pagination: false, depth: 0, draft: true, req })).docs
  for (const doctor of doctors) {
    if (!['kapitskaya', 'khazieva-alfiya-garipovna'].includes(doctor.key)) continue
    if (doctor._status !== 'published') { skipped.push(`Draft specialist: ${doctor.key}`); continue }
    if (doctor.key === 'kapitskaya') {
      if (!gynecology) throw new Error('Gynecology direction missing')
      await update('specialists', doctor, { directions: [...new Set([...(doctor.directions || []), gynecology.id])] })
    } else if (!doctor.photo) {
      changes.push('specialists: khazieva-alfiya-garipovna photo')
      if (apply) {
        const filename = 'khazieva-review.webp'
        const existing = (await payload.find({ collection: 'media', where: { filename: { equals: filename } }, limit: 1, req })).docs[0]
        const photo = existing || await payload.create({ collection: 'media', data: { alt: 'Хазиева Альфия Гариповна', credit: 'СберЗдоровье: kazan.docdoc.ru/doctor/Hazieva_Alfiya. Источник указан заказчиком; цвет фона обработан локально, внешность сохранена.', generated: false }, filePath: path.resolve('public/assets/clinic', filename), req })
        await payload.update({ collection: 'specialists', id: doctor.id, data: { photo: photo.id }, req })
      }
    }
  }
  if (apply) await payload.db.commitTransaction(transactionID)
  else await payload.db.rollbackTransaction(transactionID)
  console.log(JSON.stringify({ applied: apply, changes, skipped }, null, 2))
} catch (error) {
  await payload.db.rollbackTransaction(transactionID)
  throw error
} finally {
  await payload.destroy()
}
