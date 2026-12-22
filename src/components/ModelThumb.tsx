import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, thumbId } from '../lib/db'
import { pagePanels, renderPhoto, type PDFDocumentProxy } from '../lib/pdf'
import { buildFor, picture3d } from '../data/builds'

// One picture at a time, so a long model list does not freeze a phone.
let queue: Promise<unknown> = Promise.resolve()

/**
 * Makes (once) and stores the photo of a finished model: the framed picture on its
 * first page, or else the photo of the finished model after its last step.
 */
export function ensureThumb(doc: PDFDocumentProxy, bookId: string, page: number, endPage = page): Promise<void> {
  const id = thumbId(bookId, page)
  const job = queue.then(async () => {
    if (await db.thumbs.get(id)) return
    let at = page
    let photo = (await pagePanels(doc, page))?.find((p) => p.hero)
    for (let p = page + 1; !photo && p <= Math.min(endPage, page + 6, doc.numPages); p++) {
      const found = (await pagePanels(doc, p))?.find((x) => x.hero || x.final)
      if (found) { photo = found; at = p }
    }
    const pg = await doc.getPage(at)
    const v = pg.getViewport({ scale: 1 })
    const box = photo?.box ?? { x: 0, y: 0, w: v.width, h: v.height }
    const blob = await renderPhoto(doc, at, box, 640)
    await db.thumbs.put({ id, blob })
  }).catch(() => {})
  queue = job
  return job
}

export function ModelThumb({ bookId, page, endPage, doc, className = 'mthumb', fallback }: { bookId: string; page: number; endPage?: number; doc?: PDFDocumentProxy; className?: string; fallback?: React.ReactNode }) {
  // undefined while reading, null when there is no photo yet.
  const thumb = useLiveQuery(() => db.thumbs.get(thumbId(bookId, page)).then((t) => t ?? null), [bookId, page])
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (thumb === null && doc) ensureThumb(doc, bookId, page, endPage)
  }, [thumb, doc, bookId, page, endPage])
  useEffect(() => {
    if (!thumb?.blob) { setUrl(undefined); return }
    const u = URL.createObjectURL(thumb.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [thumb?.blob])
  return <div className={className}>{url ? <img src={url} alt="" draggable={false} /> : thumb === undefined ? null : (fallback ?? <span className="emoji-pic" aria-hidden="true">{buildFor({ bookId, page })?.emoji ?? '🧩'}</span>)}</div>
}

/** Picture of a model: from our own 3D version when there is one, else the photo in the booklet. */
export function ModelPicture({ model, doc, className = 'mthumb', fallback }: {
  model: { bookId: string; page: number; endPage?: number; part?: number }; doc?: PDFDocumentProxy; className?: string; fallback?: React.ReactNode
}) {
  const b = buildFor(model)
  if (b?.m3d) return <div className={className + ' pic3d'}><img src={picture3d(b.m3d)} alt="" draggable={false} loading="lazy" /></div>
  return <ModelThumb bookId={model.bookId} page={model.page} endPage={model.endPage} doc={doc} className={className} fallback={fallback} />
}
