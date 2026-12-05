import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { bounds, connectorById, frameOf, partsFor, rodDirections, rodEnds, type Model3D, type Part, type Vec3 } from '../lib/knex3d'
import { connectorOutline, DIMS, holeOutline, rodProfile, svgPath } from '../lib/partShapes'

// three.js view of a K'NEX model. Drag to turn it all the way round, pinch or
// scroll to zoom. Parts of earlier steps stand still, the parts of this step
// fly in and glow, later parts are not there yet. Step steps+1 = finished.

export interface Knex3DHandle { reset(): void }

const v = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2])
const Y = new THREE.Vector3(0, 1, 0)

interface Piece { step: number; obj: THREE.Object3D; mats: THREE.MeshStandardMaterial[]; from: THREE.Vector3 }

function material(color: string, rough = 0.36) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, transparent: true })
}

const shade = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; return m }

/** Turns a 2D outline into a flat connector with rounded edges. */
function connectorGeometry(part: Part): THREE.BufferGeometry {
  const size = part.size
  const { t } = DIMS[size]
  const shape = new THREE.Shape(connectorOutline(part.slots ?? [0], size).map(([x, y]) => new THREE.Vector2(x, y)))
  shape.holes.push(new THREE.Path(holeOutline(size).map(([x, y]) => new THREE.Vector2(x, y))))
  const bevel = size === 'groot' ? 0.012 : 0.009
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: t - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.004, bevelSegments: 3, curveSegments: 4,
  })
  geo.translate(0, 0, -(t - 2 * bevel) / 2)
  geo.rotateX(-Math.PI / 2) // shape x → local x, shape y → local −z, thickness → local y
  geo.computeVertexNormals()
  return geo
}

