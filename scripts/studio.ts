// Runs in the browser (vite dev server) for scripts/pictures.mjs: renders the
// model pictures and the app icon from the same 3D parts the app uses.
import * as THREE from 'three'
import { light, partGeometry, plastic } from '../src/components/knexGeometry'
import { modelPicture } from '../src/components/knexPictures'
import { MODELS_3D } from '../src/data/models3d'
import { PARTS } from '../src/data/parts'
import { DIMS } from '../src/lib/partShapes'

const dataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b) })
export const ids = () => MODELS_3D.map((m) => m.id)
export const picture = async (id: string) => dataUrl(await modelPicture(MODELS_3D.find((m) => m.id === id)!, 960, 760))

export interface IconSpec { hub: string; rods: [number, string][]; bg?: string; zoom: number; tilt: [number, number, number]; at?: [number, number] }
export function icon(s: IconSpec, px = 1024): string {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(px, px)
  renderer.shadowMap.enabled = true
  const scene = new THREE.Scene()
  light(renderer, scene)
  const g = new THREE.Group()
  const add = (part: string) => { const m = new THREE.Mesh(partGeometry(PARTS[part]), plastic(PARTS[part].color)); m.castShadow = m.receiveShadow = true; g.add(m); return m }
  add(s.hub)
  for (const [deg, part] of s.rods) {
    const a = (deg * Math.PI) / 180, m = add(part)
    m.position.set(Math.cos(a) * DIMS[PARTS[s.hub].size].tip, Math.sin(a) * DIMS[PARTS[s.hub].size].tip, 0)
    m.rotation.z = a - Math.PI / 2
  }
  g.rotation.set(...s.tilt)
  scene.add(g)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.22 }))
  back.position.z = -0.32
  back.receiveShadow = true
  scene.add(back)
  const sun = new THREE.DirectionalLight(0xffffff, 1.9)
  sun.position.set(-2, 3.2, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 6
  scene.add(sun)
  const z = s.zoom, [x, y] = s.at ?? [0, 0]
  const cam = new THREE.OrthographicCamera(-z, z, z, -z, 0.1, 50)
  cam.position.set(x, y, 10)
  renderer.render(scene, cam)
  const out = document.createElement('canvas')
  out.width = out.height = px
  const c = out.getContext('2d')!
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, px, px) }
  c.drawImage(renderer.domElement, 0, 0)
  renderer.dispose()
  return out.toDataURL('image/png')
}
