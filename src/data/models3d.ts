import { add, cross, norm, scale, type Connector, type Model3D, type Rod, type Vec3 } from '../lib/knex3d'
import { DIMS } from '../lib/partShapes'
import { PARTS as LIB } from './parts'

// Models rebuilt in 3D from the booklet, by hand and compared with it. Only
// models that match part by part are here; the others open in the booklet.
// Steps are small on purpose (about four parts), for children from 4 years:
// the booklet's own steps are sometimes 25 parts at once.

const R2 = Math.SQRT2
const H = R2 / 2 // a short black rod, or half the diagonal of a unit square
const X: Vec3 = [1, 0, 0]
const UP: Vec3 = [0, 1, 0]
const p = (x: number, y: number, z = 0): Vec3 => [x, y, z]
/** Direction in the picture plane; degrees from +x, towards +y. */
const dir = (deg: number): Vec3 => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0]
const go = (from: Vec3, deg: number, l: number) => add(from, scale(dir(deg), l))

/** Slot 0 for a grey star whose notch (its missing slot) must point to `v`. */
const notchTo = (normal: Vec3, v: Vec3): Vec3 => norm(add(v, cross(normal, v)))

class Builder {
  connectors: Connector[] = []
  rods: Rod[] = []
  step = 0
  private n = 0
  /** The next small step. */
  next() { this.step++; return this }
  /** A connector at a point. */
  c(id: string, part: string, at: Vec3, extra: Partial<Connector> = {}) {
    if (this.connectors.some((x) => x.id === id)) throw new Error('twice: ' + id)
    this.connectors.push({ id, part, at, step: this.step, ...extra })
    return this
  }
  /** A flat connector in the picture plane, with slot 0 pointing to `slot0` degrees. */
  flat(id: string, part: string, at: Vec3, slot0: number) {
    return this.c(id, part, at, { normal: [0, 0, 1], dir: dir(slot0) })
  }
  /** A rod between two connectors, or to a loose point. */
  r(part: string, from: string | Vec3, to: string | Vec3) {
    this.rods.push({ id: `${part}-${++this.n}`, part, from, to, step: this.step })
    return this
  }
  /** Something on a rod: wheel, ring, cap. */
  on(id: string, part: string, at: Vec3, axis: Vec3) { return this.c(id, part, at, { axis }) }
  model(m: Omit<Model3D, 'parts' | 'connectors' | 'rods' | 'steps'>): Model3D {
    const used = new Set([...this.connectors, ...this.rods].map((x) => x.part))
    return { ...m, steps: this.step, parts: Object.fromEntries([...used].map((id) => [id, LIB[id]])), connectors: this.connectors, rods: this.rods }
  }
}

/** Ice Cream Cone (page 4): a ring of thin rods on two long legs. */
function iceCreamCone(): Model3D {
  const b = new Builder()
  // The legs lean 22.5°. The adapter sits where the thick and the thin rod meet.
  const leg = 2 * R2 - DIMS.groot.tip + 0.004
  const bottom = p(0, 0)
  const left = go(bottom, 112.5, leg), right = go(bottom, 67.5, leg)
  const s1 = go(bottom, 112.5, 2 + R2)
  const s2 = go(s1, 67.5, 1), s3 = go(s2, 22.5, 1), s4 = go(s3, -22.5, 1), s5 = go(s4, -67.5, 1)
  const flat = { normal: [0, 0, 1] as Vec3 }
  b.next().flat('punt', 'c-grijs', bottom, 67.5).r('geel', 'punt', 'klemL').c('klemL', 'klem', left, { ...flat, dir: dir(112.5) })
  b.next().r('geel', 'punt', 'klemR').c('klemR', 'klem', right, { ...flat, dir: dir(67.5) })
  // Each star has its flat back outside; its slots look into the ring.
  b.next().r('i-geel', 'klemL', 's1').flat('s1', 'k-lichtgrijs', s1, 292.5).r('i-geel', 's1', 's2')
  b.next().r('i-geel', 'klemR', 's5').flat('s5', 'k-lichtgrijs', s5, 112.5).r('i-geel', 's5', 's4')
  b.next().flat('s2', 'k-lichtgrijs', s2, 247.5).r('i-geel', 's2', 's3')
  b.next().flat('s4', 'k-lichtgrijs', s4, 157.5).r('i-geel', 's4', 's3')
  b.next().flat('s3', 'k-lichtgrijs', s3, 202.5)
  return b.model({ id: '12418-ijshoorntje', name: 'Ice Cream Cone', code: '12418', page: 4, part: 0 })
}

