import { CATALOG } from '../data/catalog'
import { buildFor, OWN_CODE } from '../data/builds'
import { addFromCatalog, catalogBookId } from './books'
import { listKidModels, listKids, notifyBuild, sendBuild, sendSave, signOut, type Kid, type KidModelRow } from './cloud'
import { db } from './db'
import { has3D } from './webgl'
import {
  cachedKids, cachedRows, cacheKids, cacheRows, clearFamilyCache, dropBuild, dropSave, pendingBuilds, pendingSaves, queueBuild, queueSave, withPending, type BuildReport,
} from './familyCache'
import { setKid, setKidModelSync, type KidTask } from './settings'

// Glue between the family data in Supabase and child mode on this device.
// Always works from the last known data; the server is asked in the background.

let sending: Promise<void> | undefined
/** Sends saved progress and finished builds; what fails stays for next time. */
export function flush(): Promise<void> {
  sending ??= (async () => {
    // Look at the queues again each time: the child goes on building while we send.
    const failed = new Set<number>()
    for (;;) {
      const s = pendingSaves().find((x) => !failed.has(x.at))
      const b = s ? undefined : pendingBuilds().find((x) => !failed.has(x.at))
      if (s) { if (await sendSave(s)) dropSave(s); else failed.add(s.at) }
      else if (b) { if (await sendBuild(b)) { dropBuild(b.at); await within(notifyBuild(b), 8000).catch(() => {}) } else failed.add(b.at) }
      else return
    }
  })().catch(() => {}).finally(() => { sending = undefined })
  return sending
}
addEventListener('online', () => { flush() })
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush() })

// Child mode saves its place in the family's list.
setKidModelSync((kidId, m) => {
  queueSave({ kidId, bookId: m.bookId, page: m.page, part: m.part ?? 0, done: !!m.done, state: { pos: m.pos, stap3d: m.stap3d }, at: Date.now() })
  flush()
})
export function reportBuild(b: Omit<BuildReport, 'at'>) { queueBuild({ ...b, id: crypto.randomUUID(), at: Date.now() }); flush() }

export const toTask = (r: KidModelRow): KidTask => ({
  bookId: r.book_id, page: r.page, part: r.part || undefined, endPage: r.end_page, name: r.name,
  pos: r.state?.pos, stap3d: r.state?.stap3d, done: r.done || undefined,
})

/** The answer, or an error when it takes too long (a sleeping server just hangs). */
const within = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('te traag')), ms))])

/** Logs out; false = there is progress that could not be sent and would be lost. */
export async function logOut(force = false): Promise<boolean> {
  if (!force) {
    await within(flush(), 6000).catch(() => {})
    if (pendingSaves().length || pendingBuilds().length) return false
  }
  await signOut()
  clearFamilyCache()
  return true
}

/** Children and their lists from the server; stored for when it is not there. */
export async function loadFamily(ms = 8000): Promise<{ kids: Kid[]; rows: KidModelRow[] }> {
  await within(flush(), ms).catch(() => {})
  const [kids, rows] = await within(Promise.all([listKids(), listKidModels()]), ms)
  cacheKids(kids)
  cacheRows(rows)
  return { kids, rows: withPending(rows) }
}
export const familyFromCache = () => {
  const kids = cachedKids()
  return kids && { kids, rows: withPending(cachedRows() ?? []) }
}

/** Booklets from the catalogue that this device does not have yet are added (and fetched when opened). */
export async function ensureBooks(rows: { book_id: string; page: number; part?: number; book_code: string | null }[]): Promise<string[]> {
  const missing: string[] = []
  for (const r of rows) {
    if (r.book_id === OWN_CODE || (buildFor({ bookId: r.book_id, page: r.page, part: r.part })?.m3d && has3D())) continue
    if (await db.books.get(r.book_id)) continue
    const item = CATALOG.find((c) => catalogBookId(c.code) === r.book_id || (r.book_code && c.code === r.book_code))
    if (item) await addFromCatalog(item)
    else missing.push(r.book_id)
  }
  return missing
}

/** Starts child mode for one child with the models on their list. */
export async function startForKid(kid: Kid): Promise<{ started: boolean; missing: number }> {
  const all = await loadFamily(3500).catch(() => familyFromCache())
  if (!all) throw new Error('offline')
  const rows = all.rows.filter((r) => r.kid_id === kid.id)
  const missing = await ensureBooks(rows)
  const usable = rows.filter((r) => !missing.includes(r.book_id))
  if (!usable.length) return { started: false, missing: missing.length }
  setKid({ models: usable.map(toTask), kid: { id: kid.id, name: kid.name, animal: kid.animal }, current: undefined })
  return { started: true, missing: missing.length }
}
