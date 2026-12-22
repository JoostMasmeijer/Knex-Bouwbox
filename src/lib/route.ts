import { useEffect, useLayoutEffect, useState } from 'react'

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

// ---- Going back ----
// The app runs without the browser's own buttons, so "Terug" has to be ours. Every
// history entry gets a number: above 0 there is a screen of ours before it. What a
// screen should still know when you come back (scroll, search) is kept per entry.
interface Kept { y?: number; [key: string]: unknown }
const kept = new Map<number, Kept>()
let at = 0
let stopRestoring: (() => void) | undefined
// Between two screens: the scroll position still belongs to the old one.
let moving: ReturnType<typeof setTimeout> | undefined
const keep = (n = at) => { let k = kept.get(n); if (!k) kept.set(n, (k = {})); return k }

function sync() {
  if (!moving) {
    if (!stopRestoring) keep().y = window.scrollY
    moving = setTimeout(() => { moving = undefined }, 1000)
  }
  const n = (history.state as { at?: unknown } | null)?.at
  if (typeof n === 'number') { at = n; return }
  // A new screen: what came after the previous one is gone.
  at++
  for (const k of [...kept.keys()]) if (k >= at) kept.delete(k)
  history.replaceState({ at }, '')
}
if (typeof window !== 'undefined') {
  history.scrollRestoration = 'manual'
  const n = (history.state as { at?: unknown } | null)?.at
  if (typeof n === 'number') at = n
  else history.replaceState({ at }, '')
  window.addEventListener('popstate', sync)
  window.addEventListener('hashchange', sync)
  window.addEventListener('scroll', () => { if (!stopRestoring && !moving) keep().y = window.scrollY }, { passive: true })
}

/** Scrolls to where this screen was; again while lists and pictures still come in. */
function restoreScroll() {
  stopRestoring?.()
  clearTimeout(moving)
  moving = undefined
  const y = keep().y ?? 0
  window.scrollTo(0, y)
  if (!y) return
  const watch = new ResizeObserver(() => window.scrollTo(0, y))
  const touch = ['pointerdown', 'touchstart', 'wheel', 'keydown']
  const stop = () => {
    watch.disconnect()
    clearTimeout(timer)
    touch.forEach((e) => window.removeEventListener(e, stop))
    stopRestoring = undefined
  }
  const timer = setTimeout(stop, 1500)
  touch.forEach((e) => window.addEventListener(e, stop, { passive: true }))
  stopRestoring = stop
  watch.observe(document.body)
}

/** useState that is still there when you come back to this screen; a new visit starts fresh. */
export function useKept<T>(key: string, initial: T): [T, (v: T) => void] {
  const [entry] = useState(at)
  const [value, setValue] = useState<T>(() => (key in keep(entry) ? (keep(entry)[key] as T) : initial))
  return [value, (v) => { keep(entry)[key] = v; setValue(v) }]
}

/** Is there a screen of ours to go back to? */
export const canGoBack = () => at > 0

let leaving = 0
/** To the screen you came from; `fallback` when the app was opened right here. */
export function back(fallback: Route = { name: 'home' }) {
  // A double tap is one step back.
  if (Date.now() - leaving < 400) return
  leaving = Date.now()
  if (canGoBack()) history.back()
  else go(fallback, true)
}

export function go(r: Route, replace = false) {
  if (!replace) { location.hash = href(r); return }
  kept.delete(at)
  setUrl(r)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Changes the address (the page of a booklet) without opening a new screen. */
export const setUrl = (r: Route) => history.replaceState(history.state, '', href(r))

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash))
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useLayoutEffect(restoreScroll, [route])
  return route
}
