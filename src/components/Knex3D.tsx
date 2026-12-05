import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { bounds, connectorById, frameOf, partsFor, rodDirections, rodEnds, type Model3D, type Vec3 } from '../lib/knex3d'

// three.js view of a K'NEX model. Drag to turn it all the way round, pinch or
// scroll to zoom. Parts of earlier steps stand still, the parts of this step
// fly in and glow, later parts are not there yet. Step steps+1 = finished.

export interface Knex3DHandle { reset(): void }

const v = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2])
const Y = new THREE.Vector3(0, 1, 0)

interface Piece { step: number; obj: THREE.Object3D; mats: THREE.MeshStandardMaterial[]; from: THREE.Vector3 }

function material(color: string) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.02, transparent: true })
}

/** A cylinder from a to b. */
function stick(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 18) {
  const d = b.clone().sub(a)
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), mat)
  m.position.copy(a).addScaledVector(d, 0.5)
  m.quaternion.setFromUnitVectors(Y, d.normalize())
  m.castShadow = true
  return m
}

function buildPieces(model: Model3D): Piece[] {
  const pieces: Piece[] = []
  const map = connectorById(model)
  const hub = (id: string | Vec3) => {
    if (typeof id !== 'string') return 0
    const c = map.get(id)!
    const p = model.parts[c.part]
    if (p.kind === 'adapter' || p.kind === 'spacer') return 0.1
    if (p.kind === 'hub') return 0.12
    return p.size === 'groot' ? 0.15 : 0.11
  }

  for (const r of model.rods) {
    const part = model.parts[r.part]
    const [pa, pb] = rodEnds(model, r, map)
    const a = v(pa), b = v(pb)
    const dir = b.clone().sub(a).normalize()
    // The rod ends just inside the connector's hub.
    const a2 = a.clone().addScaledVector(dir, hub(r.from) * 0.55)
    const b2 = b.clone().addScaledVector(dir, -hub(r.to) * 0.55)
    const rad = part.size === 'groot' ? 0.055 : 0.042
    const mat = material(part.color)
    const g = new THREE.Group()
    g.add(stick(a2, b2, rad, mat))
    // Small rims near both ends, like the real rods.
    for (const [end, s] of [[a2, 1], [b2, -1]] as const) {
      const p = end.clone().addScaledVector(dir, s * 0.06)
      g.add(stick(p.clone().addScaledVector(dir, -0.018), p.clone().addScaledVector(dir, 0.018), rad * 1.35, mat))
    }
    pieces.push({ step: r.step, obj: g, mats: [mat], from: new THREE.Vector3() })
  }

  for (const c of model.connectors) {
    const part = model.parts[c.part]
    const mat = material(part.color)
    const g = new THREE.Group()
    const { normal, dir } = frameOf(model, c)
    const axisTo = (a: Vec3) => g.quaternion.setFromUnitVectors(Y, v(a).normalize())
    if (part.kind === 'wheel' || part.kind === 'spacer' || part.kind === 'cap') {
      // Round parts on a rod: wheel, ring, cap.
      const [r, h] = part.kind === 'wheel' ? [0.5, 0.22] : part.kind === 'cap' ? [0.1, 0.16] : part.size === 'groot' ? [0.12, 0.22] : [0.1, 0.09]
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, part.kind === 'wheel' ? 48 : 20), mat)
      m.castShadow = true
      g.add(m)
      if (part.kind === 'wheel') {
        // Rim and hub, so it reads as a wheel.
        const dark = material('#7d8187')
        const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 10, 48), dark)
        rim.rotation.x = Math.PI / 2
        const hubm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, h + 0.04, 20), dark)
        g.add(rim, hubm)
      }
      axisTo(c.axis ?? [0, 1, 0])
    } else if (part.kind === 'hub') {
      // A 3D connector: a ball with a claw towards every rod.
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), mat)
      ball.castShadow = true
      g.add(ball)
      for (const d of rodDirections(model, c)) {
        const claw = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), mat)
        claw.position.copy(v(d).multiplyScalar(0.15))
        claw.quaternion.setFromUnitVectors(Y, v(d))
        g.add(claw)
      }
    } else if (part.kind === 'adapter') {
      // A small clip around the meeting point of two rods.
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.26, 0.11), mat)
      box.castShadow = true
      g.add(box)
      g.quaternion.setFromUnitVectors(Y, v(dir))
    } else {
      const r = part.size === 'groot' ? 0.15 : 0.11
      const t = 0.07
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 28), mat)
      disc.castShadow = true
      g.add(disc)
      // Claws for every slot, in the plane of the connector (local x–z plane),
      // turned so that the rods sit in slots.
      const nn = v(normal), xx = v(dir), yy = new THREE.Vector3().crossVectors(nn, xx)
      const used = rodDirections(model, c).filter((d) => Math.abs(v(d).dot(nn)) < 0.99)
        .map((d) => Math.round((Math.atan2(v(d).dot(yy), v(d).dot(xx)) * 180) / Math.PI / 45) * 45)
      const slotsOf = part.slots ?? [0]
      const turn = [0, 45, 90, 135, 180, 225, 270, 315].find((o) =>
        used.every((a) => slotsOf.some((sl) => (((sl + o - a) % 360) + 360) % 360 === 0))) ?? 0
      for (const angle of slotsOf.map((sl) => sl + turn)) {
        const rad = (angle * Math.PI) / 180
        const claw = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, t, 0.05), mat)
        claw.position.set(Math.cos(rad) * r * 1.2, 0, -Math.sin(rad) * r * 1.2)
        claw.rotation.y = rad
        claw.castShadow = true
        g.add(claw)
      }
      // Local y = normal, local x = slot 0, local -z = slot 90.
      const n = v(normal), x = v(dir)
      const z = new THREE.Vector3().crossVectors(x, n)
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z))
    }
    g.position.copy(v(c.at))
    pieces.push({ step: c.step, obj: g, mats: [mat], from: new THREE.Vector3() })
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

