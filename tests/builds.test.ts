import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BUILDS, buildFor, buildsFromBooks, inBoxes, searchBuilds } from '../src/data/builds'
import { CATALOG } from '../src/data/catalog'
import { MODELS_3D } from '../src/data/models3d'

const names = (q: string) => searchBuilds(BUILDS, q).map((b) => b.dutch)

describe('searching for what you want to make', () => {
  it('finds models in Dutch, by theme word and by set number', () => {
    expect(names('haai')).toContain('Hamerhaai')
    expect(names('dino')).toEqual(expect.arrayContaining(['Dinosaurus', 'T. rex', 'Kleine dinosaurus']))
    expect(names('fototoestel')).toContain('Fotocamera')
    expect(names('carrousel')).toContain('Kleine draaimolen')
    expect(names('ijshoorntje')).toContain('IJshoorntje')
    expect(searchBuilds(BUILDS, '12418').every((b) => b.code === '12418')).toBe(true)
    expect(names('bestaatniet')).toEqual([])
  })
  it('every model has its own id, a box from the catalogue and a sensible age', () => {
    expect(new Set(BUILDS.map((b) => b.id)).size).toBe(BUILDS.length)
    for (const b of BUILDS) {
      expect(CATALOG.some((c) => c.code === b.box), b.id).toBe(true)
      expect(b.age).toBeGreaterThanOrEqual(3)
      expect(b.age).toBeLessThanOrEqual(12)
    }
  })
  it('two models on one page are two builds; every 3D model is in the list and has a picture', () => {
    expect(buildFor({ bookId: 'cat-12418', page: 4 })?.dutch).toBe('IJshoorntje')
    expect(buildFor({ bookId: 'cat-12418', page: 4, part: 1 })?.dutch).toBe('Vis')
    for (const m of MODELS_3D) {
      expect(BUILDS.filter((b) => b.m3d === m.id), m.id).toHaveLength(1)
      expect(existsSync(`public/modellen/${m.id}.webp`), m.id).toBe(true)
    }
  })
  it('knows which models from other booklets fit in box 12418', () => {
    const find = (id: string) => BUILDS.find((b) => b.id === id)!
    expect(inBoxes(find('16511-14-0'), ['12418'])).toBe(true)
    expect(inBoxes(find('17435-23-0'), ['12418'])).toBe(false)
    expect(inBoxes(find('17435-23-0'), ['17435'])).toBe(true)
  })
  it('own PDFs join the list; catalogue booklets are not listed twice', () => {
    const book = (id: string) => ({ id, title: 'x', lastPage: 1, addedAt: 0, models: [{ name: 'Whale', page: 3, endPage: 4 }, { name: 'Ideas', page: 9, endPage: 9, ideasOnly: true }] })
    expect(buildsFromBooks([book('b-1'), book('cat-12418')]).map((b) => [b.id, b.dutch])).toEqual([['b-1-3-0', 'Walvis']])
  })
})
