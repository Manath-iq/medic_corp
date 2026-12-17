import catalog from './specialists.json'
import { siteContent } from './content'

export const asset = (name: string) => /^https?:\/\//.test(name) ? name : `${import.meta.env.BASE_URL}assets/clinic/${name}`

export const clinic = {
  name: 'Клиника семейной медицины',
  phone: '+7 (843) 276-95-35',
  phoneHref: 'tel:+78432769535',
  address: 'Казань, ул. Зур Урам, 33',
  priceListUrl: import.meta.env.BASE_URL + 'services/#catalog',
  offersUrl: import.meta.env.BASE_URL + 'offers/',
  contactsUrl: import.meta.env.BASE_URL + 'contacts/',
  omsUrl: import.meta.env.BASE_URL + 'oms/',
  regionalOmsUrl: import.meta.env.BASE_URL + 'oms/#regions',
  firstVisitUrl: import.meta.env.BASE_URL + 'patients/#first-visit',
  preparationUrl: import.meta.env.BASE_URL + 'patients/#preparation',
  informationUrl: import.meta.env.BASE_URL + 'about/',
  patientUrl: import.meta.env.BASE_URL + 'patients/',
  newsUrl: import.meta.env.BASE_URL + 'news/',
  hours: 'Пн–пт 08:00–16:00 · Сб 08:00–14:00 · Вс выходной',
  holidayHours: '',
  warning: 'Имеются противопоказания. Необходима консультация специалиста.',
}
export const getClinic = () => ({ ...clinic, ...siteContent()?.clinic })

// Public clinic content, November 2026. Not yet approved for an official launch.
export const directions = [
  { id: 'reproduction', name: 'Репродуктология', image: 'genetics.webp', note: 'Когда путь к беременности требует внимания специалиста.', detail: 'Консультации репродуктологов, диагностика и лечение женского и мужского бесплодия.', tag: 'Планирование беременности' },
  { id: 'gynecology', name: 'Гинекология', image: 'kapitskaya.webp', note: 'Внимание к женскому репродуктивному здоровью.', detail: 'Приём акушера-гинеколога и обследования. Подходящий вид консультации помогут уточнить в регистратуре.', tag: 'Женское здоровье' },
  { id: 'embryology', name: 'Эмбриология', image: 'embryology.webp', note: 'Точная работа на самых ранних этапах.', detail: 'Консультации эмбриолога и эмбриологический этап программ вспомогательных репродуктивных технологий.', tag: 'Вспомогательные технологии' },
  { id: 'diagnostics', name: 'Диагностика и УЗИ', image: 'diagnostics.webp', note: 'Начать с понимания того, что происходит.', detail: 'Ультразвуковые и диагностические исследования. Подготовка зависит от исследования и уточняется при записи.', tag: 'Обследования' },
  { id: 'genetics', name: 'Генетические исследования', image: 'andrology.webp', note: 'Больше информации для дальнейших решений.', detail: 'Генетические исследования в составе диагностики и репродуктивных программ. Необходимость определяет врач.', tag: 'Исследования' },
  { id: 'andrology', name: 'Мужское здоровье', image: 'solovev.webp', note: 'Репродуктивное здоровье — общая история.', detail: 'Приём уролога и исследования мужского репродуктивного здоровья. Перечень обследований определяет специалист.', tag: 'Урология и диагностика' },
]

export const specialists = catalog.doctors.map(d => ({ ...d, directions: d.directions ?? [d.direction], showOnHome: !['nursing', 'oms'].includes(d.direction), available: !['nursing', 'oms'].includes(d.direction) }))
const prioritySpecialistIds = ['ilchenko-maria-vladimirovna', 'solovev', 'kapitskaya', 'motina', 'zhiryaeva', 'kadyrova-alsu-usmanovna']
export const getSpecialists = () => {
  const doctors = siteContent()?.doctors ?? specialists
  const byId = new Map(doctors.map(doctor => [doctor.id, doctor]))
  const orderedIds = new Set([...prioritySpecialistIds, ...byId.keys()])
  return [...orderedIds].flatMap(id => {
    const doctor = byId.get(id)
    return doctor ? [doctor] : []
  })
}
export const getHomeSpecialists = () => getSpecialists().filter(doctor => prioritySpecialistIds.slice(0, 4).includes(doctor.id))