/** Fish (page 4): two rows of green pieces joined by blue rods, and a fin. */
function fish(): Model3D {
  const b = new Builder()
  const d = 1 + H, e = 1 + 2 * H
  b.next().flat('mond', 'c-rood', p(-1, 1), -45).r('wit', 'mond', 'k1').r('wit', 'mond', 's1')
  b.next().flat('k1', 'c-groen', p(0, 2), 225).flat('s1', 'c-groen', p(0, 0), 0).r('blauw', 'k1', 's1')
  b.next().r('groen', 'k1', 'k2').flat('k2', 'c-groen', p(1, 2), 180).r('groen', 's1', 's2').flat('s2', 'c-groen', p(1, 0), 45)
  b.next().r('blauw', 'k2', 's2')
  // The eye: a green rod in the slot that looks down to the mouth, with a cap on it.
  const eye = dir(225), tip = add(p(1, 2), scale(eye, DIMS.groot.tip + 0.46))
  b.next().r('groen', 'k2', tip).c('oog', 'dop', add(tip, scale(eye, -0.09)), { axis: eye })
  b.next().r('groen', 'k2', 'k3').flat('k3', 'c-groen', p(d, 2 - H), 0).r('groen', 's2', 's3').flat('s3', 'c-groen', p(d, H), 225)
  b.next().r('groen', 'k3', 'staartB').flat('staartB', 'c-grijs', p(e, 2), 225).r('groen', 's3', 'staartO').flat('staartO', 'c-grijs', p(e, 0), 90)
  b.next().r('blauw', 'staartB', 'staartO')
  // The fin lies flat and clicks sideways onto the middle blue rod.
  const back: Vec3 = norm([1, 0, 1])
  const klem = add(p(1, 1), scale(back, 0.13))
  const mid = add(klem, scale(back, H - DIMS.klein.tip))
  b.next().c('vin', 'k-lichtgrijs', mid, { normal: UP, dir: [1, 0, 0] }).r('i-zwart', 'klem', 'vin').c('klem', 'klem', klem, { normal: UP, dir: back })
  b.next().r('i-zwart', 'vin', 'vinO').c('vinO', 'k-oranje', add(mid, p(H, 0)), { normal: UP, dir: norm([-1, 0, -1]) })
  b.next().r('i-zwart', 'vin', 'vinG').c('vinG', 'k-geel', add(mid, p(0, 0, -H)), { normal: UP }).r('i-geel', 'vinG', 'vinO')
  return b.model({ id: '12418-vis', name: 'Fish', code: '12418', page: 4, part: 1 })
}

/** Coconut Tree (page 5): two trunks with leaves, and two coconuts in front. */
function coconutTree(): Model3D {
  const b = new Builder()
  const foot = -H - 2 * R2
  // One half; the other is its mirror image, one short rod to the right.
  const half = (s: 'L' | 'R') => {
    const m = s === 'L' ? 1 : -1, x0 = s === 'L' ? 0 : H
    const q = (x: number, y: number) => p(x0 + m * x, y)
    // Slot 0 of a mirrored connector: mirror its last slot.
    const slot = (a: number, n: number) => (m > 0 ? a : 180 - a - (n - 1) * 45)
    const id = (n: string) => n + s
    b.next().flat(id('voet'), 'k-geel', q(0, foot), slot(0, 3)).r('i-paars', id('voet'), id('rood')).flat(id('rood'), 'k-rood', q(0, -H), slot(270, 5))
    b.next().r('i-zwart', id('rood'), id('ster')).flat(id('ster'), 'k-zwart', q(0, 0), slot(0, 8))
    b.next().r('i-zwart', id('ster'), id('g1')).flat(id('g1'), 'k-lichtgrijs', q(0, H), slot(135, 4)).r('i-zwart', id('g1'), id('g2')).flat(id('g2'), 'k-lichtgrijs', q(-0.5, H + 0.5), slot(180, 4))
    b.next().r('i-zwart', id('g2'), id('g3')).flat(id('g3'), 'k-lichtgrijs', q(-0.5 - H, H + 0.5), slot(225, 4)).r('i-zwart', id('g3'), id('g4')).flat(id('g4'), 'k-lichtgrijs', q(-1 - H, H), slot(270, 4))
    b.next().r('roze', id('b1'), id('ster')).flat(id('b1'), 'c-groen', q(-H, H), slot(180, 4))
    b.next().r('groen', id('b1'), id('b2')).flat(id('b2'), 'c-groen', q(-2 * H, 0), slot(270, 4)).r('groen', id('b2'), id('b3')).flat(id('b3'), 'c-groen', q(-2 * H, -1), slot(315, 4))
  }
  half('L')
  half('R')
  // Join the halves with three short black rods; the yellow piece slides onto one.
  b.next().r('i-zwart', 'sterL', 'sterR').r('i-zwart', 'voetL', 'voetR')
  const mid = p(H / 2, -H)
  b.next().r('i-zwart', 'roodL', 'roodR').c('houder', 'k-geel', mid, { normal: X, dir: norm([0, 1, 1]) })
  // A coconut: two grey stars pushed into each other, with a short rod to hold it.
  for (const [n, y] of [['noot1', 1], ['noot2', -1]] as const) {
    const out = norm([0, y, 1])
    const at = add(mid, scale(out, H)), side = cross(X, out)
    b.next()
      .c(n + 'a', 'k-grijs', at, { normal: X, dir: notchTo(X, out) })
      .c(n + 'b', 'k-grijs', at, { normal: side, dir: notchTo(side, scale(out, -1)) })
      .r('i-zwart', 'houder', n + 'a')
  }
  return b.model({ id: '12418-kokospalm', name: 'Coconut Tree', code: '12418', page: 5, view: [0.3, 0.16, 0.94] })
}

