import { useEffect, useState } from 'react'

// Small settings kept on this device (localStorage).

export type ReaderMode = 'stappen' | 'pagina'

/** One model a parent set up for a child. */
export interface KidTask {
  bookId: string
  /** First page of the model. */
  page: number
  endPage: number
  name: string
  /** Where the child is: page and step on that page. */
  pos?: { page: number; frame: number }
  done?: boolean
}

/** Child mode as it runs now: the models to choose from and the one being built. */
export interface KidSession {
  models: KidTask[]
  /** Index of the model being built; none = the child is choosing. */
  current?: number
}

const KEYS = { mode: 'bouwbox.mode', kid: 'bouwbox.kid', kidList: 'bouwbox.kidlist', theme: 'bouwbox.theme' }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function read<T>(k: string): T | undefined {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : undefined } catch { return undefined }
}
function write(k: string, v: unknown) {
  if (v === undefined) localStorage.removeItem(k)
  else localStorage.setItem(k, JSON.stringify(v))
  emit()
}

/** House styles to try out. */
export const THEMES = [
  { id: 'bouwkoffer', name: 'Bouwkoffer', about: 'Geel en rood, zoals de K’NEX-koffer. Vrolijk en stevig.', bar: '#ffc40c' },
  { id: 'bouwplaat', name: 'Bouwplaat', about: 'Donkerblauw met ruitjes, als een bouwtekening. Stoer, en de foto’s springen eruit.', bar: '#0a1f3a' },
  { id: 'zacht', name: 'Zacht', about: 'Rustige zandkleuren en zachte schaduwen. Minder druk voor het oog.', bar: '#f7f3ec' },
  { id: 'stripboek', name: 'Stripboek', about: 'Dikke zwarte lijnen en felle kleuren, als een stickerboek.', bar: '#4d9bff' },
] as const
export type ThemeId = (typeof THEMES)[number]['id']
export const getTheme = (): ThemeId => {
  const t = read<string>(KEYS.theme)
  return THEMES.some((x) => x.id === t) ? (t as ThemeId) : 'bouwkoffer'
}
export const setTheme = (t: ThemeId) => { write(KEYS.theme, t); applyTheme() }
/** Puts the chosen style on the page (also the colour of the phone's status bar). */
export function applyTheme() {
  const t = getTheme()
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMES.find((x) => x.id === t)!.bar)
}

export const getMode = (): ReaderMode => read<ReaderMode>(KEYS.mode) ?? 'stappen'
export const setMode = (m: ReaderMode) => write(KEYS.mode, m)

/** Same model? (book + first page) */
export const sameModel = (a: { bookId: string; page: number }, b: { bookId: string; page: number }) =>
  a.bookId === b.bookId && a.page === b.page

let lastKid: { raw: string | null; value: KidSession | undefined } = { raw: null, value: undefined }
/** The running child mode, if any. Stable object until it changes (for useSetting). */
export function getKid(): KidSession | undefined {
  const raw = localStorage.getItem(KEYS.kid)
  if (raw === lastKid.raw) return lastKid.value
  let value = read<KidSession | KidTask>(KEYS.kid)
  // Version 0.2 stored a single model.
  if (value && 'bookId' in value) value = { models: [value], current: 0 }
  lastKid = { raw, value: value as KidSession | undefined }
  return lastKid.value
}
export const setKid = (s: KidSession | undefined) => write(KEYS.kid, s)

/** Updates one model of the running child mode. */
export function updateKidModel(i: number, change: Partial<KidTask>) {
  const s = getKid()
  if (!s?.models[i]) return
  setKid({ ...s, models: s.models.map((m, j) => (j === i ? { ...m, ...change } : m)) })
}

/** Starts child mode with these models (one model: straight to building it). */
export function startKid(models: KidTask[]) {
  const clean = models.map(({ pos: _p, done: _d, ...m }) => m)
  setKid({ models: clean, current: clean.length === 1 ? 0 : undefined })
}

let lastList: { raw: string | null; value: KidTask[] } = { raw: null, value: [] }
/** The models a parent picked for the children, kept for next time. */
export function getKidList(): KidTask[] {
  const raw = localStorage.getItem(KEYS.kidList)
  if (raw !== lastList.raw) lastList = { raw, value: read<KidTask[]>(KEYS.kidList) ?? [] }
  return lastList.value
}
export const setKidList = (l: KidTask[]) => write(KEYS.kidList, l.length ? l : undefined)
export function toggleKidList(m: KidTask) {
  const l = getKidList()
  setKidList(l.some((x) => sameModel(x, m)) ? l.filter((x) => !sameModel(x, m)) : [...l, m].slice(-8))
}

/** Re-renders when a setting changes (also from another tab). */
export function useSetting<T>(get: () => T): T {
  const [v, setV] = useState(get)
  useEffect(() => {
    const on = () => setV(get())
    listeners.add(on)
    window.addEventListener('storage', on)
    return () => { listeners.delete(on); window.removeEventListener('storage', on) }
  }, [get])
  return v
}
