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
  /** The photo of the finished model, after its last step. */
  final?: boolean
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
const DASH = /^[-–]$/

/** A label like "1 - 7" under a picture of the model so far. */
export interface RangeLabel { lo: PageText; hi: PageText }

/** Finds "a - b" labels: a number, a dash and a number on one line, close together. */
export function rangeLabels(texts: PageText[]): RangeLabel[] {
  const digits = texts.filter((t) => DIGITS.test(t.str.trim()))
  const out: RangeLabel[] = []
  for (const d of texts.filter((t) => DASH.test(t.str.trim()))) {
    const line = (t: PageText) => Math.abs(t.y - d.y) < 6
    const lo = digits
      .filter((t) => line(t) && t.x + t.w <= d.x + 2 && d.x - (t.x + t.w) < 20)
      .sort((a, b) => b.x - a.x)[0]
    const hi = digits
      .filter((t) => line(t) && t.x >= d.x + d.w - 2 && t.x - (d.x + d.w) < 20)
      .sort((a, b) => a.x - b.x)[0]
    if (lo && hi && Number(lo.str) < Number(hi.str)) out.push({ lo, hi })
  }
  // Also "1-5" as one piece of text.
  for (const t of texts) {
    const m = /^(\d{1,2})\s*[-–]\s*(\d{1,2})$/.exec(t.str.trim())
    if (m && Number(m[1]) < Number(m[2])) out.push({ lo: { ...t, str: m[1] }, hi: { ...t, str: m[2], x: t.x + t.w } })
  }
  return out
}

/**
 * Step numbers: whole numbers in the most common "big" size on the page.
 * Leaves out the page number, "1 - 7" labels and multipliers like "x2".
 */
export function stepNumbers(texts: PageText[], page: { w: number; h: number }, pageNumber?: number): PageText[] {
  const inLabel = new Set(rangeLabels(texts).flatMap((r) => [r.lo, r.hi]))
  const isMultiplier = (t: PageText) =>
    texts.some((o) => /^x$/i.test(o.str.trim()) && Math.abs(o.y - t.y) < t.size && t.x - (o.x + o.w) < 8 && t.x >= o.x)
  const nearEdge = (t: PageText) => t.y < 40 || t.y > page.h - 40
  const candidates = texts.filter((t) => {
    if (!DIGITS.test(t.str.trim()) || t.size < 11 || t.size > 26) return false
    if (inLabel.has(t) || isMultiplier(t)) return false
    if (pageNumber !== undefined && Number(t.str) === pageNumber && nearEdge(t)) return false
    return true
  })
  // Some booklets draw each number twice (outline + fill): count each position once.
  const unique: PageText[] = []
  for (const t of candidates) {
    if (!unique.some((u) => u.str.trim() === t.str.trim() && Math.abs(u.x - t.x) < 4 && Math.abs(u.y - t.y) < 4)) unique.push(t)
  }
  // Step numbers are the biggest numbers on the page (sizes differ a little);
  // part counts are clearly smaller.
  const max = Math.max(0, ...unique.map((t) => t.size))
  return unique.filter((t) => t.size >= 0.85 * max)
}

/** The last step a result picture shows, from the "1 - 7" label near it. */
function resultOf(box: Box, labels: RangeLabel[]): number | undefined {
  let best: number | undefined
  for (const r of labels) {
    if (dist(box, r.lo.x, r.lo.y) < 24 || dist(box, r.hi.x, r.hi.y) < 24) best = Math.max(best ?? 0, Number(r.hi.str))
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
  // A parts list or an index has many numbers that are not consecutive steps.
  const all = [...new Set(kept.flatMap((c) => c.steps))]
  if (all.length > 10 || Math.max(...all) - Math.min(...all) > 3 * all.length) return null

  const labels = rangeLabels(texts)
  // A model photo on a page whose steps do not start at 1 shows the finished
  // model at the end of the building steps (some booklets repeat it there).
  const first = Math.min(...kept.flatMap((c) => c.steps))
  const final = first > 1
  // Building order: model photo first, then by step number; a result picture
  // ("1 - 7") comes right after its last step; anything else in reading order.
  const order = (c: (typeof kept)[number], i: number): number => {
    if (c.hero) return final ? 10000 : -1
    if (c.steps.length) return Math.min(...c.steps)
    const r = resultOf(c.box, labels)
    if (r !== undefined) return r + 0.5
    return 1000 + i
  }
  const reading = [...kept].sort((a, b) => (Math.abs(a.box.y - b.box.y) > 40 ? a.box.y - b.box.y : a.box.x - b.box.x))
  return reading
    .map((c, i) => ({ c, k: order(c, i) }))
    .sort((a, b) => a.k - b.k)
    .map(({ c }) => ({
      box: pad(c.box, 8, page),
      steps: [...new Set(c.steps)].sort((a, b) => a - b),
      hero: (c.hero && !final) || undefined,
      final: (c.hero && final) || undefined,
    }))
}
