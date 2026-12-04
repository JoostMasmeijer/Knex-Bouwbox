import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, thumbId } from '../lib/db'
import { pagePanels, renderCrop, type PDFDocumentProxy } from '../lib/pdf'
import { Logo } from './Logo'

// One picture at a time, so a long model list does not freeze a phone.
let queue: Promise<unknown> = Promise.resolve()

/** Makes (once) and stores the photo of a finished model: the framed picture on its first page. */
export function ensureThumb(doc: PDFDocumentProxy, bookId: string, page: number): Promise<void> {
  const id = thumbId(bookId, page)
  const job = queue.then(async () => {
    if (await db.thumbs.get(id)) return
    const panels = await pagePanels(doc, page)
    const hero = panels?.find((p) => p.hero)
    const pg = await doc.getPage(page)
    const v = pg.getViewport({ scale: 1 })
    const box = hero?.box ?? { x: 0, y: 0, w: v.width, h: v.height }
    const blob = await renderCrop(doc, page, box, 400)
    await db.thumbs.put({ id, blob })
  }).catch(() => {})
  queue = job
  return job
}

export function ModelThumb({ bookId, page, doc, className = 'mthumb' }: { bookId: string; page: number; doc?: PDFDocumentProxy; className?: string }) {
  const thumb = useLiveQuery(() => db.thumbs.get(thumbId(bookId, page)), [bookId, page])
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (thumb === undefined && doc) ensureThumb(doc, bookId, page)
  }, [thumb, doc, bookId, page])
  useEffect(() => {
    if (!thumb?.blob) { setUrl(undefined); return }
    const u = URL.createObjectURL(thumb.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [thumb?.blob])
  return <div className={className}>{url ? <img src={url} alt="" draggable={false} /> : <Logo size={40} />}</div>
}
