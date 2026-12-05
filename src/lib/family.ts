import { CATALOG } from '../data/catalog'
import { addFromCatalog, catalogBookId } from './books'
import { listKidModels, saveKidModel, type Kid, type KidModelRow } from './cloud'
import { db } from './db'
import { setKid, setKidModelSync, type KidTask } from './settings'

// Glue between the family data in Supabase and child mode on this device.

// Child mode saves its place in the family's list.
setKidModelSync((kidId, m) => saveKidModel(kidId, m.bookId, m.page, !!m.done, { pos: m.pos, step3d: m.step3d }))

export const toTask = (r: KidModelRow): KidTask => ({
  bookId: r.book_id, page: r.page, endPage: r.end_page, name: r.name,
  pos: r.state?.pos, step3d: r.state?.step3d, done: r.done || undefined,
})

/** Booklets from the catalogue that this device does not have yet are added (and fetched when opened). */
export async function ensureBooks(rows: { book_id: string; book_code: string | null }[]): Promise<string[]> {
  const missing: string[] = []
  for (const r of rows) {
    if (await db.books.get(r.book_id)) continue
    const item = CATALOG.find((c) => catalogBookId(c.code) === r.book_id || (r.book_code && c.code === r.book_code))
    if (item) await addFromCatalog(item)
    else missing.push(r.book_id)
  }
  return missing
}

/** Starts child mode for one child with the models on their list. */
export async function startForKid(kid: Kid): Promise<{ started: boolean; missing: number }> {
  const rows = await listKidModels(kid.id)
  const missing = await ensureBooks(rows)
  const usable = rows.filter((r) => !missing.includes(r.book_id))
  if (!usable.length) return { started: false, missing: missing.length }
  const models = usable.map(toTask)
  setKid({ models, kid: { id: kid.id, name: kid.name, animal: kid.animal }, current: models.length === 1 ? 0 : undefined })
  return { started: true, missing: missing.length }
}
