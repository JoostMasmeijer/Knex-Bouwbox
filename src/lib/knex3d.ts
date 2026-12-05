// K'NEX in 3D: a model is a graph of connectors (nodes) and rods (edges).
// K'NEX has fixed geometry: connector slots sit at multiples of 45° and rod
// lengths grow by √2. So a model drawn in a booklet can be rebuilt exactly,
// and checked: every rod of one kind must have the same length and every
// angle between two rods on a connector must be a multiple of 45°.
// Plain TypeScript, no three.js: the viewer turns this into meshes.

export type Vec3 = [number, number, number]

/**
 * rod: between two connectors (or one loose end). connector: flat, slots in one plane.
 * hub: 3D connector (slots in several planes). adapter: joins two rods in one line.
 * wheel / spacer / cap: sit on a rod that runs through them (decoration, no slots).
 */
export type PartKind = 'rod' | 'connector' | 'hub' | 'adapter' | 'wheel' | 'spacer' | 'cap'
const ON_AXLE: PartKind[] = ['wheel', 'spacer', 'cap']

export interface Part {
  id: string
  kind: PartKind
  /** Dutch name, short; shown in the parts list. */
  name: string
  color: string
  /** Rods: thickness class. Connectors: size of the hub. */
  size: 'klein' | 'groot'
  /** Connectors: slot angles in degrees, in the connector's plane. */
  slots?: number[]
  /** Rods: length from connector centre to connector centre (1 = classic green rod). */
  length?: number
}

export interface Connector {
  id: string
  part: string
  at: Vec3
  step: number
  /** Plane of the connector; defaults to the plane of its rods. */
  normal?: Vec3
  /** Direction of slot 0; defaults to the first rod on it. */
  dir?: Vec3
  /** Wheels, spacers and caps: the rod they sit on (its direction is their axis). */
  axis?: Vec3
}

export interface Rod {
  id: string
  part: string
  /** Connector ids (or free points, for a loose rod end). */
  from: string | Vec3
  to: string | Vec3
  step: number
}

export interface Model3D {
  id: string
  /** Name as in the booklet (Dutch name comes from names-nl). */
  name: string
  /** Where it comes from: booklet code and page of its first step. */
  code: string
  page: number
  steps: number
  parts: Record<string, Part>
  connectors: Connector[]
  rods: Rod[]
  /** How sure we are that this matches the booklet. */
  note?: string
}

// ---- vector helpers ----
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const deg = (r: number) => (r * 180) / Math.PI

/** A point in a plane: angle in degrees from +x, towards +y. */
export const polar = (angle: number, length: number): Vec3 => {
  const r = (angle * Math.PI) / 180
  return [Math.cos(r) * length, Math.sin(r) * length, 0]
}

// ---- model helpers ----
export const connectorById = (m: Model3D) => new Map(m.connectors.map((c) => [c.id, c]))

export function endPoint(m: Model3D, end: string | Vec3, map = connectorById(m)): Vec3 {
  if (typeof end !== 'string') return end
  const c = map.get(end)
  if (!c) throw new Error(`unknown connector ${end}`)
  return c.at
}

export function rodEnds(m: Model3D, r: Rod, map = connectorById(m)): [Vec3, Vec3] {
  return [endPoint(m, r.from, map), endPoint(m, r.to, map)]
}

/** Directions (unit vectors) of the rods that sit in a connector. */
export function rodDirections(m: Model3D, c: Connector): Vec3[] {
  const map = connectorById(m)
  const out: Vec3[] = []
  for (const r of m.rods) {
    const [a, b] = rodEnds(m, r, map)
    if (r.from === c.id) out.push(norm(sub(b, a)))
    else if (r.to === c.id) out.push(norm(sub(a, b)))
  }
  return out
}

/** Orientation of a connector: its plane and where slot 0 points. */
export function frameOf(m: Model3D, c: Connector): { normal: Vec3; dir: Vec3 } {
  const dirs = rodDirections(m, c)
  const given = c.normal ?? c.axis
  if (given) {
    const normal = norm(given)
    // Slot 0: given, or the first rod in the plane (not one through the centre hole).
    const d = c.dir ?? dirs.find((x) => Math.abs(dot(x, normal)) < 0.999) ?? perpendicular(normal)
    return { normal, dir: norm(sub(d, scale(normal, dot(d, normal)))) }
  }
  const dir = c.dir ? norm(c.dir) : dirs[0] ?? [1, 0, 0]
  const other = dirs.find((d) => len(cross(dir, d)) > 1e-3)
  return { normal: other ? norm(cross(dir, other)) : [0, 0, 1], dir }
}

