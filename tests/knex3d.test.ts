import { describe, expect, it } from 'vitest'
import { MODELS_3D, models3dFor } from '../src/data/models3d'
import { PARTS, SET_12418 } from '../src/data/parts'
import { bounds, looseParts, ownerAt, partsFor, sceneAt, validate, type Model3D } from '../src/lib/knex3d'

const P = {
  r: { id: 'r', kind: 'rod' as const, name: 'staaf', color: '#000', size: 'klein' as const },
  c: { id: 'c', kind: 'connector' as const, name: 'ster', color: '#fff', size: 'klein' as const, slots: [0, 45, 90] },
}
const square = (corner: [number, number, number]): Model3D => ({
  id: 't', name: 'Test', code: '00000', page: 1, steps: 2, parts: P,
  connectors: [
    { id: 'a', part: 'c', at: [0, 0, 0], step: 1 },
    { id: 'b', part: 'c', at: [1, 0, 0], step: 1 },
    { id: 'd', part: 'c', at: corner, step: 2 },
  ],
  rods: [
    { id: '1', part: 'r', from: 'a', to: 'b', step: 1 },
    { id: '2', part: 'r', from: 'a', to: 'd', step: 2 },
  ],
})

describe('K’NEX geometry check', () => {
  it('accepts rods at 90° of equal length', () => {
    expect(validate(square([0, 1, 0]))).toEqual([])
  })
  it('rejects a rod that is too long for its kind', () => {
    expect(validate(square([0, 1.2, 0])).map((p) => p.what)).toContain('r')
  })
  it('rejects angles that are not a multiple of 45°', () => {
    const a = (30 * Math.PI) / 180
    expect(validate(square([Math.cos(a), Math.sin(a), 0])).some((p) => /hoek/.test(p.detail))).toBe(true)
  })
  it('counts parts per step', () => {
    const m = square([0, 1, 0])
    expect(partsFor(m, 1).map((x) => [x.part.id, x.count])).toEqual([['r', 1], ['c', 2]])
    expect(partsFor(m, 2).map((x) => [x.part.id, x.count])).toEqual([['r', 1], ['c', 1]])
    expect(partsFor(m).reduce((n, x) => n + x.count, 0)).toBe(5)
  })
})

describe('3D models', () => {
  it.each(MODELS_3D.map((m) => [m.id, m]))('%s fits K’NEX geometry', (_, m) => {
    expect(validate(m)).toEqual([])
    expect(bounds(m).radius).toBeGreaterThan(0.5)
  })
  it('every step adds something', () => {
    for (const m of MODELS_3D) for (let s = 1; s <= m.steps; s++) expect(partsFor(m, s).length > 0 || !!sceneAt(m, s).joining, `${m.id} stap ${s}`).toBe(true)
  })
  it('uses no more parts than are in the box', () => {
    for (const m of MODELS_3D.filter((x) => ['12418', 'bouwbox'].includes(x.code))) {
      for (const { part, count } of partsFor(m)) {
        expect(count, `${m.id}: ${part.name}`).toBeLessThanOrEqual(SET_12418[part.id] ?? 0)
      }
    }
  })
  it('small steps: at most five parts', () => {
    for (const m of MODELS_3D) for (let i = 1; i <= m.steps; i++) {
      expect(partsFor(m, i).reduce((n, x) => n + x.count, 0), `${m.id} stap ${i}`).toBeLessThanOrEqual(5)
    }
  })
  it('refuses a thin rod in a big connector and a rod where there is no slot', () => {
    const bad = (slot0: number, rod: string): Model3D => ({
      id: 't', name: 'T', code: '0', page: 1, steps: 1, parts: PARTS,
      connectors: [
        { id: 'a', part: 'c-grijs', at: [0, 0, 0], step: 1, normal: [0, 0, 1], dir: [Math.cos(slot0), Math.sin(slot0), 0] },
        { id: 'b', part: 'c-wit', at: [1, 0, 0], step: 1, normal: [0, 0, 1] },
      ],
      rods: [{ id: '1', part: rod, from: 'a', to: 'b', step: 1 }],
    })
    expect(validate(bad(0, 'groen'))).toEqual([])
    expect(validate(bad(Math.PI / 2, 'groen')).some((p) => /geen gaatje/.test(p.detail))).toBe(true)
    expect(validate(bad(0, 'i-geel')).some((p) => /past niet in/.test(p.detail))).toBe(true)
  })
  it('finds the 3D model for a booklet page', () => {
    expect(models3dFor('12418', 4).map((m) => m.name)).toContain('Ice Cream Cone')
    expect(models3dFor('12418', 4).map((m) => m.name)).toContain('Fish')
    expect(models3dFor('12418', 8, 9).map((m) => m.name)).toEqual(['Rocket Ship'])
    expect(models3dFor('12418', 6, 7).map((m) => m.name)).toEqual(['Plane', 'Skier'])
    expect(models3dFor('12418', 14, 19).map((m) => m.name)).toEqual(['Catamaran', 'Excavator'])
    expect(models3dFor('17435', 23)).toEqual([])
    expect(models3dFor('12418', 5).map((m) => m.name)).toEqual(['Coconut Tree'])
    expect(models3dFor(undefined, 4)).toEqual([])
  })
})

describe('models from the booklets', () => {
  const model = (id: string) => MODELS_3D.find((m) => m.id === id)!
  it('the swing ride has exactly the parts printed in its booklet', () => {
    const got = Object.fromEntries(partsFor(model('16511-zweefmolen')).map((x) => [x.part.id, x.count]))
    // Added up from the blue boxes with steps 1 to 4.
    expect(got).toEqual({
      wit: 12, blauw: 5, geel: 1, roze: 2, groen: 4, limoen: 4, 'i-zwart': 28, 'i-geel': 5, 'i-grijs': 2,
      'c-geel': 4, 'c-rood': 4, 'c-blauw': 1, 'c-schuif': 1, 'c-oranje': 1, 'c-wit': 1, 'c-groen': 4,
      'k-schuif': 10, 'k-lichtgrijs': 6, 'k-geel': 8, 'k-rood': 2, 'k-zwart': 4, 'k-grijs': 8,
      'ring-blauw': 4, 'ring-grijs': 2, dop: 1,
    })
  })
  it('loose sections are built apart, then become part of what they are clicked on', () => {
    const m = model('12418-trex'), j = m.joins!
    expect(j.bovenkaak.into).toBe('kop')
    expect(sceneAt(m, j.bovenkaak.step)).toEqual({ on: 'kop', joining: 'bovenkaak' })
    expect(ownerAt(m, 'bovenkaak', j.bovenkaak.step)).toBe('bovenkaak')
    expect(ownerAt(m, 'bovenkaak', j.kop.step)).toBe('kop')
    expect(ownerAt(m, 'bovenkaak', m.steps + 1)).toBe(undefined)
  })
  it('finds parts that hold on to nothing', () => {
    const m = model('12418-vis')
    expect(looseParts(m)).toHaveLength(1)
    const extra = { ...m, rods: [...m.rods, { id: 'los', part: 'groen', from: [9, 9, 9] as [number, number, number], to: [9, 9.46, 9] as [number, number, number], step: 1 }] }
    expect(validate(extra).some((x) => x.what === 'los')).toBe(true)
  })
})
