import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rodLength, type Part } from '../lib/knex3d'
import { AXLE_LENGTH, connectorWalls, DIMS, prongOffset, rodEnd, rodSection, type Bar, type Size } from '../lib/partShapes'

// Meshes for K'NEX parts, with the proportions of partShapes.ts.
// Flat connectors and the adapter: front along +z, slot 0 along +x.
// Rods: along +y from tip to tip. Round parts: axis along y, centred.

const flat = (g: THREE.BufferGeometry) => {
  const n = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
  return n
}
const merge = (list: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(list.map(flat))!
  list.forEach((g) => g.dispose())
  return out
}

/** A box with chamfered edges, shaded as if they were round: 44 triangles instead of 108. */
function softBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2], pos: number[] = [], nor: number[] = []
  // Corner `s` (signs) as seen from the face along `axis`.
  const put = (s: number[], axis: number) => {
    for (let i = 0; i < 3; i++) pos.push(s[i] * (half[i] - (i === axis ? 0 : r)))
    for (let i = 0; i < 3; i++) nor.push(i === axis ? s[i] : 0)
  }
  const tri = (list: [number[], number][]) => {
    // Turn it the right way round: the normal must point away from the centre.
    const at = list.map(([s, axis]) => new THREE.Vector3(...[0, 1, 2].map((i) => s[i] * (half[i] - (i === axis ? 0 : r))) as [number, number, number]))
    const n = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0]))
    const out = list.reduce((v, [s, axis]) => v.setComponent(axis, v.getComponent(axis) + s[axis]), new THREE.Vector3())
    for (const [s, axis] of n.dot(out) > 0 ? list : [list[0], list[2], list[1]]) put(s, axis)
  }
  const sign = (a: number, va: number, b: number, vb: number, c: number, vc: number) => { const s = [0, 0, 0]; s[a] = va; s[b] = vb; s[c] = vc; return s }
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3
    for (const u of [-1, 1]) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([v, x]) => sign(a, u, b, v, c, x))
      tri([[q[0], a], [q[1], a], [q[2], a]]); tri([[q[0], a], [q[2], a], [q[3], a]])
      for (const v of [-1, 1]) {
        // The edge between faces a and b.
        const lo = sign(a, u, b, v, c, -1), hi = sign(a, u, b, v, c, 1)
        tri([[lo, a], [lo, b], [hi, b]]); tri([[lo, a], [hi, b], [hi, a]])
      }
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri([[[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]])
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
}

function wallBox({ x0, y0, x1, y1, wall }: Bar, h: number): THREE.BufferGeometry {
  const g = softBox(Math.hypot(x1 - x0, y1 - y0) + wall * 0.6, wall, h, Math.min(wall, h) * 0.24)
  g.rotateZ(Math.atan2(y1 - y0, x1 - x0))
  return g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0)
}

/** A tube with a hole, along y. */
function tube(inner: number, outer: number, h: number, bevel = 0.008): THREE.BufferGeometry {
  const pts: [number, number][] = [
    [inner, -h / 2], [outer - bevel, -h / 2], [outer, -h / 2 + bevel], [outer, h / 2 - bevel], [outer - bevel, h / 2], [inner, h / 2], [inner, -h / 2],
  ]
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 32)
}

function connector(part: Part) {
  const d = DIMS[part.size]
  const { bars, ring } = connectorWalls(part.slots ?? [0], part.size, part.notch)
  const list = bars.map((b) => wallBox(b, d.t))
  if (part.peg) list.push(new THREE.LatheGeometry(rodEnd(part.size, 1).map(([x, y]) => new THREE.Vector2(x, -y * 0.8)).reverse(), 20).rotateX(Math.PI / 2).translate(0, 0, d.t / 2 + rodEnd(part.size, 1).at(-1)![1] * 0.8))
  if (ring) list.push(tube(ring.inner, ring.outer, d.t).rotateX(Math.PI / 2))
  return merge(list)
}

/** Wide fork for a thick rod towards −x, narrow fork for a thin one towards +x. */
function adapter() {
  const g = DIMS.groot, k = DIMS.klein
  const wg = prongOffset('groot'), wk = prongOffset('klein')
  const big = -0.3, small = 0.2
  const list: THREE.BufferGeometry[] = [wallBox({ x0: 0, y0: -wg, x1: 0, y1: wg, wall: g.wall }, g.t)]
  for (const s of [-1, 1]) {
    list.push(wallBox({ x0: big, y0: s * wg, x1: 0, y1: s * wg, wall: g.wall }, g.t))
    list.push(wallBox({ x0: 0, y0: s * wg, x1: 0.07, y1: s * wk, wall: g.wall }, (g.t + k.t) / 2))
    list.push(wallBox({ x0: 0.07, y0: s * wk, x1: small, y1: s * wk, wall: k.wall }, k.t))
  }
  return merge(list)
}

