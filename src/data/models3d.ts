import { add, norm, polar, scale, sub, type Connector, type Model3D, type Part, type Rod, type Vec3 } from '../lib/knex3d'
import { PARTS as LIB } from './parts'

// Models rebuilt in 3D from the booklet drawings, by hand. Unit: one short
// (micro) rod from connector centre to connector centre. Lengths follow from
// K'NEX geometry, not from the drawing; validate() checks every model.

const PARTS: Record<string, Part> = {
  'geel-lang': { id: 'geel-lang', kind: 'rod', name: 'lange gele staaf', color: '#f5a623', size: 'groot' },
  'geel-kort': { id: 'geel-kort', kind: 'rod', name: 'korte gele staaf', color: '#f8c537', size: 'klein' },
  'limoen-klem': { id: 'limoen-klem', kind: 'adapter', name: 'groen-geel klemmetje', color: '#c6db2b', size: 'klein' },
  'grijs-hoek': { id: 'grijs-hoek', kind: 'connector', name: 'grijs hoekje', color: '#c9ccc7', size: 'groot', slots: [0, 45] },
  'grijs-ster': { id: 'grijs-ster', kind: 'connector', name: 'grijs sterretje', color: '#d4d6d2', size: 'klein', slots: [0, 45, 90, 135, 180] },
}

const pick = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, PARTS[id]]))

/** Ice Cream Cone (35 Model Ultimate, page 4): a flat ring on two long legs. */
function iceCreamCone(): Model3D {
  const leg = 1 + Math.SQRT2 // the 45° corners only close with this length
  const at = (p: Vec3, a: number, l: number) => add(p, polar(a + 90, l)) // angle from straight up
  const bottom: Vec3 = [0, 0, 0]
  const left = at(bottom, 22.5, leg)
  const c1 = at(left, 22.5, 1)
  const c2 = at(c1, -22.5, 1)
  const c3 = at(c2, -67.5, 1)
  const c4 = at(c3, -112.5, 1)
  const c5 = at(c4, -157.5, 1)
  const right = at(c5, -202.5, 1)
  return {
    id: '12418-ijshoorntje',
    name: 'Ice Cream Cone',
    code: '12418',
    page: 4,
    steps: 2,
    parts: pick('geel-lang', 'geel-kort', 'limoen-klem', 'grijs-hoek', 'grijs-ster'),
    connectors: [
      { id: 'punt', part: 'grijs-hoek', at: bottom, step: 1 },
      { id: 'klemL', part: 'limoen-klem', at: left, step: 1 },
      { id: 'klemR', part: 'limoen-klem', at: right, step: 1 },
      ...[c1, c2, c3, c4, c5].map((p, i) => ({ id: 'ster' + (i + 1), part: 'grijs-ster', at: p, step: 2 })),
    ],
    rods: [
      { id: 'beenL', part: 'geel-lang', from: 'punt', to: 'klemL', step: 1 },
      { id: 'beenR', part: 'geel-lang', from: 'punt', to: 'klemR', step: 1 },
      { id: 'r1', part: 'geel-kort', from: 'klemL', to: 'ster1', step: 2 },
      { id: 'r2', part: 'geel-kort', from: 'ster1', to: 'ster2', step: 2 },
      { id: 'r3', part: 'geel-kort', from: 'ster2', to: 'ster3', step: 2 },
      { id: 'r4', part: 'geel-kort', from: 'ster3', to: 'ster4', step: 2 },
      { id: 'r5', part: 'geel-kort', from: 'ster4', to: 'ster5', step: 2 },
      { id: 'r6', part: 'geel-kort', from: 'ster5', to: 'klemR', step: 2 },
    ],
    note: 'Nagebouwd vanuit de tekening op blz. 4.',
  }
}


// ---- a small building language ----
// c(): a connector at a point. r(): a rod between two connectors (or to a free
// point). out(): a rod from a connector in a direction, as long as its kind.
// on(): a wheel, ring or cap on a rod (axis = the rod's direction).
class Builder {
  connectors: Connector[] = []
  rods: Rod[] = []
  private n = 0
  private at(id: string) {
    const c = this.connectors.find((x) => x.id === id)
    if (!c) throw new Error('unknown connector ' + id)
    return c.at
  }
  c(id: string, part: string, at: Vec3, step: number, extra: Partial<Connector> = {}) {
    this.connectors.push({ id, part, at, step, ...extra })
    return id
  }
  r(part: string, from: string | Vec3, to: string | Vec3, step: number) {
    this.rods.push({ id: `${part}-${++this.n}`, part, from, to, step })
  }
  out(part: string, from: string, dir: Vec3, step: number): Vec3 {
    const end = add(this.at(from), scale(norm(dir), LIB[part].length ?? 1))
    this.r(part, from, end, step)
    return end
  }
  on(id: string, part: string, at: Vec3, axis: Vec3, step: number) {
    this.c(id, part, at, step, { axis })
  }
  model(m: Omit<Model3D, 'parts' | 'connectors' | 'rods'>): Model3D {
    const used = new Set([...this.connectors, ...this.rods].map((x) => x.part))
    return { ...m, parts: Object.fromEntries([...used].map((id) => [id, LIB[id]])), connectors: this.connectors, rods: this.rods }
  }
}

