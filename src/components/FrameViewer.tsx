import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { pagePanels, type PDFDocumentProxy } from '../lib/pdf'
import type { Panel } from '../lib/panels'
import type { ReaderMode } from '../lib/settings'
import { clampView, fitScale, frameView, pageFrames, renderRatio, zoomAround, type Frame, type Size, type View } from '../lib/view'

// Shows a booklet one "frame" at a time: a building step, half a page or a whole page.
// Swipe or call flip() to go on; pinch, double tap or the mouse wheel to zoom.

export interface Pos { page: number; frame: number }

export interface FrameInfo {
  page: number
  frame: number
  frames: number
  panel?: Panel
  atStart: boolean
  atEnd: boolean
  /** Position over the whole range, when it is short enough to count. */
  index?: number
  total?: number
}

export interface FrameViewerHandle {
  flip(d: 1 | -1): void
  goTo(page: number, frame?: number): void
}

interface Props {
  doc: PDFDocumentProxy
  mode: ReaderMode
  from?: number
  to?: number
  start: Pos
  onChange?: (info: FrameInfo) => void
  /** Swipe past the last frame. */
  onEnd?: () => void
  ref?: Ref<FrameViewerHandle>
}

interface PageFrames { size: Size; frames: Frame[]; panels: Panel[] | null }

