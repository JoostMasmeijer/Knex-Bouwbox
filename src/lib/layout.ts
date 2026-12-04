// Reads where the pictures and texts are on a pdf.js page. Kept free of the
// pdf.js import itself (the caller passes OPS), so scripts can reuse it.
import type { Box, PageText } from './panels'

type Matrix = [number, number, number, number, number, number]
const mul = (a: Matrix, b: number[]): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
]

interface PdfPage {
  view: number[]
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[][] }>
  getTextContent(): Promise<{ items: unknown[] }>
}

export interface PageLayout { size: { w: number; h: number }; images: Box[]; texts: PageText[] }

export async function readLayout(page: PdfPage, OPS: Record<string, number>): Promise<PageLayout> {
  const [x0, y0, x1, y1] = page.view
  const size = { w: x1 - x0, h: y1 - y0 }
  // PDF y grows upwards; we use top-left coordinates.
  const toBox = (m: Matrix): Box => {
    const xs = [m[4], m[0] + m[4], m[2] + m[4], m[0] + m[2] + m[4]]
    const ys = [m[5], m[1] + m[5], m[3] + m[5], m[1] + m[3] + m[5]]
    const left = Math.min(...xs) - x0
    const top = y1 - Math.max(...ys)
    return { x: left, y: top, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  }

  const images: Box[] = []
  const ops = await page.getOperatorList()
  let ctm: Matrix = [1, 0, 0, 1, 0, 0]
  const stack: Matrix[] = []
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]
    const args = ops.argsArray[i] as unknown[]
    if (fn === OPS.save) stack.push(ctm)
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm
    else if (fn === OPS.transform) ctm = mul(ctm, args as number[])
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm)
      const m = args?.[0] as number[] | null
      if (m && m.length === 6) ctm = mul(ctm, m)
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageXObjectRepeat) {
      images.push(toBox(ctm))
    }
  }

  const tc = await page.getTextContent()
  const texts: PageText[] = []
  for (const it of tc.items as { str?: string; transform?: number[]; width?: number }[]) {
    if (!it.str || !it.transform || !it.str.trim()) continue
    const t = it.transform
    texts.push({ str: it.str, x: t[4] - x0, y: y1 - t[5], size: Math.hypot(t[0], t[1]), w: it.width ?? 0 })
  }
  return { size, images, texts }
}
