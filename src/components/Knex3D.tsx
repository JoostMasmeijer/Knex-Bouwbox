import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { bounds, connectorById, frameOf, inset, partsFor, rodEnds, slotTurn, type Model3D, type Part, type Vec3 } from '../lib/knex3d'
import { light, partGeometry, plastic } from './knexGeometry'
import { PartIcon } from './PartIcon'

// three.js view of a K'NEX model. Drag to turn it all the way round, pinch or
// scroll to zoom. As in the booklets: what is already built is pale, the new
// parts have their full colour, and a red arrow shows where they go.
// Step steps+1 = finished: full colour, turning slowly.

export interface Knex3DHandle { reset(): void }

const v = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2])
const Y = new THREE.Vector3(0, 1, 0)
const VIEW: Vec3 = [-0.12, 0.2, 0.97]

interface Piece { step: number; obj: THREE.Mesh; mat: THREE.MeshStandardMaterial; color: THREE.Color; pale: THREE.Color; home: THREE.Vector3 }

/** One mesh per part, in its place in the finished model. */
export function buildPieces(model: Model3D): Piece[] {
  const map = connectorById(model)
  const pieces: Piece[] = []
  const push = (part: Part, step: number, place: (m: THREE.Mesh) => void) => {
    const mat = plastic(part.color)
    const obj = new THREE.Mesh(partGeometry(part), mat)
    obj.castShadow = obj.receiveShadow = true
    place(obj)
    const color = mat.color.clone()
    pieces.push({ step, obj, mat, color, pale: color.clone().lerp(new THREE.Color('#fbf8ef'), 0.58), home: obj.position.clone() })
  }
  for (const r of model.rods) {
    const [a, b] = rodEnds(model, r, map).map(v)
    const dir = b.clone().sub(a).normalize()
    push(model.parts[r.part], r.step, (m) => {
      m.position.copy(a).addScaledVector(dir, inset(model, r.from, [dir.x, dir.y, dir.z], map))
      m.quaternion.setFromUnitVectors(Y, dir)
    })
  }
  for (const c of model.connectors) {
    const part = model.parts[c.part]
    push(part, c.step, (m) => {
      m.position.copy(v(c.at))
      if (part.kind === 'wheel' || part.kind === 'spacer' || part.kind === 'cap') {
        m.quaternion.setFromUnitVectors(Y, v(c.axis ?? [0, 1, 0]).normalize())
        return
      }
      const f = frameOf(model, c)
      const x = v(f.dir), z = v(f.normal)
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z))
      if (part.kind === 'connector') m.rotateZ(((slotTurn(model, c, f) ?? 0) * Math.PI) / 180)
    })
  }
  return pieces
}

/** Red arrow, like in the booklet; points along +y with its tip at 0. */
function arrow() {
  const mat = new THREE.MeshBasicMaterial({ color: '#e3141d', depthTest: false, transparent: true, toneMapped: false })
  const g = new THREE.Group()
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 20).translate(0, -0.12, 0), mat)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 12).translate(0, -0.5, 0), mat)
  head.renderOrder = stem.renderOrder = 10
  g.add(head, stem)
  g.visible = false
  return { g, mat, set(from: THREE.Vector3, to: THREE.Vector3) {
    const d = to.clone().sub(from)
    g.position.copy(to)
    g.quaternion.setFromUnitVectors(Y, d.clone().normalize())
    stem.scale.y = Math.max(0.05, d.length() - 0.2)
    stem.position.y = -0.2
  } }
}

const boxOf = (pieces: Piece[], shift?: THREE.Vector3) => {
  const box = new THREE.Box3()
  for (const p of pieces) {
    const was = p.obj.position.clone()
    p.obj.position.copy(p.home)
    if (shift) p.obj.position.add(shift)
    p.obj.updateMatrixWorld(true)
    p.obj.geometry.computeBoundingBox()
    box.union(p.obj.geometry.boundingBox!.clone().applyMatrix4(p.obj.matrixWorld))
    p.obj.position.copy(was)
  }
  return box
}