export function FrameViewer({ doc, mode, from = 1, to, start, onChange, onEnd, ref }: Props) {
  const last = Math.min(to ?? doc.numPages, doc.numPages)
  const first = Math.max(1, Math.min(from, last))
  const clampPage = useCallback((p: number) => Math.min(last, Math.max(first, p)), [first, last])

  const [pos, setPos] = useState<Pos>(() => ({ page: clampPage(start.page), frame: start.frame }))
  const posRef = useRef(pos)
  posRef.current = pos

  const stageRef = useRef<HTMLDivElement>(null)
  const holderRef = useRef<HTMLDivElement>(null)
  const stage = useRef<Size>({ w: 0, h: 0 })
  const [stageKey, setStageKey] = useState('')
  const current = useRef<PageFrames>({ size: { w: 1, h: 1 }, frames: [], panels: null })
  const base = useRef<View>({ zoom: 1, x: 0, y: 0 })
  const live = useRef<View>({ zoom: 1, x: 0, y: 0 })
  const rendered = useRef({ page: 0, zoom: 1 })
  const token = useRef(0)
  const frameCache = useRef(new Map<string, Promise<PageFrames>>())
  const canvasCache = useRef(new Map<string, HTMLCanvasElement>())
  const [counts, setCounts] = useState<number[] | null>(null)
  const shownPage = useRef(0)

  // --- frames per page ----------------------------------------------------------
  const framesFor = useCallback((p: number): Promise<PageFrames> => {
    const key = `${p}|${mode}|${stage.current.w}x${stage.current.h}`
    let hit = frameCache.current.get(key)
    if (!hit) {
      hit = (async () => {
        const pg = await doc.getPage(p)
        const v = pg.getViewport({ scale: 1 })
        const size = { w: v.width, h: v.height }
        if (mode === 'stappen') {
          const panels = await pagePanels(doc, p)
          if (panels?.length) return { size, frames: panels.map((x) => x.box), panels }
        }
        return { size, frames: pageFrames(size, stage.current), panels: null }
      })()
      frameCache.current.set(key, hit)
    }
    return hit
  }, [doc, mode])

  // Count all frames when the range is short (a single model), for a progress bar.
  useEffect(() => {
    if (!stageKey || last - first > 12) { setCounts(null); return }
    let stop = false
    ;(async () => {
      const list: number[] = []
      for (let p = first; p <= last; p++) list.push((await framesFor(p)).frames.length)
      if (!stop) setCounts(list)
    })().catch(() => { /* no progress bar then */ })
    return () => { stop = true }
  }, [first, last, framesFor, stageKey])

  // --- drawing -------------------------------------------------------------------
  const applyTransform = useCallback(() => {
    const h = holderRef.current
    if (!h) return
    const v = live.current
    h.style.transform = `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.zoom / rendered.current.zoom})`
  }, [])

  const renderCanvas = useCallback(async (p: number, zoom: number): Promise<HTMLCanvasElement> => {
    const pg = await doc.getPage(p)
    const b = pg.getViewport({ scale: 1 })
    const s = fitScale({ w: b.width, h: b.height }, stage.current) * zoom
    const cssW = b.width * s
    const cssH = b.height * s
    const ratio = renderRatio(cssW, cssH, window.devicePixelRatio || 1)
    const viewport = pg.getViewport({ scale: s * ratio })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    canvas.style.width = `${cssW}px`
    canvas.style.height = `${cssH}px`
    await pg.render({ canvas, viewport }).promise
    return canvas
  }, [doc])

  const show = useCallback((canvas: HTMLCanvasElement, p: number, zoom: number) => {
    holderRef.current?.replaceChildren(canvas)
    rendered.current = { page: p, zoom }
    applyTransform()
  }, [applyTransform])

  const ckey = (p: number, z: number) => `${p}@${stage.current.w}x${stage.current.h}@${z.toFixed(2)}`

  const sharpenTimer = useRef(0)
  const sharpen = useCallback(async () => {
    const my = ++token.current
    const p = posRef.current.page
    const z = live.current.zoom
    const c = await renderCanvas(p, z)
    if (my !== token.current || posRef.current.page !== p) return
    show(c, p, z)
  }, [renderCanvas, show])

  const commit = useCallback((v: View, animate = false) => {
    live.current = clampView(v, current.current.size, stage.current)
    const h = holderRef.current
    if (h && animate) {
      h.style.transition = 'transform .22s ease-out'
      window.setTimeout(() => { if (h) h.style.transition = '' }, 240)
    }
    applyTransform()
    window.clearTimeout(sharpenTimer.current)
    if (Math.abs(live.current.zoom - rendered.current.zoom) > 0.01) {
      sharpenTimer.current = window.setTimeout(sharpen, animate ? 240 : 120)
    }
  }, [applyTransform, sharpen])

  /** Renders the first frame of page p in the background, for an instant page turn. */
  const prefetch = useCallback(async (p: number, frame: 'first' | 'last') => {
    if (p < first || p > last) return
    try {
      const pf = await framesFor(p)
      const f = frame === 'first' ? pf.frames[0] : pf.frames[pf.frames.length - 1]
      const z = frameView(pf.size, stage.current, f).zoom
      const k = ckey(p, z)
      if (canvasCache.current.has(k)) return
      canvasCache.current.set(k, await renderCanvas(p, z))
      for (const key of canvasCache.current.keys()) {
        const kp = Number(key.split('@')[0])
        if (Math.abs(kp - posRef.current.page) > 1) canvasCache.current.delete(key)
      }
    } catch { /* not essential */ }
  }, [first, last, framesFor, renderCanvas])

  // Stage size.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      const w = Math.round(r.width)
      const h = Math.round(r.height)
      if (w && h && (w !== stage.current.w || h !== stage.current.h)) {
        stage.current = { w, h }
        canvasCache.current.clear()
        shownPage.current = 0
        setStageKey(`${w}x${h}`)
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const report = useCallback((pf: PageFrames, p: number, f: number) => {
    let index: number | undefined
    let total: number | undefined
    if (counts) {
      total = counts.reduce((a, b) => a + b, 0)
      index = counts.slice(0, p - first).reduce((a, b) => a + b, 0) + f
    }
    onChange?.({
      page: p,
      frame: f,
      frames: pf.frames.length,
      panel: pf.panels?.[f],
      atStart: p <= first && f <= 0,
      atEnd: p >= last && f >= pf.frames.length - 1,
      index,
      total,
    })
  }, [counts, first, last, onChange])
  // Async work may finish after the totals arrive: always report with the latest.
  const reportRef = useRef(report)
  reportRef.current = report

  // New page, new stage size or new mode: show the right frame.
  useEffect(() => {
    if (!stageKey) return
    let cancelled = false
    const my = ++token.current
    ;(async () => {
      const p = pos.page
      const pf = await framesFor(p)
      if (cancelled) return
      const f = pos.frame < 0 ? pf.frames.length - 1 : Math.min(pos.frame, pf.frames.length - 1)
      current.current = pf
      const v = frameView(pf.size, stage.current, pf.frames[f])
      base.current = v
      if (shownPage.current === p && rendered.current.page === p) {
        // Same page: slide to the other frame.
        commit(v, true)
      } else {
        live.current = v
        const k = ckey(p, v.zoom)
        const c = canvasCache.current.get(k) ?? (await renderCanvas(p, v.zoom))
        if (cancelled || my !== token.current) return
        canvasCache.current.delete(k)
        show(c, p, v.zoom)
        shownPage.current = p
        prefetch(p + 1, 'first').then(() => prefetch(p - 1, 'last'))
      }
      if (f !== pos.frame) setPos({ page: p, frame: f })
      reportRef.current(pf, p, f)
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, stageKey, framesFor])

  // Report again once the totals are known.
  useEffect(() => {
    if (counts && current.current.frames.length) report(current.current, posRef.current.page, Math.max(0, posRef.current.frame))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts])

  const flip = useCallback((d: 1 | -1) => {
    const { page: p, frame: f } = posRef.current
    const n = current.current.frames.length
    if (d > 0) {
      if (f < n - 1) setPos({ page: p, frame: f + 1 })
      else if (p < last) setPos({ page: p + 1, frame: 0 })
      else { commit(base.current, true); onEnd?.() }
    } else {
      if (f > 0) setPos({ page: p, frame: f - 1 })
      else if (p > first) setPos({ page: p - 1, frame: -1 })
      else commit(base.current, true)
    }
  }, [first, last, commit, onEnd])

  useImperativeHandle(ref, () => ({
    flip,
    goTo: (page: number, frame = 0) => setPos({ page: clampPage(page), frame }),
  }), [flip, clampPage])

  // --- gestures --------------------------------------------------------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const g = useRef({ mode: 'none' as 'none' | 'one' | 'pinch', sx: 0, sy: 0, t: 0, view: live.current, dist0: 1, mid0: { x: 0, y: 0 }, moved: false, pinched: false })
  const lastTap = useRef({ t: 0, x: 0, y: 0 })
  const atBase = (v: View) => v.zoom <= base.current.zoom + 0.02

  const local = (e: { clientX: number; clientY: number }) => {
    const r = stageRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const startOne = (p: { x: number; y: number }) => {
    Object.assign(g.current, { mode: 'one', sx: p.x, sy: p.y, t: performance.now(), view: { ...live.current }, moved: false })
  }

  const onPointerDown = (e: React.PointerEvent) => {
    stageRef.current?.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, local(e))
    if (pointers.current.size === 1) { g.current.pinched = false; startOne(local(e)) }
    else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      Object.assign(g.current, {
        mode: 'pinch', view: { ...live.current }, pinched: true,
        dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      })
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    const s = g.current
    if (s.mode === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const v = zoomAround(s.view, Math.min(6, Math.max(0.8, s.view.zoom * (dist / s.dist0))), s.mid0.x, s.mid0.y)
      live.current = { zoom: v.zoom, x: v.x + mid.x - s.mid0.x, y: v.y + mid.y - s.mid0.y }
      applyTransform()
    } else if (s.mode === 'one') {
      const dx = p.x - s.sx
      const dy = p.y - s.sy
      if (Math.hypot(dx, dy) > 8) s.moved = true
      if (!s.moved) return
      if (!atBase(s.view)) {
        live.current = clampView({ zoom: s.view.zoom, x: s.view.x + dx, y: s.view.y + dy }, current.current.size, stage.current)
      } else {
        live.current = { ...s.view, x: s.view.x + dx * 0.6 }
      }
      applyTransform()
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    const p = local(e)
    pointers.current.delete(e.pointerId)
    const s = g.current
    if (pointers.current.size === 1) {
      startOne([...pointers.current.values()][0])
      return
    }
    if (pointers.current.size > 0) return
    if (s.pinched) {
      commit(live.current.zoom < base.current.zoom ? base.current : live.current, true)
      s.mode = 'none'
      return
    }
    const dx = p.x - s.sx
    const dy = p.y - s.sy
    if (!s.moved && performance.now() - s.t < 350) {
      const lt = lastTap.current
      if (performance.now() - lt.t < 320 && Math.hypot(p.x - lt.x, p.y - lt.y) < 40) {
        lastTap.current = { t: 0, x: 0, y: 0 }
        commit(atBase(live.current) ? zoomAround(live.current, live.current.zoom * 2.2, p.x, p.y) : base.current, true)
      } else {
        lastTap.current = { t: performance.now(), x: p.x, y: p.y }
      }
    } else if (atBase(s.view) && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      flip(dx < 0 ? 1 : -1)
    } else {
      commit(atBase(s.view) ? base.current : live.current, atBase(s.view))
    }
    s.mode = 'none'
  }

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = local(e)
      if (e.ctrlKey) commit(zoomAround(live.current, Math.max(base.current.zoom, live.current.zoom * Math.exp(-e.deltaY * 0.01)), p.x, p.y))
      else if (!atBase(live.current)) commit({ ...live.current, x: live.current.x - e.deltaX, y: live.current.y - e.deltaY })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commit])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); flip(1) }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); flip(-1) }
      else if (e.key === '+' || e.key === '=') commit(zoomAround(live.current, live.current.zoom * 1.5, stage.current.w / 2, stage.current.h / 2), true)
      else if (e.key === '-' || e.key === '0') commit(base.current, true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flip, commit])

  return (
    <div
      ref={stageRef}
      className="stage"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div ref={holderRef} className="holder" />
    </div>
  )
}