/** A ring or bushing on a rod: a tube with a hole, along local y. */
function ringGeometry(rIn: number, rOut: number, h: number, phi = Math.PI * 2) {
  const e = Math.min(0.012, h / 4)
  const prof = [
    [rIn, -h / 2], [rOut - e, -h / 2], [rOut, -h / 2 + e], [rOut, h / 2 - e], [rOut - e, h / 2], [rIn, h / 2], [rIn, -h / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(prof, 28, 0, phi)
}

function buildPieces(model: Model3D): Piece[] {
  const pieces: Piece[] = []
  const map = connectorById(model)
  const geos = new Map<string, THREE.BufferGeometry>()
  const cached = (key: string, make: () => THREE.BufferGeometry) => {
    let g = geos.get(key)
    if (!g) { g = make(); geos.set(key, g) }
    return g
  }

  /** How far a rod end stops short of the point it is attached to. */
  const inset = (id: string | Vec3, along: THREE.Vector3) => {
    if (typeof id !== 'string') return 0
    const c = map.get(id)!
    const p = model.parts[c.part]
    if (p.kind === 'connector') {
      const { normal } = frameOf(model, c)
      // Through the centre hole: poke out a little on the other side.
      if (Math.abs(along.dot(v(normal))) > 0.9) return -(DIMS[p.size].t / 2 + 0.02)
      return DIMS[p.size].tip
    }
    if (p.kind === 'hub') return 0.085
    if (p.kind === 'adapter') return 0.1
    return 0
  }

  for (const r of model.rods) {
    const part = model.parts[r.part]
    const [pa, pb] = rodEnds(model, r, map)
    const a = v(pa), b = v(pb)
    const dir = b.clone().sub(a).normalize()
    const a2 = a.clone().addScaledVector(dir, inset(r.from, dir))
    const b2 = b.clone().addScaledVector(dir, -inset(r.to, dir.clone().negate()))
    const L = a2.distanceTo(b2)
    const mat = material(part.color, 0.3)
    const geo = cached(`rod:${part.size}:${L.toFixed(3)}`, () =>
      new THREE.LatheGeometry(rodProfile(L, part.size).map(([x, y]) => new THREE.Vector2(x, y)), 16))
    const m = shade(new THREE.Mesh(geo, mat))
    m.position.copy(a2)
    m.quaternion.setFromUnitVectors(Y, dir)
    const g = new THREE.Group()
    g.add(m)
    pieces.push({ step: r.step, obj: g, mats: [mat], from: new THREE.Vector3() })
  }

  for (const c of model.connectors) {
    const part = model.parts[c.part]
    const mat = material(part.color)
    const mats = [mat]
    const g = new THREE.Group()
    const { normal, dir } = frameOf(model, c)
    const axisTo = (a: Vec3) => g.quaternion.setFromUnitVectors(Y, v(a).normalize())
    const rodR = DIMS.groot.rod
    if (part.kind === 'wheel') {
      // Grey wheel with a dark tyre, a raised axle boss and holes in the disc.
      const dark = material('#2d2f33', 0.7)
      mats.push(dark)
      const tyre = shade(new THREE.Mesh(cached('tyre', () => new THREE.TorusGeometry(0.42, 0.085, 14, 56)), dark))
      tyre.rotation.x = Math.PI / 2
      const disc = shade(new THREE.Mesh(cached('wheel-disc', () => ringGeometry(0.06, 0.36, 0.1)), mat))
      const boss = shade(new THREE.Mesh(cached('wheel-boss', () => ringGeometry(rodR + 0.004, 0.11, 0.24)), mat))
      g.add(tyre, disc, boss)
      for (let i = 0; i < 6; i++) {
        const hole = new THREE.Mesh(cached('wheel-hole', () => new THREE.CylinderGeometry(0.045, 0.045, 0.104, 16)), dark)
        const a = (i * Math.PI) / 3
        hole.position.set(Math.cos(a) * 0.23, 0, Math.sin(a) * 0.23)
        g.add(hole)
      }
      axisTo(c.axis ?? [0, 1, 0])
    } else if (part.kind === 'spacer') {
      const geo = part.id === 'ring-grijs' ? cached('bus', () => ringGeometry(rodR + 0.004, 0.085, 0.2))
        : part.id.startsWith('klem') ? cached('klem', () => ringGeometry(DIMS.klein.rod + 0.003, 0.07, 0.07, Math.PI * 1.7))
          : cached('ring', () => ringGeometry(DIMS.klein.rod + 0.003, 0.085, 0.05))
      if (part.id.startsWith('klem')) mat.side = THREE.DoubleSide
      g.add(shade(new THREE.Mesh(geo, mat)))
      axisTo(c.axis ?? [0, 1, 0])
    } else if (part.kind === 'cap') {
      // A rounded cap on the end of a rod.
      const [rr, h] = part.id === 'kapje' ? [0.075, 0.09] : [0.058, 0.07]
      g.add(shade(new THREE.Mesh(cached('cap:' + part.id, () => new THREE.CapsuleGeometry(rr, h, 6, 20)), mat)))
      axisTo(c.axis ?? [0, 1, 0])
    } else if (part.kind === 'hub') {
      // A ball with a socket towards every rod.
      g.add(shade(new THREE.Mesh(cached('ball', () => new THREE.SphereGeometry(0.1, 28, 20)), mat)))
      const dark = material('#4a4d52', 0.6)
      mats.push(dark)
      for (const d of rodDirections(model, c)) {
        const sock = shade(new THREE.Mesh(cached('socket', () => ringGeometry(DIMS.klein.rod + 0.004, 0.055, 0.06)), mat))
        sock.position.copy(v(d).multiplyScalar(0.095))
        sock.quaternion.setFromUnitVectors(Y, v(d))
        g.add(sock)
      }
    } else if (part.kind === 'adapter') {
      const box = shade(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.11), mat))
      g.add(box)
      g.quaternion.setFromUnitVectors(Y, v(dir))
    } else {
      // Flat connector, turned so that its slots line up with the rods.
      const nn = v(normal), xx = v(dir), yy = new THREE.Vector3().crossVectors(nn, xx)
      const used = rodDirections(model, c).filter((d) => Math.abs(v(d).dot(nn)) < 0.99)
        .map((d) => Math.round((Math.atan2(v(d).dot(yy), v(d).dot(xx)) * 180) / Math.PI / 45) * 45)
      const slotsOf = part.slots ?? [0]
      const turn = [0, 45, 90, 135, 180, 225, 270, 315].find((o) =>
        used.every((a) => slotsOf.some((sl) => (((sl + o - a) % 360) + 360) % 360 === 0))) ?? 0
      const m = shade(new THREE.Mesh(cached('conn:' + part.id, () => connectorGeometry(part)), mat))
      m.rotation.y = (turn * Math.PI) / 180
      g.add(m)
      // Local y = normal, local x = slot 0, local -z = slot 90.
      const z = new THREE.Vector3().crossVectors(xx, nn)
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, nn, z))
    }
    g.position.copy(v(c.at))
    pieces.push({ step: c.step, obj: g, mats, from: new THREE.Vector3() })
  }
  return pieces
}

