// Applies the client's December corrections without reseeding or deleting records.
// Default: preview. Use --apply after making a CMS backup.
import path from 'node:path'
import { createLocalReq, getPayload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import config from '../cms/payload.config'
import catalog from '../src/specialists.json'
import { chiefDoctorText, donorPage, insuranceText, patientAdditions, type ClinicSection } from '../src/clinic-updates'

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
const find = async (collection: string, key: string) => (await payload.find({ collection, where: { key: { equals: key } }, depth: 0, draft: true, limit: 1, req })).docs[0]
const richText = (paragraphs: string[]) => ({ root: { type: 'root', version: 1, format: '', indent: 0, direction: null, children: paragraphs.map(text => ({ type: 'paragraph', version: 1, format: '', indent: 0, direction: null, children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }] })) } })
const sectionData = (section: ClinicSection) => ({ anchor: section.anchor, title: section.title, body: richText(section.paragraphs), links: section.links || [], documents: [] })
const rename = (text: string) => text.replace(/Первый при[её]м/g, 'Первичный приём').replace(/первый при[её]м/g, 'первичный приём').replace(/Главный врач — (?:Роза Рустямовна Биккинеева|Ильченко)\./g, chiefDoctorText)
function revise(value: any): any {
  if (typeof value === 'string') return rename(value)
  if (Array.isArray(value)) return value.map(revise)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, revise(item)]))
  return value
}
async function update(collection: string, doc: any, data: any) {
  if (Object.entries(data).every(([key, value]) => JSON.stringify(doc[key]) === JSON.stringify(value))) return
  changes.push(`${collection}: ${doc.key || doc.id}`)
  if (apply) await payload.update({ collection, id: doc.id, data, req })
}

