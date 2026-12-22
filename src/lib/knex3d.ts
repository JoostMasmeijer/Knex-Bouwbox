// K'NEX in 3D: a model is a graph of connectors (nodes) and rods (edges).
// K'NEX has fixed geometry: connector slots sit at multiples of 45° and rod
// lengths grow by √2. So a model drawn in a booklet can be rebuilt exactly,
// and checked: every rod of one kind must have the same length and every
// angle between two rods on a connector must be a multiple of 45°.
// Plain TypeScript, no three.js: the viewer turns this into meshes.

import { AXLE_LENGTH, DIMS, type Size } from './partShapes'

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
  size: Size
  /** Connectors: slot angles in degrees, in the connector's plane. */
  slots?: number[]
  /** Rods: length from connector centre to connector centre (1 = classic green rod). */
  length?: number
  /** Direction (degrees) of the opening that slides into another connector. */
  notch?: number
  /** Has a small peg standing on its round end. */
  peg?: boolean
  /** Rods from thick to thin: the thickness at the `to` end. */
  toSize?: Size
  /** Number in the parts list of the booklet. */
  no?: string
}

export interface Connector {
  /** Loose section it belongs to (see Model3D.joins). */
  mod?: string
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
  mod?: string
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
  /** For our own designs: the box it can be built with. */
  box?: string
  steps: number
  parts: Record<string, Part>
  connectors: Connector[]
  rods: Rod[]
  /** How sure we are that this matches the booklet. */
  note?: string
  /** Loose sections (a leg, the head): built apart, clicked on in `step`, onto the body or `into` another section. */
  joins?: Record<string, { step: number; into?: string }>
  /** Two models on one page (IJshoorntje, Vis): 0 is the first, 1 the second. */
  part?: number
  /** From which side to look first (direction from the model to the eye). */
  view?: Vec3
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

interface Clip { rod: Rod; dir: Vec3; at: number }

/** Rods clicked sideways into a flat connector or an adapter: they stand upright on it. */
export function sideClips(m: Model3D, c: Connector, f = frameOf(m, c), map = connectorById(m)): Clip[] {
  const p = m.parts[c.part]
  if (p.kind !== 'connector' && p.kind !== 'adapter') return []
  const out: Clip[] = []
  for (const rod of m.rods) {
    const [a, b] = rodEnds(m, rod, map)
    const d = norm(sub(b, a))
    if (Math.abs(dot(d, f.normal)) < 0.99) continue
    const at = dot(sub(c.at, a), d)
    if (at < -0.05 || at > len(sub(b, a)) + 0.05) continue
    const v = sub(add(a, scale(d, at)), c.at), l = len(v)
    const ok = p.kind === 'adapter' ? l > 0.1 && l < 0.17 : Math.abs(l - DIMS[p.size].clip) < 0.02 && m.parts[rod.part].size === p.size
    if (ok) out.push({ rod, dir: scale(v, 1 / l), at })
  }
  return out
}

/** Angles (degrees, multiples of 45) of the rods in a flat connector, seen in its own frame. */
function usedSlots(m: Model3D, c: Connector, f = frameOf(m, c)): number[] {
  const y = cross(f.normal, f.dir)
  return rodDirections(m, c).filter((d) => Math.abs(dot(d, f.normal)) < 0.99)
    .concat(sideClips(m, c, f).map((x) => x.dir))
    .map((d) => Math.round(deg(Math.atan2(dot(d, y), dot(d, f.dir))) / 45) * 45)
}

/** How far to turn a flat connector (degrees) so that every rod sits in a slot; undefined = impossible. */
export function slotTurn(m: Model3D, c: Connector, f = frameOf(m, c)): number | undefined {
  const slots = m.parts[c.part].slots ?? [0]
  const used = usedSlots(m, c, f)
  // A given direction fixes slot 0; otherwise any turn will do.
  const turns = c.dir ? [0] : [0, 45, 90, 135, 180, 225, 270, 315]
  return turns.find((o) => used.every((a) => slots.some((s) => (((s + o - a) % 360) + 360) % 360 === 0)))
}

/** How far a rod's tip stays away from the point it is attached to. */
export function inset(m: Model3D, end: string | Vec3, along: Vec3, map = connectorById(m)): number {
  if (typeof end !== 'string') return 0
  const c = map.get(end)!
  const p = m.parts[c.part]
  if (p.kind === 'hub') return DIMS[p.size].tip
  if (p.kind !== 'connector') return 0
  return Math.abs(dot(along, frameOf(m, c).normal)) > 0.99 ? 0 : DIMS[p.size].tip
}

/** Real length of a rod, tip to tip. */
export const rodLength = (p: Part) => (p.length ?? 1) - DIMS[p.size].tip - DIMS[p.toSize ?? p.size].tip

interface Seat { c: Connector; at: number; half: number }

/** Everything threaded onto a rod (through its centre hole), by place along the rod. */
function threaded(m: Model3D, r: Rod, map = connectorById(m)): { seats: Seat[]; length: number } {
  const [a, b] = rodEnds(m, r, map)
  const d = norm(sub(b, a)), length = len(sub(b, a))
  const seats: Seat[] = []
  for (const c of m.connectors) {
    const p = m.parts[c.part]
    const round = ON_AXLE.includes(p.kind)
    if (!round && p.kind !== 'connector') continue
    const axis = round ? norm(c.axis ?? [0, 1, 0]) : frameOf(m, c).normal
    if (Math.abs(dot(axis, d)) < 0.99) continue
    const rel = sub(c.at, a), at = dot(rel, d)
    if (len(sub(rel, scale(d, at))) > 0.02) continue
    const half = (AXLE_LENGTH[p.id] ?? DIMS[p.size].t) / 2
    // A cap may stick out past the end of the rod, but must hold on to it.
    const room = p.kind === 'cap' ? half * 0.6 : -half * 0.6
    if (at < -room || at > length + room) continue
    seats.push({ c, at, half })
  }
  for (const c of m.connectors) {
    const hit = sideClips(m, c, undefined, map).find((x) => x.rod === r)
    if (hit) seats.push({ c, at: hit.at, half: DIMS[m.parts[c.part].kind === 'adapter' ? 'klein' : m.parts[c.part].size].t / 2 })
  }
  return { seats: seats.sort((x, y) => x.at - y.at), length }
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
    const part = m.parts[r.part]
    if (part.length) {
      // Tip to tip, as in reality: what is left between the two attachments.
      const d = norm(sub(b, a))
      const room = l - inset(m, r.from, d, map) - inset(m, r.to, d, map)
      if (Math.abs(room - rodLength(part)) > tolerance) problems.push({ what: r.id, detail: `${part.name}: ruimte ${room.toFixed(3)}, staaf ${rodLength(part).toFixed(3)}` })
      // A thin rod does not click into a big connector, or the other way round.
      for (const [e, size] of [[r.from, part.size], [r.to, part.toSize ?? part.size]] as const) {
        const c = typeof e === 'string' ? m.parts[map.get(e)!.part] : undefined
        if (c && c.kind !== 'adapter' && c.size !== size) problems.push({ what: r.id, detail: `${part.name} (${size}) past niet in ${c.name} (${c.size})` })
      }
    }
    if (r.step < 1 || r.step > m.steps) problems.push({ what: r.id, detail: `stap ${r.step} bestaat niet` })
  }
  for (const [part, ls] of lengths) {
    if (m.parts[part].length) continue // checked above, tip to tip
    const ref = ls[0]
    if (ls.some((l) => Math.abs(l - ref) > tolerance * ref)) problems.push({ what: part, detail: `staven van één soort zijn niet even lang: ${ls.map((l) => l.toFixed(3)).join(', ')}` })
  }
  // Parts on an axle: on a rod that is there, and not inside each other.
  const onRod = new Set<string>()
  if (!problems.length) for (const r of m.rods) {
    const { seats } = threaded(m, r, map)
    seats.forEach((x) => onRod.add(x.c.id))
    for (let i = 1; i < seats.length; i++) {
      const [x, y] = [seats[i - 1], seats[i]]
      // A tyre goes around a wheel.
      if (new Set([x.c.part, y.c.part]).size === 2 && [x, y].every((q) => ['wiel', 'band'].includes(q.c.part))) continue
      if (y.at - x.at < x.half + y.half - 0.015) problems.push({ what: y.c.id, detail: `zit in ${x.c.id} (te weinig ruimte op de as)` })
    }
  }
  for (const c of m.connectors) {
    if (!m.parts[c.part]) problems.push({ what: c.id, detail: `onbekend onderdeel ${c.part}` })
    if (c.step < 1 || c.step > m.steps) problems.push({ what: c.id, detail: `stap ${c.step} bestaat niet` })
    const part = m.parts[c.part]
    if (part && ON_AXLE.includes(part.kind)) {
      if (!onRod.has(c.id)) problems.push({ what: c.id, detail: `${part.name} zit niet op een staaf` })
      continue
    }
    const dirs = rodDirections(m, c)
    const slidIn = m.connectors.some((o) => o !== c && len(sub(o.at, c.at)) < 1e-6)
    const clipped = !!part && sideClips(m, c).length > 0
    if (!dirs.length && !slidIn && !clipped && !onRod.has(c.id)) problems.push({ what: c.id, detail: 'zit nergens aan vast' })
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
    if (part.kind === 'connector' && part.slots && !problems.length && slotTurn(m, c) === undefined) problems.push({ what: c.id, detail: `${part.name}: een staaf zit waar geen gaatje is` })
    // More rods than slots cannot be built.
    if (part.kind === 'connector' && part.slots && groups[0].length > part.slots.length) problems.push({ what: c.id, detail: `${groups[0].length} staven, maar maar ${part.slots.length} gaatjes` })
  }
  if (!problems.length) for (const g of looseParts(m).slice(1)) problems.push({ what: g[0], detail: `los van de rest: ${g.join(', ')}` })
  return problems
}

