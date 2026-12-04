// Finds the building steps on a booklet page, so the reader can show them one
// at a time ("step by step") instead of the whole page. Plain TypeScript, no pdf.js.
//
// K'NEX booklets place every step (or group of steps) in its own picture, with a
// big step number next to it, and the finished model in a framed photo next to
// the model's name. We use the positions of the pictures and the numbers.
// All coordinates are in PDF points with the origin at the TOP-left of the page.

export interface Box { x: number; y: number; w: number; h: number }
export interface PageText { str: string; x: number; y: number; size: number; w: number }

export interface Panel {
  box: Box
  /** Step numbers shown in this panel (may be empty for a "result" picture). */
  steps: number[]
  /** The photo of the finished model, at the start of a model. */
  hero?: boolean
}

const area = (b: Box) => b.w * b.h
const right = (b: Box) => b.x + b.w
const bottom = (b: Box) => b.y + b.h

export function union(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(right(a), right(b)) - x, h: Math.max(bottom(a), bottom(b)) - y }
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(right(a), right(b)) - Math.max(a.x, b.x)
  const h = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** Distance from a point to a box (0 inside). */
function dist(b: Box, px: number, py: number): number {
  const dx = Math.max(b.x - px, 0, px - right(b))
  const dy = Math.max(b.y - py, 0, py - bottom(b))
  return Math.hypot(dx, dy)
}

function pad(b: Box, p: number, page: { w: number; h: number }): Box {
  const x = Math.max(0, b.x - p)
  const y = Math.max(0, b.y - p)
  return { x, y, w: Math.min(page.w, right(b) + p) - x, h: Math.min(page.h, bottom(b) + p) - y }
}

/** Merges pictures that overlap a lot (a photo and its frame, for example). */
export function mergeBoxes(boxes: Box[], minShare = 0.3): Box[] {
  let list = [...boxes]
  for (let changed = true; changed;) {
    changed = false
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (overlap(list[i], list[j]) > minShare * Math.min(area(list[i]), area(list[j]))) {
          list[i] = union(list[i], list[j])
          list.splice(j, 1)
          changed = true
          break outer
        }
      }
    }
  }
  return list
}

const DIGITS = /^\d{1,2}$/

/**
 * Step numbers: whole numbers in the most common "big" size on the page.
 * Leaves out the page number, part counts (small) and multipliers like "x2".
 */
export function stepNumbers(texts: PageText[], page: { w: number; h: number }, pageNumber?: number): PageText[] {
  const isMultiplier = (t: PageText) =>
    texts.some((o) => /^x$/i.test(o.str.trim()) && Math.abs(o.y - t.y) < t.size && t.x - (o.x + o.w) < 8 && t.x >= o.x)
  const nearEdge = (t: PageText) => t.y < 40 || t.y > page.h - 40
  const candidates = texts.filter((t) => {
    if (!DIGITS.test(t.str.trim()) || t.size < 11 || t.size > 26) return false
    if (isMultiplier(t)) return false
    if (pageNumber !== undefined && Number(t.str) === pageNumber && nearEdge(t)) return false
    return true
  })
  // Some booklets draw each number twice (outline + fill): count each position once.
  const unique: PageText[] = []
  for (const t of candidates) {
    if (!unique.some((u) => u.str.trim() === t.str.trim() && Math.abs(u.x - t.x) < 4 && Math.abs(u.y - t.y) < 4)) unique.push(t)
  }
  const bySize = new Map<number, PageText[]>()
  for (const t of unique) {
    const k = Math.round(t.size * 2) / 2
    bySize.set(k, [...(bySize.get(k) ?? []), t])
  }
  let best: PageText[] = []
  for (const [size, list] of bySize) {
    const bestSize = best.length ? Math.round(best[0].size * 2) / 2 : 0
    if (list.length > best.length || (list.length === best.length && size > bestSize)) best = list
  }
  return best
}

