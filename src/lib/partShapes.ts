// The real shape of K'NEX parts, used by the 3D view and by the small pictures
// in the parts list. Units: 1 = classic green rod, centre to centre (about 68 mm).
// Plain geometry, no three.js, so it can be unit-tested.

export type Size = 'groot' | 'klein'
export type Pt = [number, number]

/** Classic (groot) and thin Imagine (klein) parts. */
export const DIMS = {
  // rod: radius of a rod; R: outer radius of a flat connector; tip: where a
  // rod's tip sits, from the connector's centre; hole: centre hole; t: thickness.
  groot: { rod: 0.045, R: 0.26, tip: 0.14, hole: 0.05, t: 0.1 },
  klein: { rod: 0.033, R: 0.19, tip: 0.1, hole: 0.037, t: 0.075 },
} as const

/** The channel a rod clicks into is a little wider than the rod. */
export const channelHalf = (size: Size) => DIMS[size].rod + 0.005

const arc = (out: Pt[], cx: number, cy: number, r: number, a0: number, a1: number, n: number) => {
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
}

/**
 * Outline of a flat connector seen from the front, counter-clockwise: a fan
 * (or a full disc) with a rounded channel for every slot. Slot angles in degrees,
 * 0 = +x, 90 = +y. Partial connectors get a rounded back around the centre.
 */
export function connectorOutline(slotsDeg: readonly number[], size: Size): Pt[] {
  const { R, tip } = DIMS[size]
  const w = channelHalf(size)
  const a = [...slotsDeg].map((d) => (d * Math.PI) / 180).sort((x, y) => x - y)
  // The mouth is a little narrower: two small nubs that grip the rod's groove.
  const wm = w * 0.86
  const d = Math.asin(wm / R)
  const full = a.length >= 8
  const pts: Pt[] = []
  const channel = (s: number) => {
    const c = Math.cos(s), n = Math.sin(s)
    const px = -n, py = c // perpendicular, pointing counter-clockwise
    const at = (r: number, side: number): Pt => [c * r + px * side, n * r + py * side]
    const mouth = R * Math.cos(d)
    pts.push(at(mouth, -wm), at(R - 0.03, -wm), at(R - 0.048, -w))
    // Rounded bottom, facing the centre.
    arc(pts, c * tip, n * tip, w, s - Math.PI / 2, s - (3 * Math.PI) / 2, 10)
    pts.push(at(R - 0.048, w), at(R - 0.03, wm), at(mouth, wm))
  }
  const lobe = (from: number, to: number) => {
    const n = Math.max(2, Math.ceil(((to - from) * 180) / Math.PI / 4))
    arc(pts, 0, 0, R, from, to, n)
  }
  if (full) {
    a.forEach((s, i) => {
      channel(s)
      const next = i + 1 < a.length ? a[i + 1] : a[0] + 2 * Math.PI
      lobe(s + d, next - d)
    })
    pts.pop() // the last lobe ends where the first channel starts
    return pts
  }
  const e = (20 * Math.PI) / 180
  const start = a[0] - e, end = a[a.length - 1] + e
  const Rb = DIMS[size].tip + w + 0.035
  lobe(start, a[0] - d)
  a.forEach((s, i) => {
    channel(s)
    lobe(s + d, i + 1 < a.length ? a[i + 1] - d : end)
  })
  // The rounded back around the centre.
  const back0 = end + (25 * Math.PI) / 180
  const back1 = start - (25 * Math.PI) / 180 + 2 * Math.PI
  if (back1 > back0) arc(pts, 0, 0, Rb, back0, back1, Math.max(4, Math.ceil(((back1 - back0) * 180) / Math.PI / 6)))
  return pts
}

/** The centre hole, clockwise (as a hole should be). */
export function holeOutline(size: Size, n = 20): Pt[] {
  const r = DIMS[size].hole
  return Array.from({ length: n }, (_, i) => {
    const a = (-2 * Math.PI * i) / n
    return [r * Math.cos(a), r * Math.sin(a)] as Pt
  })
}

/**
 * Side profile of a rod (radius along its length), for a lathe: a rounded tip,
 * the groove the connector clips into and a collar, at both ends.
 */
export function rodProfile(length: number, size: Size): Pt[] {
  const r = DIMS[size].rod
  const k = size === 'groot' ? 1 : 0.72
  const end: Pt[] = [
    [0, 0], [r * 0.55, 0.004 * k], [r * 0.85, 0.011 * k], [r, 0.022 * k], // dome
    [r, 0.085 * k], [r * 0.7, 0.09 * k], [r * 0.7, 0.108 * k], [r, 0.113 * k], // groove
    [r, 0.122 * k], [r * 1.13, 0.127 * k], [r * 1.13, 0.14 * k], [r * 0.97, 0.146 * k], // collar
  ]
  const cut = Math.min(1, length / 2 / (0.146 * k)) // very short rods: squeeze the ends
  const a = end.map(([x, y]) => [x, y * cut] as Pt)
  const b = [...a].reverse().map(([x, y]) => [x, length - y] as Pt)
  return [...a, ...b]
}

/** True if no two edges of the closed polygon cross. */
export function isSimple(poly: Pt[]): boolean {
  const n = poly.length
  const cross = (o: Pt, p: Pt, q: Pt) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const c = poly[j], d = poly[(j + 1) % n]
      const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d)
      if (((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12))) return false
    }
  }
  return true
}

/** Signed area, positive = counter-clockwise. */
export const area = (poly: Pt[]) => poly.reduce((s, p, i) => {
  const q = poly[(i + 1) % poly.length]
  return s + p[0] * q[1] - q[0] * p[1]
}, 0) / 2

/** SVG path for a polygon (y flipped, so +y is up on screen). */
export const svgPath = (poly: Pt[], scale: number) =>
  'M' + poly.map(([x, y]) => `${(x * scale).toFixed(2)} ${(-y * scale).toFixed(2)}`).join('L') + 'Z'