function rod(part: Part) {
  const L = rodLength(part)
  const ends: Size[] = [part.size, part.toSize ?? part.size]
  const at = (s: Size): THREE.BufferGeometry => new THREE.LatheGeometry(rodEnd(s, L).map(([x, y]) => new THREE.Vector2(x, y)), 18)
  const endLen = (s: Size) => rodEnd(s, L).at(-1)![1]
  const [e0, e1] = ends.map(endLen)
  const list: THREE.BufferGeometry[] = [at(ends[0]), at(ends[1]).rotateX(Math.PI).translate(0, L, 0)]
  const shaft = (s: Size, from: number, to: number) => {
    if (to <= from) return
    const shape = new THREE.Shape(rodSection(s).map(([x, y]) => new THREE.Vector2(x, y)))
    list.push(new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, from, 0))
  }
  if (ends[0] === ends[1]) shaft(ends[0], e0 - 0.02, L - e1 + 0.02)
  else {
    // From thick to thin: a cone between the two.
    const thin = L - e1 - 0.03, cone = 0.09
    const from = Math.max(e0, Math.min(thin - cone, L * 0.62))
    shaft(ends[0], e0 - 0.02, from)
    const r0 = DIMS[ends[0]].rod * 0.97, r1 = DIMS[ends[1]].rod * 0.9
    list.push(new THREE.CylinderGeometry(r1, r0, cone, 24).translate(0, from + cone / 2, 0))
    list.push(new THREE.CylinderGeometry(r1, r1, Math.max(0.01, L - e1 - from - cone + 0.02), 24).translate(0, (from + cone + L - e1) / 2, 0))
  }
  return merge(list)
}

function wheel() {
  const list = [tube(0.46, 0.55, 0.17, 0.02), tube(0.42, 0.47, 0.1), tube(0.095, 0.15, 0.2), tube(0.15, 0.2, 0.06)]
  for (let i = 0; i < 6; i++) list.push(wallBox({ x0: 0.17, y0: 0, x1: 0.44, y1: 0, wall: 0.07 }, 0.09).rotateX(Math.PI / 2).rotateY((i * Math.PI) / 3))
  return merge(list)
}

/** Tyre around the wheel, with blocks as profile. */
function tyre() {
  const pts: [number, number][] = [[0.55, -0.085], [0.6, -0.095], [0.635, -0.06], [0.645, 0], [0.635, 0.06], [0.6, 0.095], [0.55, 0.085], [0.55, -0.085]]
  const list: THREE.BufferGeometry[] = [new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48)]
  for (let i = 0; i < 28; i++) list.push(new THREE.BoxGeometry(0.03, 0.15, 0.055).translate(0.645, 0, 0).rotateY((i * Math.PI) / 14))
  return merge(list)
}

/** Black cap: a short tube, closed on top (+y) with a cross-shaped slit. */
function cap(k: number, h: number) {
  const list = [tube(0.085, 0.13, h / k, 0.03)]
  for (let i = 0; i < 4; i++) {
    list.push(new THREE.CylinderGeometry(0.1, 0.105, 0.03, 8, 1, false, (i * Math.PI) / 2 + 0.2, Math.PI / 2 - 0.4).translate(0, h / k / 2 - 0.017, 0))
  }
  return merge(list).scale(k, k, k)
}

const cache = new Map<string, THREE.BufferGeometry>()
/** Geometry of a part; shared, so never dispose it. */
export function partGeometry(part: Part): THREE.BufferGeometry {
  let g = cache.get(part.id)
  if (!g) {
    g = part.kind === 'rod' ? rod(part)
      : part.kind === 'connector' || part.kind === 'hub' ? connector(part)
      : part.kind === 'adapter' ? adapter()
      : part.id === 'band' ? tyre()
      : part.kind === 'wheel' ? wheel()
      : part.kind === 'cap' ? (part.size === 'klein' ? cap(0.65, AXLE_LENGTH['k-dop']) : cap(1, AXLE_LENGTH.dop))
      : part.id === 'ring-blauw' ? tube(0.09, 0.135, 0.07, 0.02)
      : part.size === 'klein' ? tube(0.056, 0.085, AXLE_LENGTH[part.id]) : tube(0.09, 0.133, AXLE_LENGTH[part.id])
    cache.set(part.id, g)
  }
  return g
}

/** Glossy plastic. */
export const plastic = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0 })

/** Soft daylight all around plus one sun with a shadow. */
export function light(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  renderer.toneMapping = THREE.NoToneMapping
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  scene.environmentIntensity = 0.5
  pmrem.dispose()
}
