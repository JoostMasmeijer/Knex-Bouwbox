import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { attachFile, getPdfBlob } from './books'
import { db, type Book } from './db'
import { BookletDownloadError, downloadMessage } from './download'
import { enrich } from './enrich'
import { openPdf, type PDFDocumentProxy } from './pdf'

export type Phase =
  | { kind: 'loading' }
  | { kind: 'downloading'; progress: number }
  | { kind: 'error'; message: string }
  | { kind: 'ready' }

/** Loads a booklet: from this device, or fetched once from its source and stored. */
export function useBookDoc(id: string) {
  const book = useLiveQuery(() => db.books.get(id).then((b) => b ?? null), [id])
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [doc, setDoc] = useState<PDFDocumentProxy>()
  const [attempt, setAttempt] = useState(0)
  const hasBook = !!book

  useEffect(() => {
    if (!hasBook) return
    const ctrl = new AbortController()
    ;(async () => {
      try {
        const fresh = await db.books.get(id)
        if (!fresh || ctrl.signal.aborted) return
        setPhase(fresh.fileId ? { kind: 'loading' } : { kind: 'downloading', progress: 0 })
        const blob = await getPdfBlob(fresh, (p) => setPhase({ kind: 'downloading', progress: p }), ctrl.signal)
        if (ctrl.signal.aborted) return
        setPhase({ kind: 'loading' })
        const opened = await openPdf(blob)
        if (ctrl.signal.aborted) { opened.loadingTask.destroy(); return }
        setDoc(opened)
        setPhase({ kind: 'ready' })
        enrich((await db.books.get(id)) ?? fresh, opened)
      } catch (e) {
        if ((e as Error).name === 'AbortError' || ctrl.signal.aborted) return
        const message = e instanceof BookletDownloadError
          ? downloadMessage[e.kind]
          : (e as Error).message === 'no-source'
            ? 'Dit boekje is niet op dit apparaat bewaard.'
            : 'Dit boekje kan niet geopend worden. Is het wel een PDF?'
        setPhase({ kind: 'error', message })
      }
    })()
    return () => ctrl.abort()
  }, [id, hasBook, attempt])

  useEffect(() => () => { doc?.loadingTask.destroy() }, [doc])

  return {
    book: book as Book | null | undefined,
    phase,
    doc,
    retry: () => setAttempt((a) => a + 1),
    attach: async (f: File) => { if (book) { await attachFile(book, f); setAttempt((a) => a + 1) } },
  }
}