export const Knex3D = forwardRef<Knex3DHandle, { model: Model3D; step: number; className?: string }>(function Knex3D({ model, step, className }, ref) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ setStep(s: number): void; reset(): void }>(null)

  useImperativeHandle(ref, () => ({ reset: () => api.current?.reset() }), [])

  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const { center, radius } = bounds(model)
    const c = v(center)
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a4, 1.3))
    const sun = new THREE.DirectionalLight(0xffffff, 1.4)
    sun.position.set(c.x + radius * 1.5, c.y + radius * 3, c.z + radius * 2)
    sun.target.position.copy(c)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -radius * 2, right: radius * 2, top: radius * 2, bottom: -radius * 2, near: 0.1, far: radius * 10 })
    sun.shadow.radius = 4
    scene.add(sun, sun.target)

    // A soft floor shadow, just under the lowest point.
    const minY = Math.min(...model.connectors.map((k) => k.at[1])) - 0.2
    const floor = new THREE.Mesh(new THREE.CircleGeometry(radius * 3, 48), new THREE.ShadowMaterial({ opacity: 0.18 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(c.x, minY, c.z)
    floor.receiveShadow = true
    scene.add(floor)

    const camera = new THREE.PerspectiveCamera(35, 1, 0.05, radius * 40)
    const home = () => {
      // Far enough that the whole model fits, also on a narrow phone screen.
      const half = (camera.fov * Math.PI) / 360
      const fit = Math.min(Math.tan(half), Math.tan(half) * camera.aspect)
      const d = (radius * 1.12) / fit
      camera.position.copy(c).add(new THREE.Vector3(0.25, 0.17, 0.95).normalize().multiplyScalar(d))
      controls.target.copy(c)
      controls.update()
    }
    // A light on the camera: the side you look at is always lit.
    const headlight = new THREE.DirectionalLight(0xffffff, 1.3)
    headlight.position.set(0.3, 0.6, 1)
    camera.add(headlight)
    scene.add(camera)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = radius * 0.4
    controls.maxDistance = radius * 12
    controls.autoRotate = true
    controls.autoRotateSpeed = 1.6
    controls.addEventListener('start', () => { controls.autoRotate = false })

    const pieces = buildPieces(model)
    for (const p of pieces) {
      // New parts come in from outside the model, away from its centre.
      const at = p.obj.position.clone()
      const out = at.clone().sub(c)
      out.y += radius * 0.3
      if (out.lengthSq() < 1e-6) out.set(0, 1, 0)
      p.from = out.normalize().multiplyScalar(radius * 0.45)
      p.obj.userData.home = at
      scene.add(p.obj)
    }

    let current = 0, since = 0
    // The camera follows what is built so far: small base first, whole rocket at the end.
    const fly = { from: c.clone(), to: c.clone(), dFrom: 0, dTo: 0, t0: -1 }
    const fitDistance = (r: number) => {
      const half = (camera.fov * Math.PI) / 360
      return (r * 1.15) / Math.min(Math.tan(half), Math.tan(half) * camera.aspect)
    }
    const setStep = (s: number) => {
      current = s
      since = performance.now()
      const box = new THREE.Box3()
      for (const p of pieces) {
        if (p.step > s) continue
        const at = p.obj.userData.home as THREE.Vector3
        const was = p.obj.position.clone()
        p.obj.position.copy(at)
        p.obj.updateMatrixWorld(true)
        box.expandByObject(p.obj)
        p.obj.position.copy(was)
      }
      if (box.isEmpty()) return
      const sphere = box.getBoundingSphere(new THREE.Sphere())
      fly.from.copy(controls.target)
      fly.to.copy(sphere.center)
      fly.dFrom = camera.position.distanceTo(controls.target)
      fly.dTo = Math.min(controls.maxDistance, Math.max(controls.minDistance, fitDistance(Math.max(sphere.radius, radius * 0.35))))
      fly.t0 = since
    }
    api.current = { setStep, reset: () => { controls.autoRotate = false; home() } }

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / Math.max(h, 1)
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    home()

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) controls.autoRotate = false
    let raf = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const t = reduce ? 1 : Math.min(1, (now - since) / 750)
      const ease = 1 - Math.pow(1 - t, 3)
      const glow = current <= model.steps ? 0.22 + 0.18 * Math.sin(now / 260) : 0
      for (const p of pieces) {
        const home = p.obj.userData.home as THREE.Vector3
        const visible = p.step <= current
        p.obj.visible = visible
        if (!visible) continue
        const isNew = p.step === current
        p.obj.position.copy(home)
        if (isNew) p.obj.position.addScaledVector(p.from, 1 - ease)
        for (const m of p.mats) {
          m.opacity = isNew ? 0.35 + 0.65 * ease : 1
          if (isNew) m.emissive.copy(m.color); else m.emissive.set(0x000000)
          m.emissiveIntensity = isNew ? glow : 0
        }
      }
      if (fly.t0 >= 0) {
        const k = reduce ? 1 : Math.min(1, (now - fly.t0) / 700)
        const e = k * k * (3 - 2 * k)
        const dirv = camera.position.clone().sub(controls.target).normalize()
        controls.target.lerpVectors(fly.from, fly.to, e)
        camera.position.copy(controls.target).addScaledVector(dirv, fly.dFrom + (fly.dTo - fly.dFrom) * e)
        if (k >= 1) fly.t0 = -1
      }
      controls.update()
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()) }
      })
      renderer.dispose()
      renderer.domElement.remove()
      api.current = null
    }
  }, [model])

  useEffect(() => { api.current?.setStep(step) }, [step, model])

  return <div ref={host} className={className} />
})