// ---- our own designs, for the box of set 12418 ----
// Simpler than the booklet's dinosaur and Ferris wheel (those are for 7+ and
// need a hundred parts). Checked by validate() and against the box's contents.

const OWN = { code: 'bouwbox', box: '12418' }
const Z: Vec3 = [0, 0, 1]

/** Dinosaur: from the side, long neck, spikes, standing on two cross rods. */
function dinosaur(): Model3D {
  const b = new Builder()
  b.next().flat('heup', 'c-groen', p(0, 1), 225).r('groen', 'heup', 'rug').flat('rug', 'c-geel', p(1, 1), 0).r('groen', 'rug', 'schouder').flat('schouder', 'c-blauw', p(2, 1), 135)
  b.next().r('groen', 'heup', 'buikA').flat('buikA', 'c-geel', p(0, 0), 270).r('groen', 'schouder', 'buikV').flat('buikV', 'c-geel', p(2, 0), 90)
  b.next().r('blauw', 'buikA', 'buikV')
  b.next().r('groen', 'buikA', 'voetA').flat('voetA', 'c-rood', p(0, -1), 0).r('groen', 'buikV', 'voetV').flat('voetV', 'c-rood', p(2, -1), 0)
  // A rod through each foot, so it can stand.
  const half = 0.437
  b.next().r('wit', p(0, -1, -half), p(0, -1, half)).r('wit', p(2, -1, -half), p(2, -1, half))
  b.next().r('wit', 'schouder', 'nek').flat('nek', 'c-groen', p(3, 2), 90)
  b.next().r('groen', 'nek', 'kop').flat('kop', 'c-groen', p(3, 3), 270)
  const jaw = (deg: number) => go(p(3, 3), deg, 0.73)
  b.next().r('groen', 'kop', jaw(0)).r('groen', 'kop', jaw(315))
  b.next().r('groen', 'kop', jaw(45)).on('oog', 'dop', go(p(3, 3), 45, 0.64), dir(45))
  const t1 = go(p(0, 1), 225, 1), t2 = go(t1, 180, 1)
  b.next().r('groen', 'heup', 't1').flat('t1', 'c-groen', t1, 45).r('groen', 't1', 't2').flat('t2', 'c-groen', t2, 0)
  b.next().r('limoen', 't2', go(t2, 135, 2 ** 0.5 - DIMS.klein.tip))
  // Spikes on the back.
  const spike = (deg: number) => go(p(1, 1), deg, 1 - DIMS.klein.tip)
  b.next().r('roze', 'rug', spike(45)).r('roze', 'rug', spike(90)).r('roze', 'rug', spike(135))
  return b.model({ ...OWN, id: 'dino', name: 'Dinosaur', page: 1, view: [0.22, 0.16, 0.96] })
}

