import { describe, expect, it } from 'vitest'
import { toDutch } from '../src/data/names-nl'

describe('Dutch model names', () => {
  it('translates known models, ignoring case', () => {
    expect(toDutch('Ferris Wheel')).toBe('Reuzenrad')
    expect(toDutch('PICK-UP TRUCK')).toBe('Pick-up')
    expect(toDutch('Ice Cream Cone/Fish')).toBe('IJshoorntje / Vis')
    expect(toDutch('K’NEX Building Basics')).toBe('Bouwtips')
  })
  it('translates word by word only when every word is known', () => {
    expect(toDutch('Race Car')).toBe('Race auto')
    expect(toDutch('Space Station')).toBe('Space Station')
  })
})