/** Any unit vector at right angles to v. */
export function perpendicular(v: Vec3): Vec3 {
  const t: Vec3 = Math.abs(v[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  return norm(cross(v, t))
}

export interface Problem { what: string; detail: string }

/** Checks a model against K'NEX geometry. Empty list = buildable. */
export function validate(m: Model3D, tolerance = 0.02): Problem[] {
  const problems: Problem[] = []
  const map = connectorById(m)
  const lengths = new Map<string, number[]>()
  for (const r of m.rods) {
    if (!m.parts[r.part] || m.parts[r.part].kind === 'connector') problems.push({ what: r.id, detail: `geen staaf: ${r.part}` })
    for (const e of [r.from, r.to]) if (typeof e === 'string' && !map.has(e)) problems.push({ what: r.id, detail: `onbekend verbindingsstuk ${e}` })
    if (problems.length) continue
    const [a, b] = rodEnds(m, r, map)
    const l = len(sub(b, a))
    lengths.set(r.part, [...(lengths.get(r.part) ?? []), l])
    const want = m.parts[r.part].length
    if (want && Math.abs(l - want) > tolerance * want) problems.push({ what: r.id, detail: `${m.parts[r.part].name} is ${l.toFixed(3)} lang, hoort ${want.toFixed(3)}` })
    if (r.step < 1 || r.step > m.steps) problems.push({ what: r.id, detail: `stap ${r.step} bestaat niet` })
  }
  for (const [part, ls] of lengths) {
    const ref = ls[0]
    if (ls.some((l) => Math.abs(l - ref) > tolerance * ref)) problems.push({ what: part, detail: `staven van één soort zijn niet even lang: ${ls.map((l) => l.toFixed(3)).join(', ')}` })
  }
  for (const c of m.connectors) {
    if (!m.parts[c.part]) problems.push({ what: c.id, detail: `onbekend onderdeel ${c.part}` })
    if (c.step < 1 || c.step > m.steps) problems.push({ what: c.id, detail: `stap ${c.step} bestaat niet` })
    const part = m.parts[c.part]
    if (part && ON_AXLE.includes(part.kind)) continue
    const dirs = rodDirections(m, c)
    if (!dirs.length) problems.push({ what: c.id, detail: 'zit nergens aan vast' })
    if (part?.kind === 'adapter') {
      // An adapter joins two rods in one straight line.
      if (dirs.length === 2 && dot(dirs[0], dirs[1]) > -0.999) problems.push({ what: c.id, detail: 'staven in een klemmetje liggen niet in één lijn' })
      continue
    }
    if (part?.kind !== 'connector' && part?.kind !== 'hub') continue
    const { normal, dir } = frameOf(m, c)
    // A flat connector has one plane. A hub (3D) is like three flat ones at right
    // angles: every rod must lie in one of its planes.
    const planes: Vec3[] = part.kind === 'hub' ? [normal, cross(dir, normal), dir] : [normal]
    const groups: Vec3[][] = planes.map(() => [])
    for (const d of dirs) {
      // A rod straight through the centre hole is always fine.
      if (part.kind === 'connector' && Math.abs(dot(d, normal)) > 0.999) continue
      const i = planes.findIndex((pn) => Math.abs(dot(d, pn)) < 0.02)
      if (i < 0) { problems.push({ what: c.id, detail: 'staaf staat niet in het vlak van het verbindingsstuk' }); continue }
      for (let k = i; k < planes.length; k++) if (Math.abs(dot(d, planes[k])) < 0.02) groups[k].push(d)
    }
    for (const g of groups) {
      for (let i = 0; i < g.length; i++) {
        for (let j = i + 1; j < g.length; j++) {
          // … and rods in one plane meet at a multiple of 45°.
          const a = deg(Math.acos(Math.max(-1, Math.min(1, dot(g[i], g[j])))))
          if (a < 1) problems.push({ what: c.id, detail: 'twee staven in hetzelfde gaatje' })
          else if (Math.abs(a / 45 - Math.round(a / 45)) > 0.03) problems.push({ what: c.id, detail: `hoek van ${a.toFixed(1)}° past niet (alleen stappen van 45°)` })
        }
      }
    }
    // More rods than slots cannot be built.
    if (part.kind === 'connector' && part.slots && groups[0].length > part.slots.length) problems.push({ what: c.id, detail: `${groups[0].length} staven, maar maar ${part.slots.length} gaatjes` })
  }
  return problems
}

export interface PartCount { part: Part; count: number }

/** What a child needs for one step (or the whole model, step 0). Rods first, then connectors. */
export function partsFor(m: Model3D, step = 0): PartCount[] {
  const counts = new Map<string, number>()
  for (const x of [...m.rods, ...m.connectors]) {
    if (step && x.step !== step) continue
    counts.set(x.part, (counts.get(x.part) ?? 0) + 1)
  }
  const order: PartKind[] = ['rod', 'adapter', 'connector', 'hub', 'wheel', 'spacer', 'cap']
  return [...counts]
    .map(([id, count]) => ({ part: m.parts[id], count }))
    .sort((a, b) => order.indexOf(a.part.kind) - order.indexOf(b.part.kind) || a.part.name.localeCompare(b.part.name))
}

/** Centre and radius of the model, to aim the camera. */
export function bounds(m: Model3D): { center: Vec3; radius: number } {
  const pts = m.connectors.map((c) => c.at)
  const map = connectorById(m)
  for (const r of m.rods) pts.push(...rodEnds(m, r, map))
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]) }
  const center = scale(add(lo, hi), 0.5)
  return { center, radius: Math.max(...pts.map((p) => len(sub(p, center))), 0.5) }
}
