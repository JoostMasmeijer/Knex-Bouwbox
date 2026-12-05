// K'NEX in 3D: a model is a graph of connectors (nodes) and rods (edges).
// K'NEX has fixed geometry: connector slots sit at multiples of 45° and rod
// lengths grow by √2. So a model drawn in a booklet can be rebuilt exactly,
// and checked: every rod of one kind must have the same length and every
// angle between two rods on a connector must be a multiple of 45°.
// Plain TypeScript, no three.js: the viewer turns this into meshes.

export type Vec3 = [number, number, number]

export type PartKind = 'rod' | 'connector' | 'adapter'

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
  const dir = c.dir ? norm(c.dir) : dirs[0] ?? [1, 0, 0]
  let normal = c.normal ? norm(c.normal) : undefined
  if (!normal) {
    const other = dirs.find((d) => len(cross(dir, d)) > 1e-3)
    normal = other ? norm(cross(dir, other)) : [0, 0, 1]
  }
  return { normal, dir }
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
    lengths.set(r.part, [...(lengths.get(r.part) ?? []), len(sub(b, a))])
    if (r.step < 1 || r.step > m.steps) problems.push({ what: r.id, detail: `stap ${r.step} bestaat niet` })
  }
  for (const [part, ls] of lengths) {
    const ref = ls[0]
    if (ls.some((l) => Math.abs(l - ref) > tolerance * ref)) problems.push({ what: part, detail: `staven van één soort zijn niet even lang: ${ls.map((l) => l.toFixed(3)).join(', ')}` })
  }
  for (const c of m.connectors) {
    if (!m.parts[c.part]) problems.push({ what: c.id, detail: `onbekend onderdeel ${c.part}` })
    if (c.step < 1 || c.step > m.steps) problems.push({ what: c.id, detail: `stap ${c.step} bestaat niet` })
    const dirs = rodDirections(m, c)
    if (!dirs.length) problems.push({ what: c.id, detail: 'zit nergens aan vast' })
    const part = m.parts[c.part]
    if (part?.kind === 'adapter') {
      // An adapter joins two rods in one straight line.
      if (dirs.length === 2 && dot(dirs[0], dirs[1]) > -0.999) problems.push({ what: c.id, detail: 'staven in een klemmetje liggen niet in één lijn' })
      continue
    }
    if (part?.kind !== 'connector') continue
    const { normal } = frameOf(m, c)
    for (let i = 0; i < dirs.length; i++) {
      // Rods of a flat connector lie in its plane …
      if (Math.abs(dot(dirs[i], normal)) > 0.02) problems.push({ what: c.id, detail: 'staaf staat niet in het vlak van het verbindingsstuk' })
      for (let j = i + 1; j < dirs.length; j++) {
        // … and meet at a multiple of 45°.
        const a = deg(Math.acos(Math.max(-1, Math.min(1, dot(dirs[i], dirs[j])))))
        if (Math.abs(a / 45 - Math.round(a / 45)) > 0.03) problems.push({ what: c.id, detail: `hoek van ${a.toFixed(1)}° past niet (alleen stappen van 45°)` })
      }
    }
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
  const order: PartKind[] = ['rod', 'adapter', 'connector']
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
