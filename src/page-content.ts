import type { Content } from './content'

// Navigation is document-based. Only search/catalog pages need the whole service list.
// Keep all other collections intact so shared navigation and related content stay identical.
export function contentForPage(content: Content, url: URL, route: string): Content {
  if (content.preview) return content
  let services = content.services
  switch (route) {
    case 'home':
      services = services.filter(service => service.showOnHome)
      break
    case 'services': {
      const id = url.searchParams.get('service')
      if (id) services = services.filter(service => service.id === id)
      break
    }
    case 'specialists': {
      const doctor = url.searchParams.get('doctor')
      services = services.filter(service => doctor && service.doctorIds.includes(doctor))
      break
    }
    case 'news':
    case 'offers': {
      const posts = route === 'news' ? content.news : content.promotions
      const id = url.searchParams.get(route === 'news' ? 'post' : 'offer')
      const related = new Set(posts.find(post => post.id === id)?.serviceIds || [])
      services = services.filter(service => related.has(service.id))
      break
    }
    case 'about':
    case 'patients':
    case 'contacts':
    case 'oms':
      services = []
      break
    case 'pages':
      if (!['search', 'site-map'].includes(url.searchParams.get('page') || '')) services = []
      break
  }
  return { ...content, services }
}
