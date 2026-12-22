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

/**
 * Photo of the finished model without the printed name and warnings around it:
 * texts are painted over in the colour next to them, then empty edges are cut off.
 */
export async function renderPhoto(doc: PDFDocumentProxy, n: number, box: Box, width = 640): Promise<Blob | undefined> {
  const page = await doc.getPage(n)
  const scale = width / box.w
  const viewport = page.getViewport({ scale, offsetX: -box.x * scale, offsetY: -box.y * scale })
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.round(box.w * scale)), h = (canvas.height = Math.round(box.h * scale))
  await page.render({ canvas, viewport }).promise
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  // The frame around the photo.
  const edge = Math.round(w * 0.022)
  const at = (x: number, y: number) => ctx.getImageData(Math.min(w - 1, Math.max(0, Math.round(x))), Math.min(h - 1, Math.max(0, Math.round(y))), 1, 1).data
  const { texts } = await readLayout(page as never, pdfjs.OPS as unknown as Record<string, number>)
  for (const t of texts) {
    const x = (t.x - box.x) * scale, y = (t.y - box.y) * scale, size = t.size * scale
    if (x < 0 || y < 0 || x > w || y > h) continue
    const [r, g, b] = at(x - size * 0.25, y - size * 0.3), other = at(x + t.w * scale + size * 0.25, y - size * 0.3)
    // Different left and right: printed on the photo itself.
    if (Math.abs(r - other[0]) + Math.abs(g - other[1]) + Math.abs(b - other[2]) > 60) continue
    ctx.fillStyle = `rgb(${r} ${g} ${b})`
    ctx.fillRect(x - size * 0.12, y - size * 0.95, t.w * scale + size * 0.24, size * 1.3)
  }
  const px = ctx.getImageData(0, 0, w, h).data
  const white = (x: number, y: number) => { const i = (y * w + x) * 4; return Math.min(px[i], px[i + 1], px[i + 2]) > 236 }
  // Inside the coloured frame: from the inside outwards until a line without white (it is always near the edge).
  const range = (n: number, m: number, is: (a: number, b: number) => boolean): [number, number] => {
    // Look at the middle part only: outside the frame the page can be light too.
    const open = (a: number) => { for (let b = Math.round(m * 0.08), c = 0; b < m * 0.9; b += 3) if (is(a, b) && ++c > 3) return true; return false }

    let first = Math.round(n * 0.2), last = Math.round(n * 0.8)
    while (first > 0 && open(first - 1)) first--
    while (last < n - 1 && open(last + 1)) last++
    return [first, last]
  }
  let [fx0, fx1] = range(w, h, white), [fy0, fy1] = range(h, w, (y, x) => white(x, y))
  let light = 0
  for (let i = 0; i < px.length; i += 400) if (Math.min(px[i], px[i + 1], px[i + 2]) > 236) light++
  // A photo on a coloured background: leave it whole.
  if (light / (px.length / 400) < 0.3) { fx0 = edge; fx1 = w - edge; fy0 = edge; fy1 = h - edge }
  else { const inside = Math.round(w * 0.015); fx0 += inside; fx1 -= inside; fy0 += inside; fy1 -= inside }
  let x0 = w, y0 = h, x1 = 0, y1 = 0
  for (let y = fy0; y < fy1; y += 2) for (let x = fx0; x < fx1; x += 2) {
    if (white(x, y)) continue
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  if (x1 - x0 < w * 0.2 || y1 - y0 < h * 0.2) { x0 = fx0; y0 = fy0; x1 = fx1; y1 = fy1 }
  const pad = Math.round(w * 0.02)
  x0 = Math.max(fx0, x0 - pad); y0 = Math.max(fy0, y0 - pad); x1 = Math.min(fx1, x1 + pad); y1 = Math.min(fy1, y1 + pad)
  const out = document.createElement('canvas')
  out.width = x1 - x0
  out.height = y1 - y0
  out.getContext('2d')!.drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return new Promise((resolve) => out.toBlob((b) => resolve(b ?? undefined), 'image/jpeg', 0.86))
}
