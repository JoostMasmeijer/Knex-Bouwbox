import { add, cross, norm, rodLength, scale, sub, type Connector, type Model3D, type Rod, type Vec3 } from '../lib/knex3d'
import { AXLE_LENGTH, DIMS } from '../lib/partShapes'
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
  private mod?: string
  private joins: NonNullable<Model3D['joins']> = {}
  /** The next small step. */
  next() { this.step++; return this }
  /** Builds a loose section (a leg, the head) and then clicks it on as a whole. */
  section(name: string, build: () => void) {
    const into = this.mod
    this.mod = name
    build()
    this.mod = into
    this.joins[name] = { step: ++this.step, ...(into && { into }) }
    return this
  }
  /** A flat connector: slot 0 points to `first`, the next slots turn towards `then`. */
  fan(id: string, part: string, at: Vec3, first: Vec3, then: Vec3) {
    return this.c(id, part, at, { normal: norm(cross(first, then)), dir: norm(first) })
  }
  /** A connector at a point. */
  c(id: string, part: string, at: Vec3, extra: Partial<Connector> = {}) {
    if (this.connectors.some((x) => x.id === id)) throw new Error('twice: ' + id)
    this.connectors.push({ id, part, at, step: this.step, ...(this.mod && { mod: this.mod }), ...extra })
    return this
  }
  /** A flat connector in the picture plane, with slot 0 pointing to `slot0` degrees. */
  flat(id: string, part: string, at: Vec3, slot0: number) {
    return this.c(id, part, at, { normal: [0, 0, 1], dir: dir(slot0) })
  }
  /** A rod between two connectors, or to a loose point. */
  r(part: string, from: string | Vec3, to: string | Vec3) {
    this.rods.push({ id: `${part}-${++this.n}`, part, from, to, step: this.step, ...(this.mod && { mod: this.mod }) })
    return this
  }
  /** Something on a rod: wheel, ring, cap. */
  on(id: string, part: string, at: Vec3, axis: Vec3) { return this.c(id, part, at, { axis }) }
  model(m: Omit<Model3D, 'parts' | 'connectors' | 'rods' | 'steps'>): Model3D {
    const used = new Set([...this.connectors, ...this.rods].map((x) => x.part))
    return { ...m, steps: this.step, parts: Object.fromEntries([...used].map((id) => [id, LIB[id]])), connectors: this.connectors, rods: this.rods, ...(Object.keys(this.joins).length && { joins: this.joins }) }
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

/** Tyrannosaurus (pages 10-11). x: its right to left, y: up, z: forward. */
function tyrannosaurus(): Model3D {
  const b = new Builder()
  const F: Vec3 = [0, 0, 1], B: Vec3 = [0, 0, -1], D: Vec3 = [0, -1, 0], L: Vec3 = [-1, 0, 0]
  const g = DIMS.groot, k = DIMS.klein
  const V = (y: number, z: number): Vec3 => norm([0, y, z])
  const side = (s: number): Vec3 => [s, 0, 0]
  const reach = g.tip + rodLength(LIB.wit) // free end of a white rod in a connector
  const hip = p(0, 0), neck = p(0, R2)

  // Body: a diamond in front view. Both centres are two connectors slid together.
  b.next().fan('heup1', 'c-blauw', hip, [1, 1, 0], X).fan('heup2', 'c-blauw', hip, V(-1, 1), F)
  b.next().r('wit', 'heup2', 'nek2').fan('nek2', 'c-schuif', neck, D, B).fan('nek1', 'c-blauw', neck, [1, -1, 0], X)
  for (const s of [-1, 1]) {
    b.next().r('groen', 'heup1', 'zij' + s).flat('zij' + s, 'c-rood', p(s * H, H), s > 0 ? 135 : -45).r('groen', 'zij' + s, 'nek1')
  }
  b.next().r('groen', 'nek1', 'nekklem')

  // Arms: the white rod goes sideways into the green piece.
  const c = g.clip * H
  for (const s of [-1, 1]) {
    const at = p(s * 0.86, R2 - c, c), claw = add(at, D)
    b.section('arm' + s, () => {
      b.next().fan('arm' + s, 'c-groen', at, V(1, -1), B).r('groen', 'arm' + s, 'klauw' + s).fan('klauw' + s, 'c-beige', claw, UP, L)
      b.next().r('wit', 'nek1', p(s * reach, R2)).on('armbus' + s, 'ring-grijs', p(s * 0.63, R2), X)
    })
  }

  // Legs: three pieces side by side make a foot, a white rod keeps them together.
  for (const s of [-1, 1]) {
    const y = -c - R2, xs = [0.61, 0.81, 1.01].map((x) => x * s)
    const n = (w: string, i: number) => `${w}${s}${i}`
    b.section('poot' + s, () => {
      for (const i of [0, 1, 2]) {
        const foot = p(xs[i], y, c)
        if (i !== 1) b.next()
        b.fan(n('voet', i), i === 1 ? 'c-geel' : 'c-rood', foot, F, UP).r('roze', n('voet', i), add(foot, scale(F, 1 - k.tip)))
      }
      const mid = add(p(xs[1], y, c), scale(V(1, 1), g.clip)), half = scale(X, rodLength(LIB.wit) / 2)
      b.next().r('wit', add(mid, scale(half, -1)), add(mid, half))
      b.next()
      for (const i of [0, 2]) b.r('wit', n('voet', i), n('been', i)).fan(n('been', i), 'c-schuif', p(xs[i], -c, c), V(1, -1), B)
      b.next().r('wit', 'heup1', p(s * reach, 0))
    })
  }

  // Tail.
  b.section('staart', () => {
    const t = (id: string, y: number, z: number, first: Vec3, then: Vec3) => b.fan(id, 'c-groen', p(0, y, z), first, then)
    b.next(); t('s1', H, -H, D, F).r('groen', 's1', 'nek2').r('groen', 's1', 'heup2')
    b.next().r('wit', 's1', 's2'); t('s2', H - R2, -H, V(1, 1), UP).r('groen', 's2', 'heup2')
    b.next().r('groen', 's2', 's3'); t('s3', H - R2, -H - 1, V(-1, -1), D)
    b.next().r('groen', 's3', 's4'); t('s4', H - 2 * R2 + H, -2 * H - 1 - 0, V(1, 1), UP).r('limoen', 's4', p(0, -R2 + 0, -2 * H - 1 - R2 + k.tip))
  })

  // Head: jaws in the flat (x, z) plane, hanging on two light green rods.
  const jawY = R2 + g.tip + rodLength(LIB.groen) + 0.113, top = jawY + R2, up = top - 0.6
  const jaw = (n: string, y: number, w: number, tooth: number) => {
    const at = (x: number, z: number) => p(x, y, z)
    b.next().fan(n + 'l', 'k-lichtgrijs', at(-0.5, w), B, X).fan(n + 'r', 'k-lichtgrijs', at(0.5, w), B, L).r('i-geel', n + 'l', n + 'r')
    b.next().fan(n + 'v', 'k-geel', at(0, w + 0.5), [-1, 0, -1], B).r('i-zwart', n + 'l', n + 'v').r('i-zwart', n + 'r', n + 'v')
    b.next()
    for (const s of [-1, 1]) {
      const along = norm([s, 0, -1]), mid = at(s * 0.25, w + 0.25)
      b.fan(`${n}tand${s}`, 'k-groen', add(mid, p(0, tooth * k.clip)), p(0, -tooth), cross(along, UP))
    }
  }
  b.section('kop', () => {
    b.next().flat('oogL', 'c-rood', p(-0.5, top), 270).r('groen', 'oogL', 'oogR').flat('oogR', 'c-rood', p(0.5, top), 180)
    for (const s of [-1, 1]) {
      const x = s * 0.5, q = s < 0 ? 'oogL' : 'oogR'
      b.next().r('wit', p(x, top, -0.3), p(x, top, 0.574)).on(q + 'bus', 'ring-grijs', p(x, top, 0.22), Z).on(q + 'voor', 'dop', p(x, top, 0.46), Z).on(q + 'achter', 'dop', p(x, top, -0.225), B)
    }
    b.next().fan('wangL', 'c-rood', p(-0.5, up - 0.2, -g.clip), F, X).r('groen', 'wangL', 'wangR').fan('wangR', 'c-rood', p(0.5, up - 0.2, -g.clip), F, L)
    b.next().r('limoen', 'oogL', 'kaakL2').r('limoen', 'oogR', 'kaakR2')
    // Upper jaw, clicked onto the light green rods.
    const w = 0.13 + rodLength(LIB['i-geel']) + k.tip
    b.section('bovenkaak', () => {
      jaw('b', up, w, -1)
      b.next().fan('neus1', 'k-grijs', p(0, up, w - 0.5), [-1, 0, -1], L).fan('neus2', 'k-schuif', p(0, up, w - 0.5), B, UP).r('i-zwart', 'bl', 'neus1').r('i-zwart', 'br', 'neus1')
      b.next()
      for (const [q, x] of [['bl', -0.5], ['br', 0.5]] as const) b.r('i-geel', 'klem' + q, q).c('klem' + q, 'klem', p(x, up, 0.13), { normal: UP, dir: F })
    })
    // Lower jaw.
    b.section('onderkaak', () => {
      jaw('o', jawY, 1, 1)
      b.next().c('tong', 'k-zwart', p(0, jawY, 0.5), { normal: UP, dir: F }).r('i-zwart', 'ol', 'tong').r('i-zwart', 'or', 'tong')
      for (const [q, s] of [['L', -1], ['R', 1]] as const) {
        const at = p(s * 0.5, jawY)
        b.next().fan('kaak' + q, 'k-schuif', at, F, side(-s)).fan('kaak' + q + '2', 'k-schuif', at, B, UP).r('i-geel', 'kaak' + q, s < 0 ? 'ol' : 'or').r('i-zwart', 'kaak' + q, 'tong')
      }
      b.next().r('i-geel', 'kaakL', 'kaakR').c('nekklem', 'klem', p(0, jawY - 0.113), { normal: X, dir: UP })
        .on('nr1', 'k-ring', p(-0.123, jawY), X).on('nr2', 'k-ring', p(0.123, jawY), X)
    })
  })
  return b.model({ id: '12418-trex', name: 'Tyrannosaurus', code: '12418', page: 10, view: [0.8, 0.26, 0.5] })
}

/** Ferris wheel (pages 12-13). The wheels stand in the picture plane; the crank is on the +z side. */
function ferrisWheel(): Model3D {
  const b = new Builder()
  const g = DIMS.groot, k = DIMS.klein, W = 1.5 * R2 // centre to the four red pieces
  const inward = (z: number): Vec3 => [0, 0, -Math.sign(z)]
  const len = (id: string) => rodLength(LIB[id])
  const at = (deg: number, l: number, z: number): Vec3 => add(p(0, 0, z), scale(dir(deg), l))

  const wheel = (n: string, z: number) => {
    b.next().flat(n + 'hub', 'k-zwart', p(0, 0, z), 0)
    for (const d of [45, 135]) b.flat(n + d, 'k-grijs', at(d, 2, z), d + 45).r('i-rood', n + 'hub', n + d)
    b.next()
    for (const d of [225, 315]) b.flat(n + d, 'k-grijs', at(d, 2, z), d + 45).r('i-rood', n + 'hub', n + d)
    for (const d of [90, 270]) b.next().flat(n + 'o' + d, 'c-oranje', at(d, R2, z), d).r('limoen', n + 'o' + d, n + 'hub').r('roze', n + 'o' + d, at(d, R2 + g.tip + len('roze'), z))
    for (const d of [0, 180]) b.next().flat(n + 'w' + d, 'c-wit', at(d, 1, z), 0).r('roze', n + 'w' + d, n + 'hub').r('limoen', n + 'w' + d, at(d, 1 + g.tip + len('limoen'), z))
    // The rim, in four arcs. Red sits across, on the end of the spoke.
    for (const d of [90, 0, 180, 270]) {
      const along = dir(d - 90), mid = at(d, W, z)
      const side = (s: number, blue: boolean) => {
        const q = `${n}r${d}${s}`, to = norm(add(scale(along, s), scale(dir(d), -1)))
        b.next().fan(q, blue ? 'k-schuif' : 'k-lichtgrijs', add(mid, scale(along, s * H)), to, scale(dir(d), -1)).r('i-zwart', `${n}r${d}`, q).r('i-geel', q, `${n}${(d - s * 45 + 360) % 360}`)
        if (s === -1) b.fan(`${n}r${d}`, 'k-rood', mid, along, inward(z))
      }
      const blueAfter = d === 90 || d === 270 // clockwise side of the red piece
      side(-1, !blueAfter); side(1, blueAfter)
    }
  }

  wheel('v', H)
  // Four seats on an axle between the wheels.
  for (const d of [90, 0, 180, 270]) {
    const c = scale(dir(d), W), low = d === 90 || d === 270, y = -(k.tip + len('i-grijs') - 0.16)
    const name = 'bak' + d
    b.section(name, () => {
      b.next().r('i-grijs', 'vr' + d, 'ar' + d)
      for (const s of [1, -1]) b.fan(name + s, low ? 'k-groen' : 'k-paars', add(c, p(0, 0, s * H / 2)), [0, -1, 0], X)
      b.next()
      for (const s of [1, -1]) b.r('i-grijs', name + s, add(c, p(0, -k.tip - len('i-grijs'), s * H / 2)))
      b.next().r('i-zwart', name + 'z1', name + 'z-1')
      for (const s of [1, -1]) b.fan(`${name}z${s}`, 'k-geel', add(c, p(-k.clip, y, s * H / 2)), X, [0, 0, -s])
    })
  }
  b.section('wiel', () => wheel('a', -H))

  // The axle, from the crank to the back.
  const L = AXLE_LENGTH, t = k.t
  let z = H + t / 2
  const seat = (l: number) => { z += l; return p(0, 0, z - l / 2) }
  const zb = seat(L['k-ring-blauw']), zv = seat(t), zw = [1, 2, 3].map(() => seat(L['k-ring-wit'])), zh = seat(t), zk = seat(t), zk2 = seat(L['k-ring-blauw']), zd = seat(L['k-dop'])
  const front = z
  z = -H - t / 2
  const back = (l: number) => { z -= l; return p(0, 0, z + l / 2) }
  const yh = back(t), yr = back(L['k-ring']), yv = back(t), yd = back(L['k-dop'])
  const mid = (front + z) / 2, half = len('i-blauw') / 2
  const O: Vec3 = [0, 0, -1]
  const hook = (id: string, c: Vec3, deg: number, out: number) => {
    const d = dir(deg)
    b.c(id, 'k-haak', add(c, scale(d, k.clip)), { normal: [0, 0, out], dir: scale(d, -1) })
  }
  b.next().r('i-blauw', p(0, 0, mid - half), p(0, 0, mid + half)); hook('haakA', yh, -67.5, 1)
  b.next().on('ringA', 'k-ring', yr, Z).c('topA', 'k-geel', yv, { normal: Z, dir: dir(225) }).on('dopA', 'k-dop', yd, O)
  b.next().on('ringV', 'k-ring-blauw', zb, Z).c('topV', 'k-geel', zv, { normal: Z, dir: dir(225) })
  b.next(); zw.forEach((q, i) => b.on('bus' + i, 'k-ring-wit', q, Z)); hook('haakV', zh, -45, 1)
  const grip = add(zk, p(0, -(k.tip + len('i-grijs') - 0.17), k.clip))
  b.section('zwengel', () => {
    b.next().flat('zwengel', 'k-zwart', zk, 0).r('i-grijs', 'zwengel', add(zk, p(0, -k.tip - len('i-grijs'))))
    b.next().fan('greep', 'k-paars', grip, Z, X).r('i-geel', 'greep', add(grip, p(0, 0, k.tip + len('i-geel'))))
  })
  b.next().on('ringZ', 'k-ring-blauw', zk2, Z).on('dopZ', 'k-dop', zd, Z)
  for (const [n] of [['V'], ['A']]) for (const d of [225, 315]) {
    if (d === 225) b.next()
    b.r('i-geel', 'top' + n, `klem${n}${d}`)
  }

  // The stand.
  const arm = k.tip + len('i-geel') + len('wit') + g.tip // axle to the green pieces
  const base = -arm * H - 2
  b.section('voet', () => {
    const leg = (n: string, zt: number, zf: number) => b.section('poten' + n, () => {
      // Leans very slightly, to where the axle holds it.
      const y0 = base, point = (x: number, y: number) => p(x, y, zf + ((zt - zf) * (y - y0)) / -y0)
      const lean = norm(sub(point(0, 0), point(0, base))), nrm = norm(cross(X, lean))
      const inPlane = (deg: number) => add(scale(X, dir(deg)[0]), scale(lean, dir(deg)[1]))
      const down = (deg: number, l: number) => add(p(0, 0, zt), scale(inPlane(deg), l))
      b.next().r('wit', 'groenL' + n, 'dwars' + n).c('dwars' + n, 'c-oranje', down(270, arm * H), { normal: nrm, dir: X }).r('wit', 'dwars' + n, 'groenR' + n)
        .c('groenL' + n, 'c-groen', down(225, arm), { normal: nrm, dir: inPlane(270) }).c('groenR' + n, 'c-groen', down(315, arm), { normal: nrm, dir: inPlane(135) })
      b.next()
      for (const [d, q] of [[225, 'groenL'], [315, 'groenR']] as const) b.r('wit', q + n, `klem${n}${d}`).c(`klem${n}${d}`, 'klem', down(d, k.tip + len('i-geel')), { normal: nrm, dir: inPlane(d - 180) })
      for (const [q, x] of [['groenL', -1], ['groenR', 1]] as const) b.next().r('blauw', q + n, `voet${n}${x}`).fan(`voet${n}${x}`, 'c-schuif', p(x * arm * H, base, zf), [0, 0, Math.sign(zf)], UP)
    })
    b.next()
    const corner = (n: string, x: number, zf: number) => b.c(`hoek${n}${x}`, 'c-blauw', p(x * arm * H, base, zf), { normal: UP, dir: notchTo(UP, [0, 0, Math.sign(zf)]) })
    corner('V', -1, 1); corner('V', 1, 1); b.r('geel', 'hoekV-1', 'hoekV1')
    b.next(); corner('A', -1, -1); corner('A', 1, -1); b.r('geel', 'hoekA-1', 'hoekA1')
    b.next().r('blauw', 'hoekV-1', 'hoekA-1').r('blauw', 'hoekV1', 'hoekA1')
    leg('V', zv[2], 1)
    leg('A', yv[2], -1)
  })
  return b.model({ id: '12418-reuzenrad', name: 'Ferris Wheel', code: '12418', page: 12, view: [0.62, 0.3, 0.72] })
}

/** Rocket ship (pages 8-9): a cart on wheels, four fins, four arms and a nose. */
function rocketShip(): Model3D {
  const b = new Builder()
  const L = AXLE_LENGTH, g = DIMS.groot, k = DIMS.klein
  const DOWN: Vec3 = [0, -1, 0], out = (v: Vec3) => scale(v, -1)
  // The cart. Fins and wheels point to the corners, the arms in between.
  const corners: Vec3[] = [[-H, 0, -H], [H, 0, -H], [-H, 0, H], [H, 0, H]]
  b.next().c('plaat', 'c-wit', p(0, 0), { normal: UP, dir: X })
  corners.forEach((c, i) => {
    if (i === 2) b.next()
    b.r('groen', 'plaat', 'hoek' + i).c('hoek' + i, 'c-blauw', c, { normal: UP, dir: notchTo(UP, [Math.sign(c[0]), 0, 0]) })
  })
  b.next().r('wit', 'hoek0', 'hoek1').r('wit', 'hoek2', 'hoek3')
  corners.forEach((c, i) => {
    const o = scale(c, 1 + g.clip), low = -0.56
    const seat = (y: number) => add(o, p(0, y))
    b.next().r('wit', seat(low), seat(low + rodLength(LIB.wit))).on('wiel' + i, 'wiel', seat(-g.t / 2 - L.wiel / 2), UP)
      .on('wielring' + i, 'ring-blauw', seat(-g.t / 2 - L.wiel - L['ring-blauw'] / 2), UP).on('wieldop' + i, 'dop', seat(-g.t / 2 - L.wiel - L['ring-blauw'] - L.dop / 2), DOWN)
  })
  const y0 = g.t / 2 + L['ring-grijs'] + k.t / 2 // height of the lower black star
  b.next().r('limoen', p(0, -0.385), p(0, -0.385 + rodLength(LIB.limoen))).on('ring0', 'ring-blauw', p(0, -g.t / 2 - L['ring-blauw'] / 2), UP).on('dop0', 'dop', p(0, -g.t / 2 - L['ring-blauw'] - L.dop / 2), DOWN)
  b.next().on('bus0', 'ring-grijs', p(0, g.t / 2 + L['ring-grijs'] / 2), UP).c('laag', 'k-zwart', p(0, y0), { normal: UP, dir: X }).on('dop1', 'k-dop', p(0, y0 + k.t / 2 + L['k-dop'] / 2), UP)

  // A star of two grey pieces slid together, for rods in both fin directions.
  const [d1, d2] = [norm(corners[3]), norm(corners[1])]
  const cross2 = (id: string, y: number) => {
    const n1 = cross(d1, UP), n2 = cross(d2, UP)
    b.c(id, 'k-grijs', p(0, y0 + y), { normal: n1, dir: notchTo(n1, DOWN) }).c(id + 'b', 'k-grijs', p(0, y0 + y), { normal: n2, dir: notchTo(n2, UP) })
  }
  // The piece of a cross that lies in the plane of fin i.
  const half = (id: string, i: number) => (i === 0 || i === 3 ? id : id + 'b')
  for (const i of [0, 1, 2, 3]) {
    const d = norm(corners[i]), at = (r: number, y: number) => add(p(0, y0 + y), scale(d, r)), n = 'vin' + i
    const v = (r: number, y: number): Vec3 => norm(add(scale(d, r), p(0, y)))
    b.section(n, () => {
      if (i === 0) {
        b.next(); cross2('kern', 1); b.r('i-grijs', 'kern', p(0, y0 + 1 + k.tip + rodLength(LIB['i-grijs']))).c('hoog', 'k-zwart', p(0, y0 + 2), { normal: UP, dir: X })
      }
      b.next().c(n + 'm', 'k-zwart', at(1, 1), { normal: cross(d, UP), dir: d }).r('i-geel', n + 'm', n + 'o').fan(n + 'o', 'k-geel', at(1, 0), UP, out(d))
        .r('i-geel', n + 'o', 'laag').r('i-grijs', n + 'o', half('kern', i))
      b.next().r('i-geel', n + 'm', n + 'r').fan(n + 'r', 'k-rood', at(1, 2), v(-1, 1), v(-1, -1)).r('i-geel', n + 'r', 'hoog').r('i-geel', n + 'm', half('kern', i))
      b.next().r('i-geel', n + 'm', n + 's').fan(n + 's', 'k-rood', at(2, 1), UP, out(d)).r('i-grijs', n + 'r', n + 's')
      b.next().r('i-geel', n + 's', n + 'v').fan(n + 'v', 'k-geel', at(2, 0), v(-1, 1), UP).r('i-grijs', n + 'v', n + 'm')
        .r('i-geel', n + 'v', add(at(2, 0), scale(v(1, 1), k.tip + rodLength(LIB['i-geel']))))
    })
  }
  for (const [i, d] of ([[-1, 0, 0], [0, 0, -1], [1, 0, 0], [0, 0, 1]] as Vec3[]).entries()) {
    const at = (r: number, y: number) => add(p(0, y0 + y), scale(d, r)), n = 'arm' + i
    b.section(n, () => {
      b.next().r('i-geel', n + 'a', 'laag').fan(n + 'a', 'k-schuif', at(1, 0), out(d), UP).r('limoen', n + 'b', n + 'a').fan(n + 'b', 'c-geel', at(1, R2), UP, out(d))
      b.next().r('groen', n + 'b', n + 'c').fan(n + 'c', 'c-groen', at(1, 1 + R2), DOWN, out(d)).r('groen', n + 'c', 'kroon')
      if (!i) b.c('kroon', 'c-wit', p(0, y0 + 1 + R2), { normal: UP, dir: X })
    })
  }
  b.section('neus', () => {
    b.next(); cross2('punt', 3 + R2)
    for (const i of [0, 1, 2, 3]) {
      const d = norm(corners[i]), at = (r: number, y: number) => add(p(0, y0 + y), scale(d, r)), n = 'neus' + i
      b.next().r('i-zwart', half('punt', i), n + 'h').fan(n + 'h', 'k-lichtgrijs', at(0.5, 2.5 + R2), DOWN, out(d)).r('i-grijs', n + 'h', n + 'l')
        .fan(n + 'l', 'k-lichtgrijs', at(0.5, 2.5), UP, d).r('i-zwart', n + 'l', `vin${i}r`)
    }
  })
  return b.model({ id: '12418-raket', name: 'Rocket Ship', code: '12418', page: 8, view: [0.35, 0.28, 0.9] })
}

/** Swing ride (booklet 16511, pages 14-15). Every part of it is also in box 12418. */
function swingRide(): Model3D {
  const b = new Builder()
  const g = DIMS.groot, L = AXLE_LENGTH, W = Z
  const at = (x: number, y: number, z: number): Vec3 => p(x, y, z)
  const neg = (v: Vec3) => scale(v, -1)

  // The foot: a square with a cross in it.
  b.next().c('midden', 'c-blauw', at(0, 0, 0), { normal: UP, dir: notchTo(UP, X) }).fan('voet', 'c-schuif', at(0, 0, 0), X, UP)
  const sides: [string, Vec3, Vec3][] = [['1', X, W], ['2', neg(X), W], ['3', W, X], ['4', neg(W), X]]
  for (const [i, [n, out, along]] of sides.entries()) {
    if (i % 2 === 0) b.next()
    b.r('wit', n === '1' ? 'voet' : 'midden', 'rand' + n).fan('rand' + n, 'c-geel', scale(out, R2), along, neg(out))
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const n = `hoek${sx}${sz}`
    b.next().fan(n, 'c-rood', at(sx * R2, 0, sz * R2), scale(X, -sx), scale(W, -sz)).r('blauw', 'midden', n)
    b.r('wit', sx > 0 ? 'rand1' : 'rand2', n).r('wit', sz > 0 ? 'rand3' : 'rand4', n)
  }
  // The pole, with rings on it so that the top can turn.
  const y0 = 2 * R2
  b.next().r('geel', 'voet', 'paal').fan('paal', 'c-oranje', at(0, y0, 0), UP, X).r('blauw', 'paal', at(0, y0 + g.tip + rodLength(LIB.blauw), 0))
  let y = y0 + g.R
  const seat = (l: number) => { y += l; return at(0, y - l / 2, 0) }
  b.next().on('r1', 'ring-blauw', seat(L['ring-blauw']), UP).on('r2', 'ring-grijs', seat(L['ring-grijs']), UP)
  b.next().on('r3', 'ring-blauw', seat(L['ring-blauw']), UP).on('r4', 'ring-blauw', seat(L['ring-blauw']), UP).on('r5', 'ring-grijs', seat(L['ring-grijs']), UP).on('r6', 'ring-blauw', seat(L['ring-blauw']), UP)
  const crown = seat(g.t), yc = crown[1], cap = seat(L.dop)
  b.next().c('kroon', 'c-wit', crown, { normal: UP, dir: X })
  b.next().on('knop', 'dop', cap, UP)
  for (const s of [-1, 1]) b.next().r('roze', 'kroon', 'top' + s).fan('top' + s, 'k-schuif', at(s, yc, 0), UP, scale(X, -s)).r('i-zwart', 'top' + s, 'boog' + s).fan('boog' + s, 'k-lichtgrijs', at(s / 2, yc + 0.5, 0), scale(X, -s), p(0, -1))
  b.next().r('i-geel', 'boog-1', 'boog1')

  // Four arms with a seat: two yellow frames and two with stars.
  for (const [i, sx, sz] of [[1, 1, 1], [2, -1, 1], [3, -1, -1], [4, 1, -1]]) {
    const u = norm([sx, 0, sz]), v = cross(u, UP), n = 'arm' + i
    const q = (a: number, c: number, h = 0) => add(add(add(crown, scale(u, a)), scale(v, c)), p(0, h))
    const yb = -1 - H, D = p(0, -1)
    b.section(n, () => {
      const seatHub = () => b.fan(n + 'zit', 'k-schuif', q(2, 0, yb), v, u).fan(n + 'zit2', 'k-schuif', q(2, 0, yb), neg(v), UP)
      b.next(); seatHub()
      if (i % 2) {
        for (const s of [1, -1]) {
          const z = scale(v, s)
          b.next().r('i-zwart', s > 0 ? n + 'zit' : n + 'zit2', `${n}a${s}`).fan(`${n}a${s}`, 'k-geel', q(2, s * H, yb), neg(z), u)
          b.r('i-zwart', `${n}a${s}`, `${n}b${s}`).fan(`${n}b${s}`, 'k-geel', q(2 + H, s * H, yb), neg(z), neg(u))
        }
        b.next().r('i-geel', n + 'zit', n + 'b1').r('i-geel', n + 'zit', n + 'b-1').r('i-grijs', n + 'b1', n + 'b-1')
      } else {
        const star = (id: string, c: Vec3, normal: Vec3, notch: Vec3) => b.c(id, 'k-grijs', c, { normal, dir: notchTo(normal, notch) })
        for (const s of [1, -1]) {
          b.next().r('i-zwart', s > 0 ? n + 'zit' : n + 'zit2', `${n}a${s}`)
          const c = q(2, s * H, yb), notch = s > 0 ? v : neg(u)
          star(`${n}a${s}`, c, UP, notch); star(`${n}c${s}`, c, cross(notch, UP), neg(notch))
        }
        b.next().r('i-zwart', n + 'zit', n + 'r').fan(n + 'r', 'k-rood', q(2 + H, 0, yb), v, neg(u))
        for (const s of [1, -1]) b.next().r('i-zwart', `${n}a${s}`, `${n}b${s}`).c(`${n}b${s}`, 'k-zwart', q(2 + H, s * H, yb), { normal: UP, dir: u }).r('i-zwart', n + 'r', `${n}b${s}`)
      }
      b.next().r('i-zwart', n + 'zit2', n + 'k').fan(n + 'k', 'k-lichtgrijs', q(2, 0, -1), D, neg(u))
      b.next().r('limoen', n + 's', n + 'k').fan(n + 's', 'c-groen', q(1, 0), neg(u), D).r('groen', n + 's', 'kroon')
    })
  }
  return b.model({ id: '16511-zweefmolen', name: 'Swing Ride', code: '16511', page: 14, view: [0.45, 0.35, 0.82] })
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
  return b.model({ ...OWN, id: 'dino', name: 'Little Dinosaur', page: 1, view: [0.22, 0.16, 0.96] })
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
  return b.model({ ...OWN, id: 'luchtballon', name: 'Little Hot Air Balloon', page: 2 })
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
  return b.model({ ...OWN, id: 'camera', name: 'Little Camera', page: 3, view: [0.42, 0.22, 0.88] })
}

/** Ferris wheel: a big turning wheel with four gondolas between two stands. */
function smallFerrisWheel(): Model3D {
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
  return b.model({ ...OWN, id: 'reuzenrad', name: 'Little Ferris Wheel', page: 4, view: [0.5, 0.2, 0.84] })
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
  return b.model({ ...OWN, id: 'draaimolen', name: 'Little Merry-Go-Round', page: 5, view: [0.4, 0.34, 0.85] })
}

export const MODELS_3D: Model3D[] = [iceCreamCone(), fish(), coconutTree(), rocketShip(), tyrannosaurus(), ferrisWheel(), swingRide(), dinosaur(), balloon(), camera(), smallFerrisWheel(), carousel()]

export const model3dById = (id: string) => MODELS_3D.find((m) => m.id === id)

/** 3D versions of the models on the pages of one booklet model (a page can hold two). */
export const models3dFor = (code: string | undefined, from: number, to = from) =>
  code ? MODELS_3D.filter((m) => m.code === code && m.page >= from && m.page <= to) : []
