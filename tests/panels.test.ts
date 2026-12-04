import { describe, expect, it } from 'vitest'
import { findPanels, mergeBoxes, stepNumbers, type PageText } from '../src/lib/panels'

// Positions as measured on a real booklet page (792 x 612 pt, top-left origin):
// model photo top left, steps 1-2 bottom middle, steps 3-7 top right, two result pictures.
const page = { w: 792, h: 612 }
const images = [
  { x: 330, y: 58, w: 405, h: 302 }, // steps 3-7
  { x: 173, y: 304, w: 141, h: 297 }, // steps 1-2
  { x: 16, y: 16, w: 271, h: 289 }, // photo frame
  { x: 70, y: 17, w: 197, h: 271 }, // photo
  { x: 388, y: 369, w: 139, h: 216 }, // result 1-7
  { x: 66, y: 429, w: 75, h: 142 }, // result 1-2
]
const t = (str: string, x: number, y: number, size: number, w = size * 0.6): PageText => ({ str, x, y, size, w })
const texts: PageText[] = [
  t('2', 190, 340, 15.8), t('3', 550, 68, 15.8), t('4', 422, 66, 15.8), t('5', 669, 127, 15.8),
  t('1', 217, 573, 15.8), t('6', 360, 231, 15.8), t('7', 647, 286, 15.8),
  t('Tyrannosaurus', 33, 51, 20, 130), t('Tyrannosaurus', 33, 76, 20, 130),
  t('10', 18, 594, 10),
  t('1', 389, 584, 8.3), t('-', 399, 585, 15), t('7', 409, 584, 8.3),
  t('1', 65, 586, 8.3), t('-', 75, 587, 15), t('2', 85, 586, 8.3),
  t('x', 120, 343, 24), t('2', 133, 343, 30),
  t('1', 427, 122, 10), t('1', 619, 171, 10), // part counts
]

describe('findPanels', () => {
  const panels = findPanels(page, images, texts, 10)!

  it('puts the model photo first, then the steps in building order', () => {
    expect(panels.map((p) => (p.hero ? 'foto' : p.steps.join(',') || 'resultaat'))).toEqual([
      'foto', '1,2', 'resultaat', '3,4,5,6,7', 'resultaat',
    ])
  })

  it('keeps the step numbers inside their panel', () => {
    const p = panels.find((x) => x.steps.includes(5))!
    expect(p.box.x).toBeLessThanOrEqual(330)
    expect(p.box.x + p.box.w).toBeGreaterThanOrEqual(669)
  })

  it('returns null for a page without pictures or steps', () => {
    expect(findPanels(page, [], texts, 10)).toBeNull()
    expect(findPanels(page, [{ x: 50, y: 50, w: 300, h: 300 }], [t('Parts List', 40, 40, 20, 100)], 3)).toBeNull()
  })
})

describe('stepNumbers', () => {
  it('ignores page number, part counts and x2', () => {
    expect(stepNumbers(texts, page, 10).map((s) => s.str).sort()).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  })
  it('counts a number drawn twice (outline and fill) once', () => {
    const twice = [t('3', 100, 100, 15), t('3', 100.5, 100.5, 15), t('4', 300, 100, 15)]
    expect(stepNumbers(twice, page)).toHaveLength(2)
  })
})

describe('mergeBoxes', () => {
  it('merges a photo with its frame but not neighbours', () => {
    expect(mergeBoxes([images[2], images[3], images[0]])).toHaveLength(2)
  })
})