/** Small picture of a part, for the parts list. */
export function PartIcon({ part }: { part: Model3D['parts'][string] }) {
  if (part.kind === 'rod') {
    const w = part.size === 'groot' ? 52 : 34
    return (
      <svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true">
        <rect x={(56 - w) / 2} y="6" width={w} height="8" rx="4" fill={part.color} stroke="rgb(0 0 0 / .25)" />
      </svg>
    )
  }
  if (part.kind === 'wheel') {
    return <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true"><circle r="12" fill={part.color} stroke="#7d8187" strokeWidth="3" /><circle r="4" fill="#7d8187" /></svg>
  }
  if (part.kind === 'spacer' || part.kind === 'cap') {
    return <svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true"><rect x="20" y="3" width="16" height="14" rx={part.kind === 'cap' ? 6 : 3} fill={part.color} stroke="rgb(0 0 0 / .25)" /></svg>
  }
  if (part.kind === 'hub') {
    return (
      <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true">
        {[0, 45, 90, 135].map((a) => { const r = (a * Math.PI) / 180; return <line key={a} x1={-Math.cos(r) * 12} y1={Math.sin(r) * 12} x2={Math.cos(r) * 12} y2={-Math.sin(r) * 12} stroke={part.color} strokeWidth="4" strokeLinecap="round" /> })}
        <circle r="7" fill={part.color} stroke="rgb(0 0 0 / .25)" />
      </svg>
    )
  }
  if (part.kind === 'adapter') {
    return <svg viewBox="0 0 56 20" width="56" height="20" aria-hidden="true"><rect x="20" y="2" width="16" height="16" rx="3" fill={part.color} stroke="rgb(0 0 0 / .25)" /></svg>
  }
  const slots = part.slots ?? [0]
  return (
    <svg viewBox="-14 -14 28 28" width="40" height="40" aria-hidden="true">
      {slots.map((a) => {
        const r = (a * Math.PI) / 180
        return <line key={a} x1="0" y1="0" x2={Math.cos(r) * 12} y2={-Math.sin(r) * 12} stroke={part.color} strokeWidth="5" strokeLinecap="round" />
      })}
      <circle r="6.5" fill={part.color} stroke="rgb(0 0 0 / .25)" />
      <circle r="2" fill="rgb(0 0 0 / .2)" />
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