/** Hot air balloon: a ring of eight pieces, ropes and a basket. */
function balloon(): Model3D {
  const b = new Builder()
  const w = 0.5, h = 0.5 + H
  // Corners, clockwise from bottom left; slot 0 looks along the ring.
  const at: Vec3[] = [p(-w, -h), p(-h, -w), p(-h, w), p(-w, h), p(w, h), p(h, w), p(h, -w), p(w, -h)]
  const part = ['c-wit', 'c-groen', 'c-geel', 'c-groen', 'c-geel', 'c-groen', 'c-geel', 'c-wit']
  const slot0 = [0, 315, 270, 225, 180, 135, 90, 0]
  const put = (i: number) => b.flat('b' + i, part[i], at[i], part[i] === 'c-geel' ? slot0[i] : slot0[i])
  b.next(); put(0).r('groen', 'b0', 'b7'); put(7)
  b.next(); b.r('groen', 'b0', 'b1'); put(1); b.r('groen', 'b7', 'b6'); put(6)
  b.next(); b.r('groen', 'b1', 'b2'); put(2); b.r('groen', 'b6', 'b5'); put(5)
  b.next(); b.r('groen', 'b2', 'b3'); put(3); b.r('groen', 'b5', 'b4'); put(4)
  b.next().r('groen', 'b3', 'b4')
  const y1 = -h - R2, y2 = y1 - 1
  b.next().r('wit', 'b0', 'm0').flat('m0', 'c-geel', p(-w, y1), 270).r('wit', 'b7', 'm1').flat('m1', 'c-geel', p(w, y1), 90)
  b.next().r('groen', 'm0', 'm1')
  b.next().r('groen', 'm0', 'o0').flat('o0', 'c-rood', p(-w, y2), 0).r('groen', 'm1', 'o1').flat('o1', 'c-rood', p(w, y2), 90)
  b.next().r('groen', 'o0', 'o1')
  return b.model({ ...OWN, id: 'luchtballon', name: 'Hot Air Balloon', page: 2 })
}

/** Camera: a square body, a pointed viewfinder, a button and a wheel as lens. */
function camera(): Model3D {
  const b = new Builder()
  b.next().flat('hart', 'c-wit', p(0, 0), 0).r('wit', 'hart', 'lo').flat('lo', 'c-rood', p(-1, -1), 0).r('wit', 'hart', 'ro').flat('ro', 'c-rood', p(1, -1), 90)
  b.next().r('blauw', 'lo', 'ro')
  b.next().r('wit', 'hart', 'lb').flat('lb', 'c-groen', p(-1, 1), 270).r('blauw', 'lb', 'lo')
  b.next().r('wit', 'hart', 'rb').flat('rb', 'c-geel', p(1, 1), 90).r('blauw', 'rb', 'ro')
  b.next().r('groen', 'hart', 'mb').flat('mb', 'c-geel', p(0, 1), 180).r('groen', 'mb', 'lb').r('groen', 'mb', 'rb')
  b.next().r('wit', 'lb', 'zoeker').flat('zoeker', 'c-rood', p(0, 2), 225).r('wit', 'rb', 'zoeker')
  b.next().r('groen', 'rb', p(1, 1.73)).on('knop', 'dop', p(1, 1.64), UP)
  // The lens turns on a rod through the middle.
  b.next().r('wit', p(0, 0, -0.27), p(0, 0, 0.604)).on('achter', 'dop', p(0, 0, -0.24), Z)
  b.next().on('bus', 'ring-blauw', p(0, 0, 0.137), Z).on('lens', 'wiel', p(0, 0, 0.275), Z).on('rand', 'band', p(0, 0, 0.275), Z)
  b.next().on('voor', 'dop', p(0, 0, 0.515), Z)
  return b.model({ ...OWN, id: 'camera', name: 'Camera', page: 3, view: [0.42, 0.22, 0.88] })
}

