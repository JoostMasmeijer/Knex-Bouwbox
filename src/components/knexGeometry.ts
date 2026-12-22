import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rodLength, type Part } from '../lib/knex3d'
import { connectorWalls, DIMS, prongOffset, rodEnd, rodSection, type Bar, type Size } from '../lib/partShapes'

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

function wallBox({ x0, y0, x1, y1, wall }: Bar, h: number): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(Math.hypot(x1 - x0, y1 - y0) + wall * 0.6, wall, h, 1, Math.min(wall, h) * 0.24)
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
  const { bars, ring } = connectorWalls(part.slots ?? [0], part.size)
  const list = bars.map((b) => wallBox(b, d.t))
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
  const at = (s: Size): THREE.BufferGeometry => new THREE.LatheGeometry(rodEnd(s, L).map(([x, y]) => new THREE.Vector2(x, y)), 24)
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
function cap() {
  const list = [tube(0.085, 0.13, 0.27, 0.03).translate(0, 0, 0)]
  for (let i = 0; i < 4; i++) {
    list.push(new THREE.CylinderGeometry(0.1, 0.105, 0.03, 8, 1, false, (i * Math.PI) / 2 + 0.2, Math.PI / 2 - 0.4).translate(0, 0.118, 0))
  }
  return merge(list)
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
      : part.kind === 'cap' ? cap()
      : part.id === 'ring-grijs' ? tube(0.09, 0.133, 0.26) : tube(0.09, 0.135, 0.07, 0.02)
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