const UP: Vec3 = [0, 1, 0]
const H = Math.SQRT1_2 // half the diagonal of a unit square

/** Fish (35 Model Ultimate, page 4): flat, two rows of green connectors joined by blue rods. */
function fish(): Model3D {
  const b = new Builder()
  const p = (x: number, y: number): Vec3 => [x, y, 0]
  const d = 1 + H // the tail notch: one green rod at 45°
  // Step 1: the body. Top row, bottom row (mirror image), mouth and eye.
  b.c('k1', 'c-groen', p(0, 2), 1); b.c('k2', 'c-groen', p(1, 2), 1); b.c('k3', 'c-groen', p(d, 2 - H), 1)
  b.c('s1', 'c-groen', p(0, 0), 1); b.c('s2', 'c-groen', p(1, 0), 1); b.c('s3', 'c-groen', p(d, H), 1)
  b.c('staartB', 'c-grijs', p(1 + 2 * H, 2), 1); b.c('staartO', 'c-grijs', p(1 + 2 * H, 0), 1)
  b.c('mond', 'c-rood', p(-1, 1), 1)
  for (const [a, z] of [['k1', 'k2'], ['k2', 'k3'], ['k3', 'staartB'], ['s1', 's2'], ['s2', 's3'], ['s3', 'staartO']]) b.r('groen', a, z, 1)
  for (const [a, z] of [['k1', 's1'], ['k2', 's2'], ['staartB', 'staartO']]) b.r('blauw', a, z, 1)
  b.r('wit', 'k1', 'mond', 1); b.r('wit', 'mond', 's1', 1)
  const eye = norm([-1, -1, 0])
  b.on('oog', 'dop', add(p(1, 2), scale(eye, 0.3)), eye, 1)
  // Step 2: the fin, clipped onto the middle and last blue rod.
  b.on('klem', 'klem-limoen', p(1, 1), UP, 2)
  b.c('vin', 'k-lichtgrijs', p(1 + H, 1), 2)
  b.on('klem2', 'klem-oranje', p(1 + 2 * H, 1), UP, 2)
  b.r('i-zwart', 'klem', 'vin', 2); b.r('i-zwart', 'vin', 'klem2', 2)
  return b.model({
    id: '12418-vis', name: 'Fish', code: '12418', page: 4, steps: 2,
    note: 'Nagebouwd vanuit de tekening op blz. 4. Het vinnetje (stap 2) is vereenvoudigd.',
  })
}

