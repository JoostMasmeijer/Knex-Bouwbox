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
  /** Step in the 3D view, when the model has one. */
  step3d?: number
  done?: boolean
}

/** Child mode as it runs now: the models to choose from and the one being built. */
export interface KidSession {
  models: KidTask[]
  /** The child (family profile) building; progress is shared with the family. */
  kid?: { id: string; name: string; animal: string }
  /** Index of the model being built; none = the child is choosing. */
  current?: number
}

const KEYS = { mode: 'bouwbox.mode', kid: 'bouwbox.kid', kidList: 'bouwbox.kidlist', tablet: 'bouwbox.tablet' }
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

/** This device is a child's tablet: it opens on "Wie gaat er bouwen?". */
export const getTablet = (): boolean => read<boolean>(KEYS.tablet) ?? false
export const setTablet = (on: boolean) => write(KEYS.tablet, on || undefined)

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

const saveTimers = new Map<number, number>()
/** Hook for the family sync (set by cloud code, so this file stays small). */
export let onKidModelChange: ((kidId: string, m: KidTask) => void) | undefined
export const setKidModelSync = (f: typeof onKidModelChange) => { onKidModelChange = f }

/** Updates one model of the running child mode. */
export function updateKidModel(i: number, change: Partial<KidTask>) {
  const s = getKid()
  if (!s?.models[i]) return
  const models = s.models.map((m, j) => (j === i ? { ...m, ...change } : m))
  setKid({ ...s, models })
  const kid = s.kid
  if (kid && onKidModelChange) {
    // Save at most every 1.5 s; "done" right away.
    window.clearTimeout(saveTimers.get(i))
    const run = () => onKidModelChange?.(kid.id, models[i])
    if (change.done !== undefined) run()
    else saveTimers.set(i, window.setTimeout(run, 1500))
  }
}

/** Starts child mode with these models (one model: straight to building it). */
export function startKid(models: KidTask[]) {
  const clean = models.map(({ pos: _p, done: _d, step3d: _s, ...m }) => m)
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