/** The section something belongs to when step `s` starts: a finished one is part of what it was clicked on. */
export function ownerAt(m: Model3D, mod: string | undefined, s: number): string | undefined {
  let q = mod
  while (q && m.joins?.[q] && m.joins[q].step < s) q = m.joins[q].into
  return q
}

/** What to show in step `s`: the section being worked on (none: the body) and the one clicked on now. */
export function sceneAt(m: Model3D, s: number): { on?: string; joining?: string } {
  const join = Object.entries(m.joins ?? {}).find(([, j]) => j.step === s)
  if (join) return { on: join[1].into, joining: join[0] }
  return { on: [...m.rods, ...m.connectors].find((x) => x.step === s)?.mod }
}

/** Groups of parts that hold on to each other. One group = one solid model. */
export function looseParts(m: Model3D): string[][] {
  const map = connectorById(m), up = new Map<string, string>()
  const root = (x: string): string => { const u = up.get(x) ?? x; return u === x ? x : root(u) }
  const tie = (a: string, b: string) => { up.set(root(a), root(b)) }
  for (const r of m.rods) {
    for (const e of [r.from, r.to]) if (typeof e === 'string') tie(r.id, e)
    for (const { c } of threaded(m, r, map).seats) tie(r.id, c.id)
  }
  m.connectors.forEach((c, i) => m.connectors.slice(i + 1).forEach((o) => { if (len(sub(o.at, c.at)) < 1e-6) tie(c.id, o.id) }))
  const groups = new Map<string, string[]>()
  for (const x of [...m.rods, ...m.connectors]) groups.set(root(x.id), [...(groups.get(root(x.id)) ?? []), x.id])
  return [...groups.values()].sort((a, b) => b.length - a.length)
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
  return { center, radius: Math.max(...pts.map((p) => len(sub(p, center))), 0.5) + 0.25 }
}
