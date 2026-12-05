import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { FrameViewer, type FrameInfo, type FrameViewerHandle } from '../components/FrameViewer'
import { ModelThumb } from '../components/ModelThumb'
import { models3dFor } from '../data/models3d'
import { toDutch } from '../data/names-nl'
import { setProgress } from '../lib/db'
import { go } from '../lib/route'
import { getKid, setKid, updateKidModel, type KidSession, type KidTask } from '../lib/settings'
import { useBookDoc } from '../lib/useBookDoc'
import { useWakeLock } from '../lib/wakelock'

// Child mode: only the models a parent chose. Made for children from 4 years:
// no reading needed, very large buttons, nothing that deletes or leaves.
// A parent leaves by holding the lock for 3 seconds.

// three.js is large: load the 3D view only for a model that has one.
const Stage3D = lazy(() => import('../components/Knex3D'))

// The six K'NEX-like colours; a house style can change them (--k1 … --k6).
const COLORS = [1, 2, 3, 4, 5, 6].map((i) => `var(--k${i})`)

/** Four coloured tiles: "back to choosing", like the choose screen itself. */
const TilesIcon = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true" className="tiles-icon">
    <rect x="3" y="3" width="15" height="15" rx="4" style={{ fill: COLORS[0] }} />
    <rect x="22" y="3" width="15" height="15" rx="4" style={{ fill: COLORS[1] }} />
    <rect x="3" y="22" width="15" height="15" rx="4" style={{ fill: COLORS[3] }} />
    <rect x="22" y="22" width="15" height="15" rx="4" style={{ fill: COLORS[5] }} />
  </svg>
)

/** A turning cube: "look in 3D". */
const CubeIcon = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true" className="cube-icon">
    <path d="M20 4 35 12 20 20 5 12Z" fill="var(--k2)" />
    <path d="M5 12 20 20v16L5 28Z" fill="var(--k1)" />
    <path d="M35 12 20 20v16l15-8Z" fill="var(--k3)" />
  </svg>
)

