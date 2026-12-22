// Real proportions of K'NEX parts, measured from the parts list in booklet
// 12418 (page 2). Unit: 1 = a green rod, connector centre to connector centre.
//
// How it was measured: rods grow by √2 per colour, centre to centre. With the
// printed lengths of two rods (green 62 px, white 118 px) that gives the gap
// between a rod's tip and the connector's centre (tip) and the unit (135 px);
// blue and yellow then come out at 2.00 and 2.82, as they should.

export type Size = 'groot' | 'klein'

export interface Dims {
  /** Radius of a rod. */
  rod: number
  /** Outer radius of a flat connector; two connectors on a green rod nearly touch. */
  R: number
  /** Distance from the connector's centre to the tip of a rod in it. */
  tip: number
  /** Thickness of a connector. */
  t: number
  /** Distance from the centre to a rod that is clicked sideways into a slot. */
  clip: number
  /** Thickness of its walls and prongs. */
  wall: number
}

/** Classic (groot) and thin Imagine (klein) parts. */
export const DIMS: Record<Size, Dims> = {
  groot: { rod: 0.081, R: 0.495, tip: 0.27, clip: 0.36, t: 0.2, wall: 0.036 },
  klein: { rod: 0.051, R: 0.32, tip: 0.152, clip: 0.233, t: 0.13, wall: 0.024 },
}

/** Half the width of a slot: the prongs' centre lines sit this far from its middle. */
export const prongOffset = (s: Size) => DIMS[s].rod + DIMS[s].wall / 2 + 0.002

export interface Bar { x0: number; y0: number; x1: number; y1: number; wall: number }

const turn = (deg: number, x: number, y: number): [number, number] => {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180)
  return [x * c - y * s, x * s + y * c]
}

/**
 * A flat connector as a set of upright walls, seen from the front: around a
 * ring in the middle, every slot has a stop for the rod's tip and two prongs,
 * with spokes in between. The outer walls of a partial connector run on to the
 * middle. A connector with a `notch` (angle) can slide into another one there. Slot angles in degrees, 0 = +x, 90 = +y.
 */
export function connectorWalls(slots: readonly number[], size: Size, notch?: number): { bars: Bar[]; ring?: { inner: number; outer: number } } {
  const { R, tip, rod, wall, t } = DIMS[size]
  const w = prongOffset(size)
  const a0 = tip - wall / 2
  const inner = rod + 0.012, outer = inner + wall
  const has = (a: number) => slots.some((s) => (((s - a) % 360) + 360) % 360 === 0)
  const notched = notch !== undefined
  const bars: Bar[] = []
  const bar = (a: number, x0: number, y0: number, x1: number, y1: number, k = 1) => {
    const [p, q] = [turn(a, x0, y0), turn(a, x1, y1)]
    bars.push({ x0: p[0], y0: p[1], x1: q[0], y1: q[1], wall: wall * k })
  }
  const k = R / DIMS.groot.R
  for (const a of slots) {
    bar(a, a0, -w, a0, w)
    for (const side of [-1, 1]) {
      const edge = !has(a + side * 45)
      const y = side * w
      bar(a, edge && !notched ? 0 : a0, y, R - wall * 0.3, y)
      // The nub that clicks into the rod's groove.
      const inward = side * (w - wall * 0.42)
      bar(a, R - 0.17 * k, inward, R - 0.1 * k, inward, 0.6)
      // Spoke to the corner shared with the next slot (drawn once).
      if (!edge && side > 0) {
        const c = turn(a + 45 / 2, 1, 0)
        const far = Math.hypot(a0, w), near = notched ? wall : inner + wall / 2
        bars.push({ x0: c[0] * near, y0: c[1] * near, x1: c[0] * far, y1: c[1] * far, wall: wall * 0.9 })
      }
    }
  }
  if (notched) {
    // The notch: two walls as far apart as the other connector is thick.
    const gap = notch
    const half = t / 2 + wall / 2
    for (const side of [-1, 1]) {
      bar(gap, 0, side * half, a0 * 0.95, side * half)
      const [x, y] = [a0, -side * w] // inner corner of the neighbouring slot
      const [px, py] = turn(side * 45, x, y)
      if (has(gap + side * 45)) bar(gap, a0 * 0.95, side * half, px, py)
      else {
        // Half connector: a long flat edge that ends in the prong of the opposite slot.
        bar(gap, a0 * 0.95, side * half, R * 0.78, side * half)
        bar(gap, 0, side * half, -a0, side * w)
      }
    }
    bar(gap, 0, -half, 0, half)
    return { bars }
  }
  return { bars, ring: { inner, outer } }
}

export type Pt = [number, number]

/**
 * Side view of a rod's end (radius, distance from the tip), for a lathe: a
 * flange, the neck the connector clicks around, and a collar.
 */
export function rodEnd(size: Size, length: number): Pt[] {
  const r = DIMS[size].rod
  const k = Math.min(r / DIMS.groot.rod, (length * 0.36) / 0.245)
  return ([
    [0, 0], [0.93, 0], [1, 0.008], [1, 0.05], [0.93, 0.06], [0.7, 0.085], [0.66, 0.11], [0.7, 0.135],
    [0.95, 0.16], [1, 0.168], [1, 0.235], [0.95, 0.245], [0, 0.245],
  ] as Pt[]).map(([x, y]) => [x * r, y * k])
}

/** Cross-section of the shaft: round with four long grooves. */
export function rodSection(size: Size, n = 32): Pt[] {
  const r = DIMS[size].rod * 0.97
  return Array.from({ length: n }, (_, i) => {
    const f = i / n
    const q = Math.abs(((f * 4) % 1) - 0.5) * 2 // 0 in a groove, 1 on a rib
    const k = q < 0.3 ? 0.74 : q < 0.5 ? 0.74 + (0.26 * (q - 0.3)) / 0.2 : 1
    return [Math.cos(f * 2 * Math.PI) * r * k, Math.sin(f * 2 * Math.PI) * r * k] as Pt
  })
}

/** Length along the rod of the parts that slide onto one (connectors: their thickness). */
export const AXLE_LENGTH: Record<string, number> = { wiel: 0.2, band: 0.17, 'ring-blauw': 0.07, 'ring-grijs': 0.23, dop: 0.24, 'k-ring': 0.115, 'k-ring-blauw': 0.19, 'k-ring-wit': 0.3, 'k-dop': 0.17 }
