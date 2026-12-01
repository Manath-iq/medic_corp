import { pageLocation, safeHref, siteContent } from './content'
import { searchDirectory, siteDirectory } from './site-directory'

export default function SiteDirectory({ mode }: { mode: string }) {
  const base = import.meta.env.BASE_URL
  const entries = siteDirectory(siteContent()!, base)
  const params = pageLocation().searchParams
  const query = (params.get('q') || '').slice(0, 200).trim()
  const results = searchDirectory(entries, query)
  const pageSize = 40
  const pages = Math.max(1, Math.ceil(results.length / pageSize))
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.get('p') || '1', 10) || 1))
  const pageHref = (number: number) => `${base}pages/?${new URLSearchParams({ page: 'search', q: query, p: String(number) })}`
  if (mode === 'schedule') return <div className="info-content directory-content"><section><h2>Работа и приём сотрудников</h2><p>Данные совпадают с профилями специалистов. Время конкретного визита согласуйте с регистратурой: <a href={siteContent()!.clinic.phoneHref}>{siteContent()!.clinic.phone}</a>.</p><ul className="directory-results">{siteContent()!.doctors.map(doctor => <li key={doctor.id}><a href={`${base}specialists/?doctor=${encodeURIComponent(doctor.id)}`}>{doctor.name} {doctor.given}</a><span>{doctor.role}</span><p>{doctor.schedule || 'График пока не опубликован. Уточните время работы в регистратуре.'}</p></li>)}</ul></section></div>
  if (mode === 'search') return <div className="info-content directory-content">
    <section>
      <search><form action={`${base}pages/`} method="get" className="site-search-form">
        <input type="hidden" name="page" value="search" />
        <label htmlFor="site-query">Что вы ищете?</label>
        <div><input id="site-query" type="search" name="q" defaultValue={query} maxLength={200} placeholder="Врач, услуга, документ или правило" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" /><button type="submit" className="button button-primary">Найти</button></div>
        <p>Поиск по опубликованным страницам, услугам, специалистам и названиям документов. Не вводите личные медицинские сведения.</p>
      </form></search>
    </section>
    {query && <section aria-labelledby="search-results-title">
      <h2 id="search-results-title">Найдено: {results.length}</h2>
      {!results.length && <p>Попробуйте другое название или фамилию. Можно также открыть <a href={`${base}pages/?page=site-map`}>карту сайта</a>.</p>}
      <ul className="directory-results">{results.slice((page - 1) * pageSize, page * pageSize).map((entry, index) => <li key={`${entry.href}-${index}`}><span>{entry.group}</span><a href={safeHref(entry.href)}>{entry.title}</a></li>)}</ul>
      {pages > 1 && <nav className="directory-pagination" aria-label="Страницы результатов">{page > 1 && <a href={pageHref(page - 1)}>← Назад</a>}<span>Страница {page} из {pages}</span>{page < pages && <a href={pageHref(page + 1)}>Далее →</a>}</nav>}
    </section>}
  </div>
  const groups = [...new Set(entries.map(entry => entry.group))]
  return <div className="info-layout"><aside><nav aria-label="Разделы карты сайта">{groups.map((group, index) => <a key={group} href={`#directory-${index}`}>{group}</a>)}</nav></aside><div className="info-content">{groups.map((group, index) => <section key={group} id={`directory-${index}`}><h2>{group}</h2><ul className="info-links">{entries.filter(entry => entry.group === group).map((entry, index) => <li key={`${entry.href}-${index}`}><a href={safeHref(entry.href)}>{entry.title}</a></li>)}</ul></section>)}</div></div>
}
