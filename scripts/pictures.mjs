// Renders public/modellen/*.webp and the app icons from the 3D parts.
// Usage: npx vite --port 5199, then: node scripts/pictures.mjs   (needs playwright and python3 with Pillow)
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
await p.goto('http://localhost:5199/')
const run = (f, a) => p.evaluate(async ([f, a]) => (await import('/scripts/studio.ts'))[f](...a), [f, a])
const save = (path, url) => writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'))
mkdirSync('public/modellen', { recursive: true })
const ids = await run('ids', [])
for (const id of ids) save(`public/modellen/${id}.png`, await run('picture', [id]))
const fan = { hub: 'c-geel', rods: [[45, 'wit'], [90, 'wit'], [135, 'wit']], bg: '#0f62ad', tilt: [0, 0, 0] }
save('public/icon-512.png', await run('icon', [{ ...fan, zoom: 0.66, at: [0, 0.33] }, 1024]))
// Android cuts a circle out of this one: keep the fan inside the middle 80%.
save('public/icon-maskable-512.png', await run('icon', [{ ...fan, zoom: 0.84, at: [0, 0.3] }, 1024]))
await b.close()
execFileSync('python3', ['-c', `
import sys
from PIL import Image
for i in sys.argv[1:]:
    Image.open(f'public/modellen/{i}.png').resize((640, 507), Image.LANCZOS).save(f'public/modellen/{i}.webp', quality=84, method=6)
a = Image.open('public/icon-512.png').convert('RGB')
m = Image.open('public/icon-maskable-512.png').convert('RGB')
a.resize((192, 192), Image.LANCZOS).save('public/icon-192.png', optimize=True)
a.resize((180, 180), Image.LANCZOS).save('public/apple-touch-icon.png', optimize=True)
a.resize((512, 512), Image.LANCZOS).save('public/icon-512.png', optimize=True)
m.resize((512, 512), Image.LANCZOS).save('public/icon-maskable-512.png', optimize=True)
`, ...ids])
for (const id of ids) rmSync(`public/modellen/${id}.png`)
console.log(ids.length, 'pictures')
