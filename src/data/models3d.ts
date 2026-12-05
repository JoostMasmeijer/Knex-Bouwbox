import { add, polar, type Model3D, type Part, type Vec3 } from '../lib/knex3d'

// Models rebuilt in 3D from the booklet drawings, by hand. Unit: one short
// (micro) rod from connector centre to connector centre. Lengths follow from
// K'NEX geometry, not from the drawing; validate() checks every model.

const PARTS: Record<string, Part> = {
  'geel-lang': { id: 'geel-lang', kind: 'rod', name: 'lange gele staaf', color: '#f5a623', size: 'groot' },
  'geel-kort': { id: 'geel-kort', kind: 'rod', name: 'korte gele staaf', color: '#f8c537', size: 'klein' },
  'limoen-klem': { id: 'limoen-klem', kind: 'adapter', name: 'groen-geel klemmetje', color: '#c6db2b', size: 'klein' },
  'grijs-hoek': { id: 'grijs-hoek', kind: 'connector', name: 'grijs hoekje', color: '#c9ccc7', size: 'groot', slots: [0, 45] },
  'grijs-ster': { id: 'grijs-ster', kind: 'connector', name: 'grijs sterretje', color: '#d4d6d2', size: 'klein', slots: [0, 45, 90, 135, 180] },
}

const pick = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, PARTS[id]]))

/** Ice Cream Cone (35 Model Ultimate, page 4): a flat ring on two long legs. */
function iceCreamCone(): Model3D {
  const leg = 1 + Math.SQRT2 // the 45° corners only close with this length
  const at = (p: Vec3, a: number, l: number) => add(p, polar(a + 90, l)) // angle from straight up
  const bottom: Vec3 = [0, 0, 0]
  const left = at(bottom, 22.5, leg)
  const c1 = at(left, 22.5, 1)
  const c2 = at(c1, -22.5, 1)
  const c3 = at(c2, -67.5, 1)
  const c4 = at(c3, -112.5, 1)
  const c5 = at(c4, -157.5, 1)
  const right = at(c5, -202.5, 1)
  return {
    id: '12418-ijshoorntje',
    name: 'Ice Cream Cone',
    code: '12418',
    page: 4,
    steps: 2,
    parts: pick('geel-lang', 'geel-kort', 'limoen-klem', 'grijs-hoek', 'grijs-ster'),
    connectors: [
      { id: 'punt', part: 'grijs-hoek', at: bottom, step: 1 },
      { id: 'klemL', part: 'limoen-klem', at: left, step: 1 },
      { id: 'klemR', part: 'limoen-klem', at: right, step: 1 },
      ...[c1, c2, c3, c4, c5].map((p, i) => ({ id: 'ster' + (i + 1), part: 'grijs-ster', at: p, step: 2 })),
    ],
    rods: [
      { id: 'beenL', part: 'geel-lang', from: 'punt', to: 'klemL', step: 1 },
      { id: 'beenR', part: 'geel-lang', from: 'punt', to: 'klemR', step: 1 },
      { id: 'r1', part: 'geel-kort', from: 'klemL', to: 'ster1', step: 2 },
      { id: 'r2', part: 'geel-kort', from: 'ster1', to: 'ster2', step: 2 },
      { id: 'r3', part: 'geel-kort', from: 'ster2', to: 'ster3', step: 2 },
      { id: 'r4', part: 'geel-kort', from: 'ster3', to: 'ster4', step: 2 },
      { id: 'r5', part: 'geel-kort', from: 'ster4', to: 'ster5', step: 2 },
      { id: 'r6', part: 'geel-kort', from: 'ster5', to: 'klemR', step: 2 },
    ],
    note: 'Nagebouwd vanuit de tekening op blz. 4.',
  }
}

export const MODELS_3D: Model3D[] = [iceCreamCone()]

export const model3dById = (id: string) => MODELS_3D.find((m) => m.id === id)

/** 3D versions of the models on the pages of one booklet model (a page can hold two). */
export const models3dFor = (code: string | undefined, from: number, to = from) =>
  code ? MODELS_3D.filter((m) => m.code === code && m.page >= from && m.page <= to) : []
