// Run against a backup first. Without --apply all writes are rolled back.
// No schema changes or seed: only additive pages and unchanged source sections.
import { createLocalReq, getPayload } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import path from 'node:path'
import config from '../cms/payload.config'
import { initialPages } from '../cms/initial-pages'
import { compliancePages, preparationGuides } from './compliance-content'
import { richTextPlain } from '../src/site-directory'

const richText = (paragraphs: string[]) => ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children: paragraphs.map(text => ({ type: 'paragraph', format: '', indent: 0, version: 1, direction: null, textFormat: 0, textStyle: '', children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }] })) } })
const importConfig = await config
importConfig.db = sqliteAdapter({
  client: { url: process.env.DATABASE_URL || `file:${path.resolve('cms/data/clinic.db')}` },
  transactionOptions: { behavior: 'immediate' }, push: false,
})
const payload = await getPayload({ config: importConfig })
const req = await createLocalReq({}, payload)
const transactionID = await payload.db.beginTransaction()
if (!transactionID) { await payload.destroy(); throw new Error('A transaction is required') }
req.transactionID = transactionID
const applied: string[] = []
const skipped: string[] = []
const find = async (collection: string, key: string) => (await payload.find({ collection, where: { key: { equals: key } }, depth: 0, limit: 1, draft: true, req })).docs[0]

type SectionChange = { page: string; anchor: string; paragraphs: string[]; links?: { label: string; href: string }[] }
const changes: SectionChange[] = [
  { page: 'about', anchor: 'organization', paragraphs: [
    'Учредители — Елена Борисовна Капицкая и Владимир Викторович Капицкий.',
    'Генеральный директор — Елена Борисовна Капицкая.',
    'Подразделение № 2: руководитель — Борис Владимирович Капицкий. Отделение ВРТ: заведующий — Анатолий Аркадьевич Соловьев. Главная медицинская сестра — Алсу Усмановна Кадырова.',
    'Сведения о главном враче и медицинских работниках представлены в профилях специалистов.',
  ], links: [{ label: 'Руководство и специалисты', href: '/medic_corp/specialists/' }] },
  { page: 'about', anchor: 'team', paragraphs: ['Состав команды, должности, образование и сведения об аккредитации опубликованы в профилях сотрудников. График работы вынесен на отдельную страницу и использует те же данные.'], links: [{ label: 'Профили специалистов', href: '/medic_corp/specialists/' }, { label: 'График работы специалистов', href: '/medic_corp/pages/?page=schedule' }] },
  { page: 'about', anchor: 'reception', paragraphs: ['Руководитель подразделения № 2 Борис Владимирович Капицкий принимает по понедельникам и средам с 10:00 до 12:00.', 'Предварительная запись: +7 (843) 276-95-35, ksm-eko.kazan@mail.ru.'], links: [{ label: 'Записаться по телефону', href: 'tel:+78432769535' }, { label: 'Написать администрации', href: 'mailto:ksm-eko.kazan@mail.ru' }] },
  { page: 'patients', anchor: 'preparation', paragraphs: ['Откройте памятку для назначенного исследования или процедуры. В ней указаны условия подготовки и ссылка на исходный материал клиники. Индивидуальные назначения и перечень анализов согласуйте с врачом.'], links: [{ label: 'Памятки по подготовке к исследованиям и процедурам', href: '/medic_corp/pages/?page=preparation' }] },
  { page: 'patients', anchor: 'hospital', paragraphs: [
    'КСМ оказывает помощь амбулаторно и в дневном стационаре. Запись производится лично или по телефону регистратуры в часы работы клиники. До вмешательства врач определяет обследования и подготовку; срок оказания услуги согласуется заранее с учётом вида вмешательства и состояния пациента (пункты 2.1, 2.4 и 2.6 правил внутреннего распорядка КСМ).',
    'Для платной помощи оформляются договор и предусмотренные согласия. Для помощи по ОМС оформляются направление и документы по программе; порядок обращения указан в разделе «ЭКО по ОМС».',
    'После биопсии яичка памятка КСМ предусматривает несколько часов наблюдения в дневном стационаре. Продолжительность наблюдения после других вмешательств и время выписки определяет врач.',
    'Если нужна помощь при входе или передвижении по клинике, сообщите об этом администратору при записи.',
  ], links: [{ label: 'Подготовка к процедурам', href: '/medic_corp/pages/?page=preparation' }, { label: 'Порядок обращения по ОМС', href: '/medic_corp/oms/' }, { label: 'Правила внутреннего распорядка', href: '/medic_corp/patients/#rights' }] },
]

try {
  for (const page of compliancePages) {
    if (await find('pages', page.key)) { skipped.push(`Existing page: ${page.key}`); continue }
    await payload.create({ collection: 'pages', data: { key: page.key, title: page.title, lead: page.lead, _status: 'published', sections: page.sections.map(section => ({ anchor: section.anchor, title: section.title, body: richText(section.paragraphs), links: 'links' in section ? section.links : [], documents: [] })) }, req })
    applied.push(`Page: ${page.key}`)
  }
  for (const key of new Set(changes.map(change => change.page))) {
    const page = await find('pages', key)
    if (!page || page._status !== 'published') { skipped.push(`Missing or draft page: ${key}`); continue }
    let changed = false
    const sections = page.sections.map((section: any) => {
      const change = changes.find(item => item.page === key && item.anchor === section.anchor)
      if (!change) return section
      const original = initialPages.find(item => item.key === key)?.sections.find(item => item.anchor === section.anchor)
      if (richTextPlain(section.body?.root) !== original?.paragraphs.join(' ')) {
        skipped.push(`Edited or already migrated section: ${key}/${section.anchor}`)
        return section
      }
      changed = true
      applied.push(`Section: ${key}/${section.anchor}`)
      // Preserve any editor-added links and documents, including their IDs.
      const links = [...(change.links || []), ...(section.links || []).filter((link: any) => !change.links?.some(item => item.href === link.href))]
      return { ...section, body: richText(change.paragraphs), links }
    })
    if (changed) await payload.update({ collection: 'pages', id: page.id, data: { sections, _status: 'published' }, req })
  }
  const genericPreparation = new Set([
    'При записи уточните, нужна ли специальная подготовка. Если у вас есть результаты предыдущих обследований, сообщите об этом администратору.',
    'Порядок записи и подготовку к процедуре или исследованию уточните в регистратуре. Необходимость услуги обсуждается с врачом.',
  ])
  const services = await payload.find({ collection: 'services', depth: 0, limit: 2000, draft: true, req })
  for (const service of services.docs) {
    const guide = preparationGuides.find(item => item.pattern.test(service.title))
    if (!guide || service._status !== 'published' || !genericPreparation.has(service.preparation)) continue
    await payload.update({ collection: 'services', id: service.id, data: { preparation: guide.paragraphs.join('\n\n'), _status: 'published' }, req })
    applied.push(`Preparation: ${service.key}`)
  }
  if (process.argv.includes('--apply')) await payload.db.commitTransaction(transactionID)
  else await payload.db.rollbackTransaction(transactionID)
  console.log(JSON.stringify({ committed: process.argv.includes('--apply'), applied, skipped }, null, 2))
} catch (error) {
  await payload.db.rollbackTransaction(transactionID)
  throw error
} finally {
  await payload.destroy()
}
