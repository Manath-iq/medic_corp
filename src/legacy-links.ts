import redirects from './legacy-redirects.json'

const targets: Record<string, string> = redirects

export function legacyRedirect(url: URL, base = '/') {
  let path: string
  try { path = decodeURIComponent(url.pathname).replace(/\/$/, '') } catch { return undefined }
  // Joomla query-based routes need explicit mappings, not a redirect to the homepage.
  if (path === '/index.php' && ['option', 'view', 'id', 'Itemid'].some(key => url.searchParams.has(key))) return undefined
  const destination = Object.hasOwn(targets, path) ? targets[path] : undefined
  if (!destination) return undefined
  const target = new URL(destination, 'https://migration.invalid')
  // Preserve attribution, never old route/filter/preview parameters.
  for (const [key, value] of url.searchParams) {
    if (/^utm_[a-z_]+$/.test(key) || ['gclid', 'yclid'].includes(key)) target.searchParams.append(key, value)
  }
  return base + target.pathname.slice(1) + target.search + target.hash
}

export function migratedLegacyHref(value: string, base: string) {
  // Static Pages is a separate demo; its original-source links stay external.
  if (base !== '/') return value
  try {
    const url = new URL(value)
    if (!['ksm-eko.ru', 'www.ksm-eko.ru'].includes(url.hostname) || !['https:', 'http:'].includes(url.protocol)) return value
    return legacyRedirect(url, base) || value
  } catch { return value }
}
