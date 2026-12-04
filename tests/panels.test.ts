import { describe, expect, it } from 'vitest'
import { findPanels, mergeBoxes, rangeLabels, stepNumbers, type PageText } from '../src/lib/panels'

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

describe('rangeLabels', () => {
  it('finds "1 - 7" in three pieces and "1-5" in one', () => {
    const r = rangeLabels([t('1', 704, 480, 11, 4), t('-', 716, 481, 20, 7), t('5', 730, 480, 11, 5), t('1-3', 50, 100, 10, 15)])
    expect(r.map((x) => [x.lo.str, x.hi.str])).toEqual([['1', '5'], ['1', '3']])
  })
})

describe('stepNumbers, other booklets', () => {
  it('leaves out "1 - 4" labels even when they are as big as part counts', () => {
    const list = [
      t('4', 231, 452, 21), t('5', 700, 82, 21),
      t('1', 73, 179, 11, 4), t('-', 86, 181, 20, 7), t('4', 100, 179, 11, 5),
      t('1', 67, 287, 11, 4), t('-', 79, 289, 20, 7), t('3', 93, 287, 11, 5),
      t('1', 425, 156, 11, 4), t('-', 438, 157, 20, 7), t('4', 452, 156, 11, 5),
    ]
    expect(stepNumbers(list, { w: 792, h: 504 }, 11).map((x) => x.str)).toEqual(['4', '5'])
  })
  it('prefers big step numbers over many small part counts, allowing small size differences', () => {
    const list = [
      t('17', 159, 177, 21.8), t('18', 448, 150, 23), t('19', 233, 303, 21.8), t('20', 449, 298, 20.9),
      ...['4', '4', '6', '2', '10', '8', '4', '16'].map((v, i) => t(v, 27, 47 + i * 13, 9)),
    ]
    expect(stepNumbers(list, { w: 792, h: 612 }, 12).map((x) => x.str).sort()).toEqual(['17', '18', '19', '20'])
  })
})

describe('findPanels, finished model at the end', () => {
  it('puts the model photo last when the steps on the page do not start at 1', () => {
    const imgs = [{ x: 20, y: 20, w: 300, h: 200 }, { x: 20, y: 260, w: 300, h: 200 }, { x: 420, y: 300, w: 250, h: 180 }]
    const txt = [t('4', 30, 40, 20), t('5', 30, 280, 20), t('Hammock', 430, 290, 18, 80)]
    const p = findPanels({ w: 792, h: 612 }, imgs, txt, 9)!
    expect(p.map((x) => (x.final ? 'klaar' : x.hero ? 'foto' : x.steps.join(',')))).toEqual(['4', '5', 'klaar'])
  })
  it('skips a parts list full of numbers', () => {
    const imgs = [{ x: 20, y: 20, w: 700, h: 500 }]
    const txt = ['1', '2', '4', '6', '9', '13', '17', '40', '43', '62', '88'].map((v, i) => t(v, 30 + i * 60, 40, 14))
    expect(findPanels({ w: 792, h: 612 }, imgs, txt, 3)).toBeNull()
  })
})