export function KidMode({ session }: { session: KidSession }) {
  const [parent, setParent] = useState(false)
  useWakeLock()
  const i = session.current
  const task = i !== undefined ? session.models[i] : undefined
  const many = session.models.length > 1
  const toChooser = () => setKid({ ...session, current: undefined })

  return (
    <div className="kid">
      {task && i !== undefined ? (
        <KidBuild key={i} index={i} task={task} lock={<HoldToUnlock onUnlock={() => setParent(true)} />} onHome={many ? toChooser : undefined} />
      ) : (
        <KidChooser session={session} lock={<HoldToUnlock onUnlock={() => setParent(true)} />} />
      )}

      {parent && (
        <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) setParent(false) }}>
          <div className="panel" role="dialog" aria-modal="true" aria-label="Voor ouders">
            <div className="phead">
              <h2>Voor ouders</h2>
              <button className="x" onClick={() => setParent(false)} aria-label="Sluiten">×</button>
            </div>
            <p>{task ? toDutch(task.name) : `${session.models.length} modellen klaargezet`}</p>
            <div className="actions col">
              {many && task && <button className="btn big" onClick={() => { setParent(false); toChooser() }}>Naar de keuzeplaatjes</button>}
              <button className="btn pri big" onClick={() => {
                setKid(undefined)
                const m = task ?? session.models[0]
                go(m ? { name: 'book', id: m.bookId, page: m.page } : { name: 'home' })
              }}>Andere modellen kiezen</button>
              <button className="btn big" onClick={() => { setKid(undefined); go({ name: 'home' }) }}>Kindermodus stoppen</button>
              <button className="btn" onClick={() => setParent(false)}>Verder bouwen</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Big photo tiles: the child picks what to build. A star shows what is finished. */
function KidChooser({ session, lock }: { session: KidSession; lock: React.ReactNode }) {
  const done = session.models.filter((m) => m.done).length
  return (
    <div className="kid-screen kid-choose">
      <header className="kid-top">
        <div className="kid-stars-small" aria-label={`${done} klaar`}>{'⭐'.repeat(Math.min(done, 8))}</div>
        {lock}
      </header>
      <div className={'kid-tiles n' + Math.min(session.models.length, 6)}>
        {session.models.map((m, i) => (
          <button key={m.bookId + ':' + m.page} className={'kid-tile' + (m.done ? ' done' : '')}
            style={{ ['--c' as string]: COLORS[i % COLORS.length] }}
            onClick={() => setKid({ ...session, current: i })} aria-label={toDutch(m.name) + (m.done ? ', klaar' : '')}>
            <ModelThumb bookId={m.bookId} page={m.page} endPage={m.endPage} className="kid-tile-img" />
            <span className="kid-tile-name">{toDutch(m.name)}</span>
            {m.done && <span className="kid-tile-star" aria-hidden="true">⭐</span>}
            {!m.done && m.pos && <span className="kid-tile-busy" aria-hidden="true">🔧</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

function KidBuild({ index, task, lock, onHome }: { index: number; task: KidTask; lock: React.ReactNode; onHome?: () => void }) {
  const { book, phase, doc } = useBookDoc(task.bookId)
  const [screen, setScreen] = useState<'start' | 'build' | 'done'>(task.done ? 'done' : task.pos ? 'build' : 'start')
  const viewer = useRef<FrameViewerHandle>(null)
  const [info, setInfo] = useState<FrameInfo>()
  // Where to start: read once, so saving the position does not move the viewer.
  const [start, setStart] = useState(() => getKid()?.models[index]?.pos ?? { page: task.page, frame: 0 })
  // A model rebuilt in 3D: the child builds in 3D (turn it, zoom in); the booklet is one tap away.
  const m3d = book ? models3dFor(book.code, task.page, task.endPage)[0] : undefined
  const [view, setView] = useState<'3d' | 'boek'>('3d')
  const use3d = !!m3d && view === '3d'
  const [step3d, setStep3dState] = useState(() => getKid()?.models[index]?.step3d ?? 1)
  const setStep3d = (s: number) => { setStep3dState(s); updateKidModel(index, { step3d: s }) }

  const onChange = useCallback((i: FrameInfo) => {
    setInfo(i)
    updateKidModel(index, { pos: { page: i.page, frame: i.frame } })
  }, [index])
  const finish = useCallback(() => {
    updateKidModel(index, { done: true, pos: undefined })
    setProgress(task.bookId, task.page, task.name, 'gelukt')
    setScreen('done')
  }, [index, task.bookId, task.page, task.name])
  const restart = () => {
    updateKidModel(index, { pos: undefined, done: false, step3d: undefined })
    setStart({ page: task.page, frame: 0 })
    setStep3dState(1)
    setScreen('start')
  }

  const build = () => {
    setStart(getKid()?.models[index]?.pos ?? { page: task.page, frame: 0 })
    setScreen('build')
  }

  const name = toDutch(task.name)
  const photo = (cls: string) => <ModelThumb bookId={task.bookId} page={task.page} endPage={task.endPage} doc={doc} className={cls} />
  // The finished model, turning slowly; the photo while three.js loads.
  const hero = () => m3d
    ? <Suspense fallback={photo('kid-hero')}><Stage3D model={m3d} step={m3d.steps + 1} className="kid-hero" /></Suspense>
    : photo('kid-hero')

  let body: React.ReactNode
  if (book === null || phase.kind === 'error') {
    body = (
      <div className="kid-center">
        <div className="kid-big-emoji" aria-hidden="true">🙈</div>
        <p className="kid-parent-note">Dit boekje kan niet geopend worden. Vraag papa of mama.</p>
        {onHome && <button className="kid-home" onClick={onHome} aria-label="Iets anders kiezen">{<TilesIcon />}</button>}
      </div>
    )
  } else if (!doc || phase.kind !== 'ready') {
    body = <div className="kid-center"><div className="kid-spinner" aria-label="Even wachten" /></div>
  } else if (screen === 'start') {
    body = (
      <div className="kid-center">
        {hero()}
        <h1 className="kid-name">{name}</h1>
        <button className="kid-go" onClick={build} aria-label="Begin met bouwen">▶</button>
      </div>
    )
  } else if (screen === 'done') {
    body = (
      <div className="kid-center kid-done">
        <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 8) * 0.15}s` }} />
        ))}</div>
        <div className="kid-stars" aria-label="Klaar!">⭐⭐⭐</div>
        {hero()}
        <h1 className="kid-name">Klaar!</h1>
        <div className="kid-row">
          <button className="kid-again" onClick={restart} aria-label="Nog een keer">↺</button>
          {onHome && <button className="kid-home" onClick={onHome} aria-label="Iets anders bouwen">{<TilesIcon />}</button>}
        </div>
      </div>
    )
  } else if (use3d && m3d) {
    const at = Math.min(step3d, m3d.steps) - 1
    const last = step3d >= m3d.steps
    body = (
      <>
        <div className="kid-stage">
          <Suspense fallback={<div className="kid-center"><div className="kid-spinner" aria-label="Even wachten" /></div>}>
            <Stage3D model={m3d} step={step3d} className="kid3d-fill" />
          </Suspense>
        </div>
        <footer className="kid-foot">
          <button className="kid-back" onClick={() => setStep3d(step3d - 1)} disabled={step3d <= 1} aria-label="Terug">◀</button>
          <div className="kid-progress" aria-label={`Stap ${at + 1} van ${m3d.steps}`}>
            {Array.from({ length: m3d.steps }, (_, i) => (
              <span key={i} className={i < at ? 'done' : i === at ? 'now' : ''} style={{ background: i <= at ? COLORS[i % COLORS.length] : undefined }} />
            ))}
          </div>
          <button className={'kid-next' + (last ? ' finish' : '')} onClick={() => (last ? finish() : setStep3d(step3d + 1))} aria-label={last ? 'Klaar' : 'Verder'}>
            {last ? '🏁' : '▶'}
          </button>
        </footer>
      </>
    )
  } else {
    const total = info?.total
    const at = info?.index ?? 0
    body = (
      <>
        <div className="kid-stage">
          <FrameViewer ref={viewer} doc={doc} mode="stappen" from={task.page} to={task.endPage} start={start} onChange={onChange} onEnd={finish} />
        </div>
        <footer className="kid-foot">
          <button className="kid-back" onClick={() => viewer.current?.flip(-1)} disabled={info?.atStart} aria-label="Terug">◀</button>
          {total ? (
            <div className={'kid-progress' + (total > 16 ? ' tiny' : '')} aria-label={`Stap ${at + 1} van ${total}`}>
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className={i < at ? 'done' : i === at ? 'now' : ''} style={{ background: i <= at ? COLORS[i % COLORS.length] : undefined }} />
              ))}
            </div>
          ) : <div className="kid-progress" />}
          <button className={'kid-next' + (info?.atEnd ? ' finish' : '')} onClick={() => (info?.atEnd ? finish() : viewer.current?.flip(1))} aria-label={info?.atEnd ? 'Klaar' : 'Verder'}>
            {info?.atEnd ? '🏁' : '▶'}
          </button>
        </footer>
      </>
    )
  }

  return (
    <div className={'kid-screen kid-' + screen}>
      <header className="kid-top">
        {screen === 'build' && doc ? (
          <button className="kid-mini" onClick={() => setScreen('start')} aria-label="Zo wordt het">{photo('kid-mini-img')}</button>
        ) : onHome && screen === 'start' ? (
          <button className="kid-home small" onClick={onHome} aria-label="Iets anders kiezen">{<TilesIcon />}</button>
        ) : <span />}
        {screen === 'build' && m3d && (
          <button className="kid-switch" onClick={() => setView(use3d ? 'boek' : '3d')} aria-label={use3d ? 'Kijk in het boekje' : 'Kijk in 3D'}>
            {use3d ? '📖' : <CubeIcon />}
          </button>
        )}
        {lock}
      </header>
      {body}
    </div>
  )
}

/** A lock a parent holds for 3 seconds; a short tap does nothing. */
function HoldToUnlock({ onUnlock }: { onUnlock: () => void }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef(0)
  const stop = () => { setHolding(false); window.clearTimeout(timer.current) }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <button
      className={'kid-lock' + (holding ? ' holding' : '')}
      aria-label="Voor ouders: 3 tellen vasthouden"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setHolding(true)
        timer.current = window.setTimeout(() => { stop(); onUnlock() }, 3000)
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle className="ring" cx="24" cy="24" r="21" />
        <rect x="15" y="22" width="18" height="14" rx="3" fill="currentColor" />
        <path d="M18 22v-4a6 6 0 0 1 12 0v4" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    </button>
  )
}
