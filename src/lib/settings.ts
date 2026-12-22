import { useEffect, useState } from 'react'

// Small settings kept on this device (localStorage).

export type ReaderMode = 'stappen' | 'pagina'

/** One model a parent set up for a child. */
export interface KidTask {
  bookId: string
  /** First page of the model. */
  page: number
  /** Two models on one page: 0 (or nothing) and 1. */
  part?: number
  endPage: number
  name: string
  /** Where the child is: page and step on that page. */
  pos?: { page: number; frame: number }
  /** Step in the 3D version. (Was `step3d` for the first, replaced models: that progress no longer fits.) */
  stap3d?: number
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

const KEYS = { mode: 'bouwbox.mode', kid: 'bouwbox.kid', kidList: 'bouwbox.kidlist', tablet: 'bouwbox.tablet', boxes: 'bouwbox.dozen', ages: 'bouwbox.leeftijden', age: 'bouwbox.leeftijd' }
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

/** Same model? */
type Ref = { bookId: string; page: number; part?: number }
export const sameModel = (a: Ref, b: Ref) => a.bookId === b.bookId && a.page === b.page && (a.part ?? 0) === (b.part ?? 0)

/** Reads a stored value as a stable object, for useSetting. */
function stable<T>(key: string, empty: T): () => T {
  let last: { raw: string | null; value: T } = { raw: null, value: empty }
  return () => {
    const raw = localStorage.getItem(key)
    if (raw !== last.raw) last = { raw, value: read<T>(key) ?? empty }
    return last.value
  }
}
/** Set numbers of the boxes at home; undefined = never chosen. */
export const getBoxes = stable<string[] | undefined>(KEYS.boxes, undefined)
export const setBoxes = (codes: string[]) => write(KEYS.boxes, codes)
/** Ages a parent changed, per build id. */
export const getAges = stable<Record<string, number>>(KEYS.ages, {})
export const setAge = (id: string, age: number) => write(KEYS.ages, { ...getAges(), [id]: age })
/** Models you are building outside child mode, newest first: the step in 3D, or (`book`) the page in the booklet. */
export interface Busy { id: string; step: number; book?: true }
export const getBusy = stable<Busy[]>('bouwbox.bezig', [])
export function setBusy(id: string, step: number | undefined, book?: true) {
  const rest = getBusy().filter((x) => x.id !== id || x.book !== book)
  write('bouwbox.bezig', step && step > 1 ? [{ id, step, ...(book && { book }) }, ...rest].slice(0, 6) : rest)
}
/** Age filter on the start screen (0 = all). */
export const getAgeFilter = (): number => read<number>(KEYS.age) ?? 0
export const setAgeFilter = (n: number) => write(KEYS.age, n || undefined)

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
  const clean = models.map(({ pos: _p, done: _d, stap3d: _s, ...m }) => m)
  setKid({ models: clean, current: clean.length === 1 ? 0 : undefined })
}

/** The models a parent picked for the child when there is no family account. */
export const getKidList = stable<KidTask[]>(KEYS.kidList, [])
export const setKidList = (l: KidTask[]) => write(KEYS.kidList, l.length ? l : undefined)
export function toggleKidList(m: KidTask) {
  const l = getKidList()
  setKidList(l.some((x) => sameModel(x, m)) ? l.filter((x) => !sameModel(x, m)) : [...l, m].slice(-12))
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