/** Small picture of a part, for the parts list: the same shapes as in 3D. */
export function PartIcon({ part }: { part: Model3D['parts'][string] }) {
  const edge = 'rgb(0 0 0 / .28)'
  if (part.kind === 'rod') {
    // Side view: tip, groove and collar at both ends.
    const w = part.size === 'groot' ? 52 : 36, h = part.size === 'groot' ? 7 : 5
    const x0 = (56 - w) / 2, y = 10 - h / 2
    return (
      <svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true">
        <rect x={x0} y={y} width={w} height={h} rx={h / 2} fill={part.color} stroke={edge} />
        {[x0 + 5, x0 + w - 5].map((x) => <line key={x} x1={x} y1={y + 0.5} x2={x} y2={y + h - 0.5} stroke={edge} strokeWidth="1.4" />)}
        {[x0 + 8, x0 + w - 9].map((x) => <rect key={x} x={x} y={y - 1} width="1.6" height={h + 2} rx=".8" fill={part.color} stroke={edge} strokeWidth=".7" />)}
      </svg>
    )
  }
  if (part.kind === 'wheel') {
    return (
      <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true">
        <circle r="12.5" fill="#2d2f33" /><circle r="9.5" fill={part.color} stroke={edge} />
        {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={Math.cos(i * Math.PI / 3) * 6} cy={Math.sin(i * Math.PI / 3) * 6} r="1.6" fill="#2d2f33" />)}
        <circle r="2.6" fill={part.color} stroke={edge} /><circle r="1.1" fill="#2d2f33" />
      </svg>
    )
  }
  if (part.kind === 'spacer') {
    const klem = part.id.startsWith('klem')
    return (
      <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true">
        <circle r="8" fill="none" stroke={part.color} strokeWidth="6" strokeDasharray={klem ? '42 8' : undefined} transform="rotate(-70)" />
        <circle r="11" fill="none" stroke={edge} strokeWidth=".8" strokeDasharray={klem ? '57 12' : undefined} transform="rotate(-70)" />
      </svg>
    )
  }
  if (part.kind === 'cap') {
    return <svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true"><rect x="20" y="2" width="16" height="16" rx="7" fill={part.color} stroke={edge} /></svg>
  }
  if (part.kind === 'hub') {
    return (
      <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true">
        {[0, 90, 180, 270].map((a) => <rect key={a} x="6" y="-3.2" width="5.5" height="6.4" rx="1.2" fill={part.color} stroke={edge} transform={`rotate(${a})`} />)}
        <circle r="7.5" fill={part.color} stroke={edge} />
        <circle r="7.5" fill="none" stroke="rgb(255 255 255 / .5)" strokeWidth="1.5" strokeDasharray="6 40" transform="rotate(200)" />
      </svg>
    )
  }
  if (part.kind === 'adapter') {
    return <svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true"><rect x="20" y="2" width="16" height="16" rx="3" fill={part.color} stroke={edge} /></svg>
  }
  // Flat connector from the front, its slots fanned upwards.
  const slots = part.slots ?? [0]
  const mean = slots.length >= 8 ? 90 : (Math.min(...slots) + Math.max(...slots)) / 2
  const outline = connectorOutline(slots.map((s) => s + 90 - mean), part.size)
  const hole = holeOutline(part.size)
  const k = 12.5 / DIMS.groot.R * (part.size === 'groot' ? 1 : 0.85)
  return (
    <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true">
      <path d={svgPath(outline, k) + svgPath(hole, k)} fill={part.color} fillRule="evenodd" stroke={edge} strokeWidth=".8" strokeLinejoin="round" />
    </svg>
  )
}

/** For child mode: the 3D model with, below it, the parts to take (pictures and numbers only). */
export default function KidStage3D({ model, step, className }: { model: Model3D; step: number; className?: string }) {
  const parts = step >= 1 && step <= model.steps ? partsFor(model, step) : []
  return (
    <div className={'kid3d ' + (className ?? '')}>
      <Knex3D model={model} step={step} className="kid3d-canvas" />
      {parts.length > 0 && (
        <div className="kid3d-parts" aria-label="Pak deze onderdelen">
          {parts.map(({ part, count }) => (
            <span key={part.id} className="kid3d-part" aria-label={`${count} ${part.name}`}>
              <PartIcon part={part} /><b>{count}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
