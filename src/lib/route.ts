import { useEffect, useState } from 'react'

// Hash routes (#/boekje/abc) work on GitHub Pages without server set-up.
export type Route =
  | { name: 'home' }
  | { name: 'build'; id: string }
  | { name: 'catalog' }
  | { name: 'book'; id: string; page?: number; /** Which of two models on a page. */ part?: number }
  | { name: 'storage' }
  | { name: 'model3d'; id: string }

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'boekje' && parts[1]) {
    const page = Number(parts[2])
    return { name: 'book', id: parts[1], page: Number.isInteger(page) && page > 0 ? page : undefined, ...(Number(parts[3]) > 0 && { part: Number(parts[3]) }) }
  }
  if (parts[0] === '3d' && parts[1]) return { name: 'model3d', id: parts[1] }
  if (parts[0] === 'maak' && parts[1]) return { name: 'build', id: parts[1] }
  if (parts[0] === 'dozen' || parts[0] === 'zoeken') return { name: 'catalog' }
  if (parts[0] === 'instellingen' || parts[0] === 'opslag') return { name: 'storage' }
  return { name: 'home' }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'home': return '#/'
    case 'catalog': return '#/dozen'
    case 'storage': return '#/instellingen'
    case 'build': return `#/maak/${encodeURIComponent(r.id)}`
    case 'model3d': return `#/3d/${encodeURIComponent(r.id)}`
    case 'book': return `#/boekje/${encodeURIComponent(r.id)}${r.page ? '/' + r.page + (r.part ? '/' + r.part : '') : ''}`
  }
}

export function go(r: Route, replace = false) {
  if (replace) history.replaceState(null, '', href(r))
  else location.hash = href(r)
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash))
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
