import type { Kid, KidModelRow } from './cloud'

// The last known children and lists, and progress that still has to be saved.
// Kept on this device, so a child can always go on building: without internet,
// and when Supabase is down. No Supabase import here (this file is small).

const KEY = { kids: 'bouwbox.cache.kids', rows: 'bouwbox.cache.rows', saves: 'bouwbox.queue.saves', builds: 'bouwbox.queue.builds' }

function read<T>(k: string, empty: T): T {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : empty } catch { return empty }
}
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* full: only a cache */ } }

export interface Save { kidId: string; bookId: string; page: number; part: number; done: boolean; state: KidModelRow['state']; at: number }
export interface BuildReport { /** Made here, so sending twice counts once. */ id?: string; kid: { id: string; name: string }; bookId: string; page: number; part: number; name: string; dutch: string; status: 'gelukt' | 'tekort'; at: number }

export const cachedKids = () => read<Kid[] | undefined>(KEY.kids, undefined)
export const cacheKids = (l: Kid[]) => write(KEY.kids, l)
export const cachedRows = () => read<KidModelRow[] | undefined>(KEY.rows, undefined)
export const cacheRows = (l: KidModelRow[]) => write(KEY.rows, l)

const saveKey = (s: { kidId: string; bookId: string; page: number; part: number }) => [s.kidId, s.bookId, s.page, s.part].join('|')
export const pendingSaves = () => Object.values(read<Record<string, Save>>(KEY.saves, {}))
/** Only the newest state per model has to be sent. */
export function queueSave(s: Save) { write(KEY.saves, { ...read(KEY.saves, {}), [saveKey(s)]: s }) }
/** Sent: keep it in the lists on this device and remove it, unless the child went on in the meantime. */
export function dropSave(s: Save) {
  const rows = cachedRows()
  if (rows) cacheRows(withPending(rows, [s]))
  const all = read<Record<string, Save>>(KEY.saves, {})
  if (all[saveKey(s)]?.at !== s.at) return
  delete all[saveKey(s)]
  write(KEY.saves, all)
}
export const pendingBuilds = () => read<BuildReport[]>(KEY.builds, [])
export const queueBuild = (b: BuildReport) => write(KEY.builds, [...pendingBuilds(), b].slice(-50))
export const dropBuild = (at: number) => write(KEY.builds, pendingBuilds().filter((b) => b.at !== at))

/** Lists as the child left them: server rows plus progress that is not sent yet. */
export function withPending(rows: KidModelRow[], saves = pendingSaves()): KidModelRow[] {
  return rows.map((r) => {
    const s = saves.find((x) => x.kidId === r.kid_id && x.bookId === r.book_id && x.page === r.page && x.part === (r.part ?? 0))
    return s ? { ...r, done: s.done, state: s.state } : r
  })
}

export const clearFamilyCache = () => Object.values(KEY).forEach((k) => localStorage.removeItem(k))
