import type { Content, RichNode } from './content'

export const directoryTitles: Record<string, string> = {
  search: 'Поиск по сайту',
  'site-map': 'Карта сайта',
  schedule: 'График работы специалистов',
}
export const directoryTitleFor = (key: string) => Object.hasOwn(directoryTitles, key) ? directoryTitles[key] : undefined
export type DirectoryEntry = { title: string; href: string; group: string; text: string }
export const richTextPlain = (node?: RichNode | null): string =>
  [node?.text || '', ...(node?.children || []).map(richTextPlain)].join(' ').trim()

export function siteDirectory(content: Content, base: string): DirectoryEntry[] {
  const pageHref = (id: string) => ['about', 'patients', 'oms', 'news', 'offers', 'contacts'].includes(id)
    ? `${base}${id}/` : `${base}pages/?page=${encodeURIComponent(id)}`
  return [
    ...[
      ['', 'Главная'], ['services/', 'Услуги и цены'], ['specialists/', 'Специалисты'],
      ['contacts/', 'Контакты и проезд'], ['news/', 'Новости'], ['offers/', 'Акции'],
      ['pages/?page=search', 'Поиск по сайту'], ['pages/?page=site-map', 'Карта сайта'],
      ['pages/?page=schedule', 'График работы специалистов'],
    ].map(([href, title]) => ({ title, href: base + href, group: 'Разделы', text: title === 'Контакты и проезд' ? `${content.clinic.address} ${content.clinic.hours} ${content.clinic.phone} ${content.clinic.email}` : title })),
    ...content.pages.flatMap(page => [
      { title: page.title, href: pageHref(page.id), group: 'Информация пациентам', text: page.id === 'about' ? `${page.lead} ${content.clinic.legalName} ИНН ${content.clinic.inn} ОГРН ${content.clinic.ogrn} ${content.clinic.license}` : page.lead },
      ...page.sections.map(section => ({ title: section.title, href: `${pageHref(page.id)}#${encodeURIComponent(section.id)}`, group: 'Памятки и правила', text: `${page.title} ${richTextPlain(section.body?.root)} ${section.links.map(link => link.label).join(' ')}` })),
    ]),
    ...content.doctors.map(doctor => ({ title: `${doctor.name} ${doctor.given}`, href: `${base}specialists/?doctor=${encodeURIComponent(doctor.id)}`, group: 'Специалисты', text: [doctor.role, doctor.detail, ...doctor.education, ...doctor.accreditation, doctor.schedule].join(' ') })),
    ...content.services.map(service => ({ title: service.title, href: `${base}services/?service=${encodeURIComponent(service.id)}`, group: 'Услуги', text: [service.sourceCode, service.summary, service.description, service.preparation].join(' ') })),
    ...content.documents.map(document => ({ title: document.title, href: document.url, group: 'Документы', text: `${document.description} ${document.version}` })),
    ...content.news.map(post => ({ title: post.title, href: `${base}news/?post=${encodeURIComponent(post.id)}`, group: 'Новости', text: `${post.excerpt} ${richTextPlain(post.body?.root)}` })),
    ...content.promotions.map(post => ({ title: post.title, href: `${base}offers/?offer=${encodeURIComponent(post.id)}`, group: 'Акции', text: `${post.excerpt} ${richTextPlain(post.body?.root)}` })),
    ...content.faq.filter(item => item.placement.includes('home')).map(item => ({ title: item.question, href: `${base}#faq`, group: 'Вопросы и ответы', text: item.answer })),
  ]
}

const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()
export function searchDirectory(entries: DirectoryEntry[], query: string) {
  const words = normalize(query).split(' ').filter(Boolean)
  if (!words.length) return []
  return entries.filter(entry => words.every(word => normalize(`${entry.title} ${entry.text}`).includes(word)))
    .sort((a, b) => Number(normalize(b.title).includes(normalize(query))) - Number(normalize(a.title).includes(normalize(query))))
}
