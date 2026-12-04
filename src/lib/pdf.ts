// pdf.js setup. The legacy build also runs on older iPads.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { findOffset, parseContents, toLines, toModels, type Model } from './contents'
import { readLayout } from './layout'
import { findPanels, type Box, type Panel } from './panels'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const res = (dir: string) => new URL(`pdfjs/${dir}/`, document.baseURI).href

export type { PDFDocumentProxy }

export async function openPdf(blob: Blob): Promise<PDFDocumentProxy> {
  const data = new Uint8Array(await blob.arrayBuffer())
  return pdfjs.getDocument({
    data,
    standardFontDataUrl: res('standard_fonts'),
    wasmUrl: res('wasm'),
    iccUrl: res('iccs'),
  }).promise
}

async function pageLines(doc: PDFDocumentProxy, n: number): Promise<string[]> {
  const page = await doc.getPage(n)
  const tc = await page.getTextContent()
  const items = tc.items.flatMap((it) =>
    'str' in it ? [{ str: it.str, x: it.transform[4] as number, y: it.transform[5] as number, w: it.width }] : [])
  return toLines(items)
}

/** Looks for a contents page in the first pages and turns it into models. */
export async function readModels(doc: PDFDocumentProxy): Promise<Model[]> {
  const n = doc.numPages
  for (let p = 1; p <= Math.min(5, n); p++) {
    const entries = parseContents(await pageLines(doc, p))
    if (entries.length < 2) continue
    const texts = new Map<number, string>()
    for (const e of entries.slice(0, 6)) {
      for (const d of [-2, -1, 0, 1, 2]) {
        const q = e.page + d
        if (q >= 1 && q <= n && q !== p && !texts.has(q)) texts.set(q, (await pageLines(doc, q)).join(' '))
      }
    }
    const offset = findOffset(entries, (q) => texts.get(q))
    return toModels(entries, n, offset)
  }
  return []
}

const panelCache = new WeakMap<PDFDocumentProxy, Map<number, Promise<Panel[] | null>>>()

/** The building steps on a page, in order; null = show the whole page. Cached per document. */
export function pagePanels(doc: PDFDocumentProxy, n: number): Promise<Panel[] | null> {
  let m = panelCache.get(doc)
  if (!m) { m = new Map(); panelCache.set(doc, m) }
  let p = m.get(n)
  if (!p) {
    p = (async () => {
      try {
        const page = await doc.getPage(n)
        const l = await readLayout(page as never, pdfjs.OPS as unknown as Record<string, number>)
        return findPanels(l.size, l.images, l.texts, n)
      } catch {
        return null
      }
    })()
    m.set(n, p)
  }
  return p
}

/** Renders part of a page (for example the model photo) to a JPEG. */
export async function renderCrop(doc: PDFDocumentProxy, n: number, box: Box, width = 360): Promise<Blob | undefined> {
  const page = await doc.getPage(n)
  const scale = width / box.w
  const viewport = page.getViewport({ scale, offsetX: -box.x * scale, offsetY: -box.y * scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.w * scale)
  canvas.height = Math.round(box.h * scale)
  await page.render({ canvas, viewport }).promise
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? undefined), 'image/jpeg', 0.82))
}
