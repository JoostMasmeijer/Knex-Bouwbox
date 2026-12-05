import { describe, expect, it } from 'vitest'
import { PARTS } from '../src/data/parts'
import { area, connectorOutline, DIMS, isSimple, rodProfile } from '../src/lib/partShapes'

describe('part shapes', () => {
  const connectors = Object.values(PARTS).filter((p) => p.kind === 'connector')
  it.each(connectors.map((p) => [p.id, p] as const))('%s: a clean outline around the centre hole', (_, p) => {
    const poly = connectorOutline(p.slots!, p.size)
    expect(isSimple(poly)).toBe(true)
    expect(area(poly)).toBeGreaterThan(0)
    const nearest = Math.min(...poly.map(([x, y]) => Math.hypot(x, y)))
    expect(nearest).toBeGreaterThan(DIMS[p.size].hole + 0.005)
    expect(Math.max(...poly.map(([x, y]) => Math.hypot(x, y)))).toBeLessThanOrEqual(DIMS[p.size].R + 1e-9)
  })
  it('rod profile runs from tip to tip', () => {
    for (const L of [0.3, 0.72, 2]) {
      const p = rodProfile(L, 'groot')
      expect(p[0]).toEqual([0, 0])
      expect(p.at(-1)![1]).toBeCloseTo(L)
      expect(p.every(([, y], i) => i === 0 || y >= p[i - 1][1] - 1e-12)).toBe(true)
    }
  })
  it('detects crossing edges', () => {
    expect(isSimple([[0, 0], [1, 1], [1, 0], [0, 1]])).toBe(false)
  })
})
