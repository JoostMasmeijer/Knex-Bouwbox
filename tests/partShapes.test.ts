import { describe, expect, it } from 'vitest'
import { PARTS } from '../src/data/parts'
import { rodLength } from '../src/lib/knex3d'
import { connectorWalls, DIMS, prongOffset, rodEnd, rodSection } from '../src/lib/partShapes'

const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b), `${a} ~ ${b}`).toBeLessThan(tol)

describe('proportions, against the parts list in the booklet (page 2)', () => {
  // Printed lengths in pixels at 170 dpi; one unit is 135 px.
  const printed: Record<string, number> = {
    groen: 62, wit: 118, blauw: 197, geel: 308, roze: 77, limoen: 134,
    'i-zwart': 55, 'i-geel': 95, 'i-grijs': 150, 'i-rood': 230, 'i-paars': 344, 'i-blauw': 504,
  }
  it.each(Object.entries(printed))('%s has its real length', (id, px) => near(rodLength(PARTS[id]), px / 135, 0.03 + (px / 135) * 0.005))
  it('two big connectors on a green rod just fit', () => {
    expect(2 * DIMS.groot.R).toBeLessThan(1)
    expect(2 * DIMS.groot.R).toBeGreaterThan(0.95)
  })
  it('a rod fits between the prongs', () => {
    for (const s of ['groot', 'klein'] as const) expect(prongOffset(s) - DIMS[s].wall / 2).toBeGreaterThan(DIMS[s].rod)
  })
})

describe('connector shape', () => {
  const connectors = Object.values(PARTS).filter((p) => p.kind === 'connector')
  it.each(connectors.map((p) => [p.id, p] as const))('%s: two prongs per slot, nothing sticks out', (_, p) => {
    const { bars, ring } = connectorWalls(p.slots!, p.size)
    const { R } = DIMS[p.size]
    const prongs = bars.filter((b) => Math.hypot(b.x1, b.y1) > R * 0.97)
    expect(prongs).toHaveLength(p.slots!.length * 2)
    for (const b of bars) expect(Math.hypot(b.x1, b.y1)).toBeLessThan(R * 1.06)
    expect(!!ring).toBe(p.slots!.length !== 7) // seven slots: a notch instead of a hole
  })
  it('rod ends and shaft', () => {
    for (const s of ['groot', 'klein'] as const) {
      const e = rodEnd(s, 0.4)
      expect(e.every(([, y], i) => !i || y >= e[i - 1][1])).toBe(true)
      expect(Math.max(...rodSection(s).map(([x, y]) => Math.hypot(x, y)))).toBeLessThanOrEqual(DIMS[s].rod)
    }
  })
})
