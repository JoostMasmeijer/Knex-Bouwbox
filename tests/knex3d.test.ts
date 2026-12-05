import { describe, expect, it } from 'vitest'
import { MODELS_3D, models3dFor } from '../src/data/models3d'
import { PARTS, SET_12418 } from '../src/data/parts'
import { bounds, partsFor, validate, type Model3D } from '../src/lib/knex3d'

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
    for (const m of MODELS_3D) for (let s = 1; s <= m.steps; s++) expect(partsFor(m, s).length).toBeGreaterThan(0)
  })
  it('uses no more parts than are in the box', () => {
    for (const m of MODELS_3D.filter((x) => x.code === '12418')) {
      for (const { part, count } of partsFor(m)) {
        if (!PARTS[part.id]) continue // older model with its own parts
        expect(count, `${m.id}: ${part.name}`).toBeLessThanOrEqual(SET_12418[part.id] ?? 0)
      }
    }
  })
  it('rocket: the four legs of the point meet in one ball', () => {
    const r = MODELS_3D.find((m) => m.id === '12418-raket')!
    expect(r.rods.filter((x) => x.to === 'punt')).toHaveLength(4)
    expect(partsFor(r, 1).length).toBeGreaterThan(5)
  })
  it('finds the 3D model for a booklet page', () => {
    expect(models3dFor('12418', 4).map((m) => m.name)).toContain('Ice Cream Cone')
    expect(models3dFor('12418', 4).map((m) => m.name)).toContain('Fish')
    expect(models3dFor('12418', 8, 9).map((m) => m.name)).toEqual(['Rocket Ship'])
    expect(models3dFor('12418', 5)).toEqual([])
    expect(models3dFor(undefined, 4)).toEqual([])
  })
})
