import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
})
const c = await import('../src/lib/familyCache')
const save = (at: number, stap3d: number, part = 0) => ({ kidId: 'k', bookId: 'cat-1', page: 4, part, done: false, state: { stap3d }, at })

describe('lists and progress without internet', () => {
  beforeEach(() => store.clear())
  it('keeps only the newest place per model', () => {
    c.queueSave(save(1, 2)); c.queueSave(save(2, 3)); c.queueSave(save(3, 1, 1))
    expect(c.pendingSaves().map((s) => [s.part, s.state.stap3d])).toEqual([[0, 3], [1, 1]])
  })
  it('does not throw away progress made while sending', () => {
    const sent = save(1, 2)
    c.queueSave(sent); c.queueSave(save(2, 5)); c.dropSave(sent)
    expect(c.pendingSaves()[0].state.stap3d).toBe(5)
    c.dropSave(save(2, 5))
    expect(c.pendingSaves()).toEqual([])
  })
  it('shows unsent progress on top of the lists of the server', () => {
    const row = { id: '1', kid_id: 'k', book_id: 'cat-1', book_code: null, page: 4, end_page: 4, part: 0, name: 'X', position: 0, done: false, state: {} }
    c.queueSave({ ...save(1, 4), done: true })
    expect(c.withPending([row, { ...row, part: 1 }]).map((r) => [r.done, r.state.stap3d])).toEqual([[true, 4], [false, undefined]])
  })
  it('keeps sent progress in the lists on this device', () => {
    const row = { id: '1', kid_id: 'k', book_id: 'cat-1', book_code: null, page: 4, end_page: 4, part: 0, name: 'X', position: 0, done: false, state: { stap3d: 1 } }
    c.cacheRows([row, { ...row, part: 1 }])
    c.queueSave(save(1, 10)); c.dropSave(save(1, 10))
    expect(c.cachedRows()!.map((r) => r.state.stap3d)).toEqual([10, 1])
  })
  it('sends each finished build once, and forgets all on logging out', () => {
    const b = { kid: { id: 'k', name: 'Test' }, bookId: 'cat-1', page: 4, part: 0, name: 'X', dutch: 'X', status: 'gelukt' as const, at: 7 }
    c.queueBuild(b); c.queueBuild({ ...b, at: 8 }); c.dropBuild(7)
    expect(c.pendingBuilds().map((x) => x.at)).toEqual([8])
    c.cacheKids([]); c.clearFamilyCache()
    expect(store.size).toBe(0)
  })
})
