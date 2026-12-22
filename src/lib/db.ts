import Dexie, { type EntityTable } from 'dexie'
import type { Model } from './contents'

export interface Book {
  id: string
  title: string
  /** Set number of the booklet, if known. */
  code?: string
  /** Where the booklet came from; always kept, also for an uploaded copy. */
  sourceUrl?: string
  /** Id in `files` once the PDF is stored on this device. */
  fileId?: string
  size?: number
  pageCount?: number
  /** Bookmark: the page you were on (1-based). */
  lastPage: number
  /** Models read from the contents page; undefined = not looked yet. */
  models?: Model[]
  /** Small picture of the cover, made on this device. */
  cover?: Blob
  addedAt: number
  openedAt?: number
}

export interface StoredFile {
  id: string
  blob: Blob
  type: string
  size: number
  savedAt: number
}

/** Picture of a finished model, cut from the booklet on this device. */
export interface Thumb {
  /** `${bookId}:${page}`, and `:1` for the second model on a page. */
  id: string
  blob?: Blob
}

export type BuildStatus = 'gelukt' | 'tekort'

/** How building a model went, per model (`${bookId}:${page}`, like Thumb). */
export interface Progress {
  id: string
  bookId: string
  page: number
  part?: number
  /** Model name as in the booklet (English), for lists outside the booklet. */
  name: string
  status: BuildStatus
  at: number
}

export const db = new Dexie('knex-bouwbox') as Dexie & {
  books: EntityTable<Book, 'id'>
  files: EntityTable<StoredFile, 'id'>
  thumbs: EntityTable<Thumb, 'id'>
  progress: EntityTable<Progress, 'id'>
}

db.version(1).stores({
  books: 'id, code, openedAt, addedAt',
  files: 'id',
})
db.version(2).stores({
  books: 'id, code, openedAt, addedAt',
  files: 'id',
  thumbs: 'id',
})
db.version(3)
  .stores({
    books: 'id, code, openedAt, addedAt',
    files: 'id',
    thumbs: 'id',
    progress: 'id, bookId, at',
  })
  // Model photos are found better now: make them again.
  .upgrade((tx) => tx.table('thumbs').clear())
// Photos without the English and French texts: make them again.
db.version(4).stores({}).upgrade((tx) => tx.table('thumbs').clear())

export const thumbId = (bookId: string, page: number, part = 0) => `${bookId}:${page}${part ? ':' + part : ''}`

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export async function saveFile(blob: Blob): Promise<string> {
  const id = 'f-' + newId()
  await db.files.put({ id, blob, type: blob.type || 'application/pdf', size: blob.size, savedAt: Date.now() })
  return id
}

/** Removes the stored PDF but keeps the booklet, its bookmark and models. */
export async function forgetFile(book: Book) {
  await db.transaction('rw', db.books, db.files, async () => {
    if (book.fileId) await db.files.delete(book.fileId)
    await db.books.update(book.id, { fileId: undefined, size: undefined })
  })
}

export async function deleteBook(book: Book) {
  await db.transaction('rw', [db.books, db.files, db.thumbs, db.progress], async () => {
    if (book.fileId) await db.files.delete(book.fileId)
    await db.thumbs.where('id').startsWith(book.id + ':').delete()
    await db.progress.where('bookId').equals(book.id).delete()
    await db.books.delete(book.id)
  })
}

/** Ask the browser not to clear our data when space runs low. */
export async function askPersistent(): Promise<boolean | undefined> {
  try {
    if (!navigator.storage?.persist) return undefined
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return undefined
  }
}

export async function setProgress(bookId: string, page: number, name: string, status: BuildStatus | undefined, part = 0) {
  const id = thumbId(bookId, page, part)
  if (!status) await db.progress.delete(id)
  else await db.progress.put({ id, bookId, page, part: part || undefined, name, status, at: Date.now() })
}