/** Ferris wheel: a big turning wheel with four gondolas between two stands. */
function ferrisWheel(): Model3D {
  const b = new Builder()
  b.next().flat('naaf', 'c-wit', p(0, 0), 0).r('blauw', 'naaf', 'm0').r('blauw', 'naaf', 'm2')
  b.next().r('blauw', 'naaf', 'm1').r('blauw', 'naaf', 'm3')
  // Four quarters: a yellow piece on the spoke and two green ones beside it.
  for (let i = 0; i < 4; i++) {
    const a = i * 90, m = go(p(0, 0), a, 2)
    const [c0, c1] = [go(m, a - 90, 1), go(m, a + 90, 1)]
    b.next().flat('m' + i, 'c-geel', m, a + 90).r('groen', 'm' + i, `v${i}`).flat(`v${i}`, 'c-groen', c0, a + 90).r('groen', 'm' + i, `n${i}`).flat(`n${i}`, 'c-groen', c1, a + 135)
  }
  b.next().r('wit', 'n0', 'v1').r('wit', 'n1', 'v2').r('wit', 'n2', 'v3').r('wit', 'n3', 'v0')
  // Gondolas hang on a rod through the rim, with a cap on both ends.
  for (let i = 0; i < 4; i++) {
    const m = go(p(0, 0), i * 90, 2), z = (d: number) => add(m, p(0, 0, d))
    b.next().r('wit', z(-0.3), z(0.574)).on('achter' + i, 'dop', z(-0.24), Z)
      .c('bak' + i, 'c-rood', z(0.205), { normal: Z, dir: dir(225) }).on('voor' + i, 'dop', z(0.445), Z)
  }
  // The axle, with rings that keep the wheel in the middle.
  const half = H, end = 1.145
  b.next().r('geel', p(0, 0, -end), p(0, 0, end))
  for (const k of [-1, 1]) {
    b.next().on('bus' + k, 'ring-grijs', p(0, 0, k * 0.235), Z)
    for (let i = 0; i < 3; i++) b.on(`ring${i}${k}`, 'ring-blauw', p(0, 0, k * (0.405 + i * 0.072)), Z)
  }
  // Two stands, joined at the feet so that it cannot fall over.
  for (const k of [-1, 1]) {
    const z = k * half, n = (s: string) => s + k
    b.next().c(n('top'), 'c-rood', p(0, 0, z), { normal: Z, dir: dir(225) }).r('geel', n('top'), n('kl')).c(n('kl'), 'c-geel', p(-2, -2, z), { normal: Z, dir: dir(270) }).r('geel', n('top'), n('kr')).c(n('kr'), 'c-geel', p(2, -2, z), { normal: Z, dir: dir(90) })
    b.next().r('groen', n('kl'), n('vl')).c(n('vl'), 'c-rood', p(-2, -3, z), { normal: X }).r('groen', n('kr'), n('vr')).c(n('vr'), 'c-rood', p(2, -3, z), { normal: X })
  }
  b.next().r('wit', 'vl-1', 'vl1').r('wit', 'vr-1', 'vr1')
  for (const k of [-1, 1]) {
    b.next().on('buiten0' + k, 'ring-blauw', p(0, 0, k * 0.843), Z).on('buiten1' + k, 'ring-blauw', p(0, 0, k * 0.915), Z).on('asdop' + k, 'dop', p(0, 0, k * 1.087), Z)
  }
  return b.model({ ...OWN, id: 'reuzenrad', name: 'Ferris Wheel', page: 4, view: [0.5, 0.2, 0.84] })
}

/** Merry-go-round: a star that turns on a pole, with four seats. */
function carousel(): Model3D {
  const b = new Builder()
  const at = (deg: number, r: number, y: number): Vec3 => [Math.cos((deg * Math.PI) / 180) * r, y, -Math.sin((deg * Math.PI) / 180) * r]
  const lie = (deg: number) => ({ normal: UP, dir: norm(at(deg, 1, 0)) })
  // Base: a star with four red pieces around it. Slots turn from +x towards −z.
  b.next().c('midden', 'c-wit', p(0, 0), lie(0))
  for (const i of [0, 2]) b.r('groen', 'midden', 'v' + i).c('v' + i, 'c-rood', at(i * 90, 1, 0), lie(i * 90 + 135))
  b.next()
  for (const i of [1, 3]) b.r('groen', 'midden', 'v' + i).c('v' + i, 'c-rood', at(i * 90, 1, 0), lie(i * 90 + 135))
  b.next()
  for (let i = 0; i < 4; i++) b.r('wit', 'v' + i, 'v' + ((i + 1) % 4))
  const top = 1.95
  b.next().r('geel', p(0, -0.09), p(0, 2.198)).c('klem', 'klem', p(0.13, top - 0.21), { normal: UP, dir: [1, 0, 0] })
  b.next().c('dak', 'c-wit', p(0, top), lie(0)).on('dakdop', 'dop', p(0, 2.24), UP)
  for (let i = 0; i < 4; i++) {
    const out = norm(at(i * 90, 1, 0)), side = cross(UP, out)
    b.next().r('wit', 'dak', 'arm' + i).c('arm' + i, 'c-rood', at(i * 90, R2, top), { normal: norm(cross(out, UP)), dir: scale(out, -1) })
    b.r('wit', 'arm' + i, 'stoel' + i).c('stoel' + i, i % 2 ? 'c-geel' : 'c-groen', at(i * 90, R2, top - R2), { normal: out, dir: side })
  }
  return b.model({ ...OWN, id: 'draaimolen', name: 'Merry-Go-Round', page: 5, view: [0.4, 0.34, 0.85] })
}

export const MODELS_3D: Model3D[] = [iceCreamCone(), fish(), coconutTree(), dinosaur(), balloon(), camera(), ferrisWheel(), carousel()]

export const model3dById = (id: string) => MODELS_3D.find((m) => m.id === id)

/** 3D versions of the models on the pages of one booklet model (a page can hold two). */
export const models3dFor = (code: string | undefined, from: number, to = from) =>
  code ? MODELS_3D.filter((m) => m.code === code && m.page >= from && m.page <= to) : []