/** Camera distance at which a box fills the view, seen from direction `view`. */
function distanceFor(box: THREE.Box3, view: THREE.Vector3, fov: number, aspect: number) {
  const right = new THREE.Vector3().crossVectors(Y, view).normalize()
  const up = new THREE.Vector3().crossVectors(view, right)
  const c = box.getCenter(new THREE.Vector3())
  let d = 0
  const tan = Math.tan((fov * Math.PI) / 360)
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    const p = new THREE.Vector3(x, y, z).sub(c)
    d = Math.max(d, p.dot(view) + Math.max(Math.abs(p.dot(right)) / (tan * aspect), Math.abs(p.dot(up)) / tan))
  }
  return d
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
    renderer.shadowMap.type = THREE.PCFShadowMap
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    light(renderer, scene)
    const pieces = buildPieces(model)
    for (const p of pieces) scene.add(p.obj)
    const { radius } = bounds(model)
    const whole = boxOf(pieces)
    const c = whole.getCenter(new THREE.Vector3())
    const view = v(model.view ?? VIEW).normalize()

    const sun = new THREE.DirectionalLight(0xffffff, 1.75)
    sun.position.copy(c).add(new THREE.Vector3(-radius * 0.8, radius * 2.6, radius * 2.4))
    sun.target.position.copy(c)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -radius * 1.8, right: radius * 1.8, top: radius * 1.8, bottom: -radius * 1.8, near: 0.1, far: radius * 8 })
    sun.shadow.normalBias = 0.012
    sun.shadow.radius = 3
    scene.add(sun, sun.target)

    const floor = new THREE.Mesh(new THREE.CircleGeometry(radius * 3, 48), new THREE.ShadowMaterial({ opacity: 0.13 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(c.x, whole.min.y - 0.12, c.z)
    floor.receiveShadow = true
    scene.add(floor)
    const pointer = arrow()
    scene.add(pointer.g)

    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, radius * 60)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = 1.2
    controls.maxDistance = radius * 14
    controls.autoRotateSpeed = 1.6
    let touched = false
    controls.addEventListener('start', () => { controls.autoRotate = false; touched = true; fly.t0 = -1 })

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let current = 0, since = 0
    const away = new THREE.Vector3()
    // The camera follows what is built so far and leaves room for the new parts.
    const fly = { box: whole, from: c.clone(), dir: view.clone(), dFrom: 1, t0: -1 }
    const frame = (straight: boolean, jump: boolean) => {
      fly.from.copy(controls.target)
      fly.dFrom = camera.position.distanceTo(controls.target)
      fly.dir.copy(camera.position).sub(controls.target).normalize()
      if (straight) fly.dir.copy(view)
      fly.t0 = jump ? -1e9 : performance.now()
    }
    const setStep = (s: number) => {
      const first = current === 0
      current = s
      since = performance.now()
      const old = pieces.filter((p) => p.step < s), now = pieces.filter((p) => p.step === s)
      away.set(0, 0, 0)
      pointer.g.visible = false
      const box = boxOf([...old, ...now])
      if (old.length && now.length) {
        // New parts wait beside the model: outwards from it, and a bit to the front.
        const a = boxOf(old).getCenter(new THREE.Vector3()), b = boxOf(now).getCenter(new THREE.Vector3())
        away.copy(b).sub(a)
        away.addScaledVector(view, -away.dot(view))
        if (away.length() < 0.15) away.set(1, 0.25, 0)
        away.normalize().multiplyScalar(0.85).addScaledVector(view, 0.35)
        pointer.set(b.clone().add(away), b)
        box.union(boxOf(now, away))
      }
      if (box.isEmpty()) return
      box.expandByScalar(Math.max(0.06, (1.7 - Math.max(...box.getSize(new THREE.Vector3()).toArray())) / 2))
      fly.box = box
      frame(!touched, first || reduce)
      controls.autoRotate = s > model.steps && !reduce && !touched
    }
    api.current = { setStep, reset: () => { touched = false; controls.autoRotate = false; frame(true, reduce) } }

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      if (current && !touched) frame(true, true)
    }
    camera.position.copy(c).addScaledVector(view, radius * 5)
    controls.target.copy(c)
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()

    let raf = 0
    const smooth = (k: number) => k * k * (3 - 2 * k)
    const clamp = (k: number) => Math.min(1, Math.max(0, k))
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      // Wait beside the model with the arrow, slide in, rest; three times, then stay.
      const t = now - since, round = 4200
      const still = reduce || away.lengthSq() === 0 || t > round * 3
      const u = still ? 1 : smooth(clamp(((t % round) - 1300) / 800))
      const done = current > model.steps
      for (const p of pieces) {
        p.obj.visible = p.step <= current
        if (!p.obj.visible) continue
        const isNew = p.step === current
        p.obj.position.copy(p.home)
        if (isNew) p.obj.position.addScaledVector(away, 1 - u)
        p.mat.color.copy(isNew || done ? p.color : p.pale)
      }
      pointer.g.visible = !still && u < 0.98
      pointer.mat.opacity = clamp(1.2 - u * 1.2)
      if (fly.t0 !== -1) {
        const k = smooth(clamp((now - fly.t0) / 650))
        controls.target.lerpVectors(fly.from, fly.box.getCenter(new THREE.Vector3()), k)
        const d = Math.min(controls.maxDistance, Math.max(controls.minDistance, distanceFor(fly.box, fly.dir, camera.fov, camera.aspect) * 1.07))
        camera.position.copy(controls.target).addScaledVector(fly.dir, fly.dFrom + (d - fly.dFrom) * k)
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
      pieces.forEach((p) => p.mat.dispose()) // geometries are shared
      scene.environment?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      api.current = null
    }
  }, [model])

  useEffect(() => { api.current?.setStep(step) }, [step, model])

  return <div ref={host} className={className} />
})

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