export const prices = [
  { name: 'Первичный приём репродуктолога', note: 'Консультация акушера-гинеколога с УЗИ', amount: 4500, category: 'Репродуктология' },
  { name: 'Повторный приём репродуктолога', note: 'Консультация с УЗИ · в течение 30 дней', amount: 3200, category: 'Репродуктология' },
  { name: 'Консультация эмбриолога', note: 'Индивидуальная консультация специалиста', amount: 2300, category: 'Эмбриология' },
  { name: 'Первичный приём уролога', note: 'Осмотр и консультация', amount: 3200, category: 'Другие специалисты' },
  { name: 'Первичный приём терапевта', note: 'Осмотр и консультация', amount: 2800, category: 'Другие специалисты' },
]

export const rubles = (amount: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount)

export const questions = [
  { id: 'first-visit', question: 'С чего начать, если я пока не знаю, какой приём нужен?', answer: 'Позвоните в регистратуру и опишите, по какому вопросу хотите обратиться. Администратор поможет уточнить подходящего специалиста и время. Диагноз и необходимость обследований определяет врач на консультации.', href: clinic.phoneHref, label: 'Позвонить в регистратуру' },
  { id: 'consultation', question: 'Как проходит первичный приём репродуктолога?', answer: 'Первичный приём включает беседу о здоровье и образе жизни, гинекологический осмотр, УЗИ малого таза и составление индивидуального плана обследования. Детали и подготовку уточните при записи.', href: clinic.firstVisitUrl, label: 'Как проходит первичный приём' },
  { id: 'oms', question: 'Можно ли пройти ЭКО по ОМС, если я из другого региона?', answer: 'Клиника сообщает, что принимает по программе ОМС жителей Татарстана и других регионов РФ. Для пациентов из других регионов требуется направление именно в ООО «Клиника семейной медицины». Решение о направлении принимается по медицинским показаниям; порядок и доступность программы уточните в клинике.', href: clinic.regionalOmsUrl, label: 'Условия для других регионов' },
  { id: 'extra-costs', question: 'Все ли услуги входят в программу ОМС?', answer: 'Нет. Отдельно могут оплачиваться донорский материал, генетическое тестирование эмбрионов и хранение криоконсервированных эмбрионов. До начала программы уточните, что входит в её объём и что оплачивается отдельно.', href: clinic.omsUrl, label: 'Что входит в программу ОМС' },
  { id: 'tests', question: 'Нужно ли сдавать анализы до первого визита?', answer: 'Сначала уточните это при записи. Подготовка и перечень обследований зависят от вида приёма или исследования. Не назначайте себе анализы по общему списку на сайте: необходимый объём определяет специалист.', href: clinic.preparationUrl, label: 'Раздел подготовки к исследованиям' },
  { id: 'price', question: 'Где узнать актуальную стоимость?', answer: 'В разделе «Услуги» можно сравнить стоимость по направлениям и открыть полный прайс. Перед записью подтвердите у администратора стоимость и состав выбранной услуги.', href: clinic.priceListUrl, label: 'Перейти к ценам' },
] as const

export const getDirections = () => siteContent()?.directions.filter(d => d.showOnHome) ?? directions
export const getPrices = () => siteContent()?.services.filter(s => s.showOnHome && s.price.amount !== null).map(s => ({ name: s.title, note: s.summary, amount: s.price.amount!, category: siteContent()?.directions.find(d => d.id === s.categoryId)?.name || '' })) ?? prices