try {
  let questionnaire = await find('documents', 'donor-questionnaire')
  if (!questionnaire) {
    changes.push('documents: donor-questionnaire (new)')
    if (apply) questionnaire = await payload.create({ collection: 'documents', data: { key: 'donor-questionnaire', title: 'Анкета донора ооцитов (PDF)', category: 'Пациентам', version: 'Материалы клиники · декабрь 2026', _status: 'published' }, filePath: path.resolve('public/documents/donor-questionnaire.pdf'), req })
  }
  const donorSections = donorPage.sections.map(sectionData).map(section => section.anchor === 'contact' && questionnaire ? { ...section, documents: [questionnaire.id], links: section.links.filter(link => !link.href.includes('donor-questionnaire.pdf')) } : section)
  const pages = (await payload.find({ collection: 'pages', pagination: false, depth: 0, draft: true, req })).docs
  for (const page of pages) {
    if (page._status !== 'published') { skipped.push(`Draft page: ${page.key}`); continue }
    if (page.key === 'vacancies') { await update('pages', page, { _status: 'draft' }); continue }
    const sections = revise(page.sections || []).map((section: any) => ({ ...section, links: (section.links || []).filter((link: any) => !link.href?.includes('page=vacancies')) }))
    if (page.key === 'donors' && questionnaire) {
      const contact = sections.find((section: any) => section.anchor === 'contact')
      if (contact) {
        contact.links = contact.links.filter((link: any) => !link.href?.includes('donor-questionnaire.pdf'))
        if (!contact.documents.includes(questionnaire.id)) contact.documents.push(questionnaire.id)
      }
    }
    if (page.key === 'about' && !JSON.stringify(sections).includes(chiefDoctorText)) sections.push(sectionData({ anchor: 'chief-doctor', title: 'Главный врач', paragraphs: [chiefDoctorText] }))
    if (page.key === 'patients') {
      for (const section of patientAdditions) if (!sections.some((item: any) => item.anchor === section.anchor)) sections.push(sectionData(section))
    }
    if (page.key === 'oms') {
      const insurance = sections.find((section: any) => section.anchor === 'insurance')
      if (insurance && !JSON.stringify(insurance.body).includes(insuranceText)) {
        const paragraphs = insurance.body?.root?.children || []
        insurance.body = richText([insuranceText])
        insurance.body.root.children.push(...paragraphs.filter((paragraph: any) => !JSON.stringify(paragraph).includes('Участие вашей страховой организации')))
      }
    }
    await update('pages', page, { title: rename(page.title), sections })
  }
  if (!await find('pages', donorPage.key)) {
    changes.push('pages: donors (new)')
    if (apply) await payload.create({ collection: 'pages', data: { key: donorPage.key, title: donorPage.title, lead: donorPage.lead, sections: donorSections, _status: 'published' }, req })
  }
  for (const collection of ['faq', 'news', 'promotions']) {
    for (const doc of (await payload.find({ collection, pagination: false, depth: 0, draft: true, req })).docs) {
      if (doc._status !== 'published') continue
      const fields = collection === 'faq' ? ['title', 'answer', 'linkLabel'] : ['title', 'excerpt', 'body']
      await update(collection, doc, Object.fromEntries(fields.filter(key => doc[key] != null).map(key => [key, revise(doc[key])])))
    }
  }
  const existingDoctors = (await payload.find({ collection: 'specialists', pagination: false, depth: 0, draft: true, req })).docs
  for (const [order, doctor] of catalog.doctors.entries()) {
    const existing = existingDoctors.find(item => item.key === doctor.id || (item.name === doctor.name && item.given === doctor.given))
    if (existing && existing._status !== 'published') { skipped.push(`Draft specialist: ${doctor.id}`); continue }
    const row = (text: string) => ({ text })
    let photo = existing?.photo
    if (doctor.image && apply) {
      const oldPhoto = photo ? await payload.findByID({ collection: 'media', id: photo, depth: 0, req }) : null
      const studioPortrait = doctor.image.endsWith('-studio.webp')
      const sourceName = doctor.image.replace(/-(uniform|studio)\.webp$/, '.webp')
      const previousName = doctor.image.replace(/-studio\.webp$/, '-uniform.webp')
      if (!oldPhoto || [sourceName, previousName, doctor.image, `${doctor.id}.jpg`].includes(oldPhoto.filename)) {
        const alt = `${doctor.name} ${doctor.given} · ${studioPortrait ? 'студийный фон' : 'единый фон'}`
        const credit = studioPortrait ? 'Фотография клиники. Фон обработан с помощью ИИ.' : 'Фотография клиники; фон обработан локально, внешность сохранена'
        const where = studioPortrait ? { or: [{ filename: { equals: doctor.image } }, { alt: { equals: alt } }] } : { alt: { equals: alt } }
        const found = (await payload.find({ collection: 'media', where, limit: 1, req })).docs[0]
        const media = found || await payload.create({ collection: 'media', data: { alt, credit, generated: false }, filePath: path.resolve('public/assets/clinic', doctor.image), req })
        photo = media.id
      } else skipped.push(`Editor photo preserved: ${doctor.id}`)
    }
    let direction = await find('directions', doctor.direction)
    if (!direction && apply) direction = await payload.create({ collection: 'directions', data: { key: doctor.direction, title: catalog.directions.find(item => item.id === doctor.direction)?.label || doctor.direction, showOnHome: false, _status: 'published' }, req })
    const clinical = !['nursing', 'oms'].includes(doctor.direction)
    if (existing) {
      const topics = [...(existing.topics || [])]
      for (const text of doctor.topics) if (!topics.some((item: any) => item.text === text)) topics.push(row(text))
      await update('specialists', existing, { topics, ...(photo ? { photo } : {}), ...(!existing.directions?.length && direction ? { directions: [direction.id] } : {}), ...(!clinical ? { available: false, showOnHome: false } : {}) })
      continue
    }
    changes.push(`specialists: ${doctor.id} (new)`)
    if (!apply) continue
    await payload.create({ collection: 'specialists', data: { key: doctor.id, name: doctor.name, given: doctor.given, role: doctor.role, detail: doctor.detail, photo, topics: doctor.topics.map(row), education: doctor.education.map(row), accreditation: doctor.accreditation.map(row), directions: [direction.id], available: clinical, showOnHome: clinical, showDetail: doctor.showDetail, order, _status: 'published' }, req })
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