/** Rocket Ship (35 Model Ultimate, pages 8–9): a real 3D build around a centre column. */
function rocket(): Model3D {
  const b = new Builder()
  const R2 = Math.SQRT2
  const z0 = 0.35 // the small black star sits on a ring above the base
  // A point at distance r from the centre, height z, in direction deg (0 = right, 90 = front).
  const at = (deg: number, r: number, z: number): Vec3 => {
    const a = (deg * Math.PI) / 180
    return [Math.cos(a) * r, z, Math.sin(a) * r]
  }
  const ribs = [180, 0, 90, 270] // steps 4, 5 and 6 (two at once)
  const fins = [135, 45, 225, 315] // steps 7, 8 and 9 (two at once)

  // Step 1: the base. A white star in the middle, four blue stars around it.
  b.c('midden', 'c-wit', [0, 0, 0], 1, { normal: UP })
  ribs.forEach((deg, i) => {
    const id = 'voet' + i
    b.c(id, 'c-blauw', at(deg, 1, 0), 1, { normal: UP })
    b.r('groen', 'midden', id, 1)
    // A white rod straight down through each blue star, with a beige cap on top.
    const top = add(at(deg, 1, 0), [0, 0.3, 0])
    b.r('wit', top, add(top, [0, -R2, 0]), 1)
    b.on('kap' + i, 'kapje', top, UP, 1)
  })
  ribs.forEach((_, i) => b.r('wit', 'voet' + i, 'voet' + [2, 3, 1, 0][i], 1))
  // The axle in the middle: ring, small black star and a cap on top; ring and cap below.
  b.c('naaf0', 'k-zwart', [0, z0, 0], 1, { normal: UP, dir: [1, 0, 0] })
  b.r('limoen', [0, z0 - R2, 0], 'naaf0', 1)
  b.on('bus', 'ring-grijs', [0, z0 / 2, 0], UP, 1)
  b.on('dop0', 'dop', [0, z0 + 0.14, 0], UP, 1)
  b.on('ring0', 'ring-blauw', [0, z0 - R2 + 0.32, 0], UP, 1)
  b.on('dop1', 'dop', [0, z0 - R2 + 0.15, 0], UP, 1)

  // Steps 2 and 3: a wheel, ring and cap on each white rod.
  ribs.forEach((deg, i) => {
    const step = i % 2 === 0 ? 2 : 3
    b.on('wiel' + i, 'wiel', at(deg, 1, -0.7), UP, step)
    b.on('wring' + i, 'ring-blauw', at(deg, 1, -0.93), UP, step)
    b.on('wdop' + i, 'dop', at(deg, 1, -1.04), UP, step)
  })

  // Step 6 also brings the centre: grey ball and black star above it, joined by a grey rod.
  b.c('naaf1', 'k-bol', [0, z0 + 1, 0], 6, { normal: UP, dir: [1, 0, 0] })
  b.c('naaf2', 'k-zwart', [0, z0 + 2, 0], 6, { normal: UP, dir: [1, 0, 0] })
  b.c('top', 'c-wit', [0, z0 + 1 + R2, 0], 9, { normal: UP })
  b.r('i-grijs', 'naaf1', 'top', 6)

  // Steps 4–6: four ribs. Each is a flat frame standing up, pointing outwards.
  ribs.forEach((deg, i) => {
    const step = i < 2 ? 4 + i : 6
    const k = (n: string) => n + i
    b.c(k('hoekB'), 'k-geel', at(deg, 1, z0), step) // bottom, inner
    b.c(k('ster'), 'k-zwart', at(deg, 1, z0 + 1), step) // middle, inner
    b.c(k('kop'), 'k-rood', at(deg, 1, z0 + 2), step) // top, inner
    b.c(k('arm'), 'k-rood', at(deg, 2, z0 + 1), step) // middle, outer
    b.c(k('voetje'), 'k-geel', at(deg, 2, z0), step) // bottom, outer
    b.r('i-geel', k('hoekB'), k('ster'), step); b.r('i-geel', k('ster'), k('kop'), step)
    b.r('i-geel', k('ster'), k('arm'), step); b.r('i-geel', k('arm'), k('voetje'), step)
    b.r('i-grijs', k('kop'), k('arm'), step); b.r('i-grijs', k('ster'), k('voetje'), step)
    // Into the centre column: three yellow rods straight in, one grey rod at a slant.
    b.r('i-geel', k('hoekB'), 'naaf0', step); b.r('i-geel', k('ster'), 'naaf1', step); b.r('i-geel', k('kop'), 'naaf2', step)
    b.r('i-grijs', k('hoekB'), 'naaf1', step)
    // The little leg that sticks out at the bottom.
    b.out('i-geel', k('voetje'), sub(at(deg, 1, 1), at(deg, 0, 0)), step)
  })

  // Steps 7–9: four fins between the ribs; step 9 also puts the white star on top.
  fins.forEach((deg, i) => {
    const step = i < 2 ? 7 + i : 9
    const k = (n: string) => n + i
    b.c(k('vinvoet'), 'k-blauw', at(deg, 1, z0), step)
    b.c(k('vinmidden'), 'c-geel', at(deg, 1, z0 + R2), step)
    b.c(k('vintop'), 'c-groen', at(deg, 1, z0 + 1 + R2), step)
    b.r('i-geel', k('vinvoet'), 'naaf0', step)
    b.r('limoen', k('vinvoet'), k('vinmidden'), step)
    b.r('groen', k('vinmidden'), k('vintop'), step)
    b.r('groen', k('vintop'), 'top', step)
  })

  // Step 10: the point. Four legs from the red tops, meeting in a grey ball.
  const tip = [0, z0 + 3 + R2, 0] as Vec3
  b.c('punt', 'k-bol', tip, 10, { normal: UP, dir: [1, 0, 0] })
  ribs.forEach((deg, i) => {
    const l1 = b.c('poot' + i, 'k-lichtgrijs', at(deg, 0.5, z0 + 2.5), 10)
    const l2 = b.c('knie' + i, 'k-lichtgrijs', at(deg, 0.5, z0 + 2.5 + R2), 10)
    b.r('i-zwart', 'kop' + i, l1, 10); b.r('i-grijs', l1, l2, 10); b.r('i-zwart', l2, 'punt', 10)
  })

  return b.model({
    id: '12418-raket', name: 'Rocket Ship', code: '12418', page: 8, steps: 10,
    note: 'Nagebouwd vanuit de tekeningen op blz. 8–9. Wat achter andere delen zit, is beredeneerd.',
  })
}

export const MODELS_3D: Model3D[] = [iceCreamCone(), fish(), rocket()]

export const model3dById = (id: string) => MODELS_3D.find((m) => m.id === id)

/** 3D versions of the models on the pages of one booklet model (a page can hold two). */
export const models3dFor = (code: string | undefined, from: number, to = from) =>
  code ? MODELS_3D.filter((m) => m.code === code && m.page >= from && m.page <= to) : []
