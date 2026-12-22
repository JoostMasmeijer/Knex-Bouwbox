import * as THREE from 'three'
import { DIMS } from '../lib/partShapes'
import type { Model3D, Part, Vec3 } from '../lib/knex3d'
import { light, partGeometry, plastic } from './knexGeometry'
import { has3D } from '../lib/webgl'
import { buildPieces } from './Knex3D'

// Still pictures made from the 3D parts: for the "take these" list (all to the
// same scale, so a child can pick the rod of the right length) and for cards.

let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene } | undefined
function getStudio() {
  if (!studio) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    const scene = new THREE.Scene()
    light(renderer, scene)
    const sun = new THREE.DirectionalLight(0xffffff, 1.7)
    sun.position.set(-2, 4, 5)
    scene.add(sun)
    studio = { renderer, scene }
  }
  return studio
}

export interface PartPicture { url: string; /** Size in units (1 = green rod, centre to centre). */ w: number; h: number }
const parts = new Map<string, PartPicture>()

export function partPicture(part: Part): PartPicture {
  const hit = parts.get(part.id)
  if (hit) return hit
  if (!has3D()) return { url: '', w: 1, h: 0.6 }
  const { renderer, scene } = getStudio()
  const mesh = new THREE.Mesh(partGeometry(part), plastic(part.color))
  const holder = new THREE.Group()
  holder.add(mesh)
  if (part.kind === 'rod') mesh.rotation.z = -Math.PI / 2
  else if (part.kind === 'connector') {
    // Flat side down, as in the parts list of the booklet.
    if (part.slots?.length === 4) mesh.rotation.z = Math.PI / 4
    holder.rotation.x = -0.5
  } else if (part.kind === 'adapter') holder.rotation.x = -0.5
  else holder.rotation.x = part.kind === 'wheel' ? 0.95 : 0.55
  scene.add(holder)
  holder.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(holder, true)
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3())
  const w = size.x + 0.04, h = size.y + 0.04
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 20)
  cam.position.set(mid.x, mid.y, mid.z + 5)
  const px = Math.min(260, 700 / w)
  renderer.setPixelRatio(1)
  renderer.setSize(Math.round(w * px), Math.round(h * px))
  renderer.render(scene, cam)
  const out = { url: renderer.domElement.toDataURL('image/png'), w, h }
  scene.remove(holder)
  mesh.material.dispose()
  parts.set(part.id, out)
  return out
}

/** The finished model on white, for the cards. */
export function modelPicture(model: Model3D, w = 640, h = 520): Promise<Blob> {
  const { renderer, scene } = getStudio()
  const pieces = buildPieces(model)
  pieces.forEach((p) => scene.add(p.obj))
  const view = new THREE.Vector3(...(model.view ?? ([-0.12, 0.2, 0.97] as Vec3))).normalize()
  const box = new THREE.Box3()
  pieces.forEach((p) => box.expandByObject(p.obj))
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3())
  const cam = new THREE.PerspectiveCamera(20, w / h, 0.1, 200)
  const tan = Math.tan((20 * Math.PI) / 360)
  const d = Math.max(size.y / 2 / tan, size.x / 2 / (tan * (w / h))) * 1.12 + size.z / 2 + DIMS.groot.t
  cam.position.copy(c).addScaledVector(view, d)
  cam.lookAt(c)
  renderer.setPixelRatio(1)
  renderer.setSize(w, h)
  renderer.render(scene, cam)
  pieces.forEach((p) => { scene.remove(p.obj); p.mat.dispose() })
  return new Promise((ok, no) => renderer.domElement.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'))
}