/** "1 - 7" under a result picture: the last step it shows. */
function resultOf(box: Box, texts: PageText[]): number | undefined {
  const small = texts.filter((t) => DIGITS.test(t.str.trim()) && t.size < 11 && dist(box, t.x, t.y) < 24)
  const dash = texts.filter((t) => /^[-–]$/.test(t.str.trim()) && dist(box, t.x, t.y) < 24)
  let best: number | undefined
  for (const d of dash) {
    const after = small.filter((t) => Math.abs(t.y - d.y) < 6 && t.x > d.x && t.x - d.x < 30)
    for (const a of after) best = Math.max(best ?? 0, Number(a.str))
  }
  return best
}

/**
 * Splits a page into panels in building order. Returns null when the page does not
 * look like a building page (no pictures, or too many to be useful); the reader then
 * shows the whole page.
 */
export function findPanels(page: { w: number; h: number }, images: Box[], texts: PageText[], pageNumber?: number): Panel[] | null {
  const pageArea = page.w * page.h
  const pics = images.filter((b) => b.w >= 30 && b.h >= 30 && area(b) < 0.85 * pageArea)
  if (!pics.length) return null

  // The model photo: the framed picture next to the largest words on the page (the
  // model name). Found before merging, because it often overlaps the first step.
  const words = texts.filter((t) => /\p{L}{3,}/u.test(t.str) && t.size >= 16)
  const titleSize = Math.max(0, ...words.map((t) => t.size))
  const title = words.filter((t) => t.size === titleSize)
  let hero: Box | undefined
  let rest = pics
  if (title.length) {
    const near = pics
      .filter((b) => area(b) < 0.35 * pageArea)
      .map((b) => ({ b, d: Math.min(...title.map((t) => dist(b, t.x, t.y))) }))
      .filter((x) => x.d < 60)
      .sort((a, b) => a.d - b.d)[0]
    if (near) {
      hero = near.b
      // Pictures that lie mostly inside the photo frame belong to it.
      const inside = (b: Box) => overlap(b, near.b) > 0.6 * area(b)
      for (const b of pics) if (b !== near.b && inside(b)) hero = union(hero, b)
      for (const t of title) hero = union(hero, { x: t.x, y: t.y - t.size, w: t.w, h: t.size })
      rest = pics.filter((b) => b !== near.b && !inside(b))
    }
  }

  const clusters = mergeBoxes(rest).map((box) => ({ box, steps: [] as number[], hero: false }))

  // Attach every step number to the nearest picture.
  for (const t of stepNumbers(texts, page, pageNumber)) {
    let bestI = -1
    let bestD = 90
    clusters.forEach((c, i) => {
      const d = dist(c.box, t.x, t.y)
      if (d < bestD) { bestD = d; bestI = i }
    })
    if (bestI >= 0) {
      const c = clusters[bestI]
      c.steps.push(Number(t.str))
      c.box = union(c.box, { x: t.x, y: t.y - t.size, w: Math.max(t.w, t.size * 0.6), h: t.size })
    }
  }
  if (hero) clusters.push({ box: hero, steps: [], hero: true })

  // Drop crumbs: tiny pictures without numbers (part icons, logos).
  const kept = clusters.filter((c) => c.hero || c.steps.length || area(c.box) > 0.015 * pageArea)
  if (!kept.length || kept.length > 12) return null
  if (!kept.some((c) => c.steps.length)) return null

  // Building order: model photo first, then by step number; a result picture
  // ("1 - 7") comes right after its last step; anything else in reading order.
  const order = (c: (typeof kept)[number], i: number): number => {
    if (c.hero) return -1
    if (c.steps.length) return Math.min(...c.steps)
    const r = resultOf(c.box, texts)
    if (r !== undefined) return r + 0.5
    return 1000 + i
  }
  const reading = [...kept].sort((a, b) => (Math.abs(a.box.y - b.box.y) > 40 ? a.box.y - b.box.y : a.box.x - b.box.x))
  return reading
    .map((c, i) => ({ c, k: order(c, i) }))
    .sort((a, b) => a.k - b.k)
    .map(({ c }) => ({ box: pad(c.box, 8, page), steps: [...new Set(c.steps)].sort((a, b) => a - b), hero: c.hero || undefined }))
}
