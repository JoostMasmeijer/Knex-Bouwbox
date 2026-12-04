import { useCallback, useEffect, useRef, useState } from 'react'
import { FrameViewer, type FrameInfo, type FrameViewerHandle } from '../components/FrameViewer'
import { ModelThumb } from '../components/ModelThumb'
import { toDutch } from '../data/names-nl'
import { go } from '../lib/route'
import { setKidTask, type KidTask } from '../lib/settings'
import { useBookDoc } from '../lib/useBookDoc'
import { useWakeLock } from '../lib/wakelock'

// Child mode: one model, chosen by a parent. Made for children from 4 years:
// no reading needed, very large buttons, nothing that deletes or leaves.
// A parent leaves by holding the lock for 3 seconds.

const COLORS = ['#e02a2f', '#1f5fc4', '#ffc40c', '#1b9a4b', '#7a3fc0', '#f07a12']

export function KidMode({ task }: { task: KidTask }) {
  const { book, phase, doc } = useBookDoc(task.bookId)
  const [screen, setScreen] = useState<'start' | 'build' | 'done'>(task.done ? 'done' : task.pos ? 'build' : 'start')
  const [parent, setParent] = useState(false)
  useWakeLock()

  const viewer = useRef<FrameViewerHandle>(null)
  const [info, setInfo] = useState<FrameInfo>()
  const taskRef = useRef(task)
  taskRef.current = task

  const onChange = useCallback((i: FrameInfo) => {
    setInfo(i)
    setKidTask({ ...taskRef.current, pos: { page: i.page, frame: i.frame } })
  }, [])
  const finish = useCallback(() => {
    setKidTask({ ...taskRef.current, done: true })
    setScreen('done')
  }, [])
  const restart = () => {
    setKidTask({ ...taskRef.current, pos: undefined, done: false })
    setScreen('start')
  }

  const name = toDutch(task.name)
  const lock = <HoldToUnlock onUnlock={() => setParent(true)} />

  let body: React.ReactNode
  if (book === null || phase.kind === 'error') {
    body = (
      <div className="kid-center">
        <div className="kid-big-emoji" aria-hidden="true">🙈</div>
        <p className="kid-parent-note">Dit boekje kan niet geopend worden. Vraag papa of mama.</p>
      </div>
    )
  } else if (!doc || phase.kind !== 'ready') {
    body = <div className="kid-center"><div className="kid-spinner" aria-label="Even wachten" /></div>
  } else if (screen === 'start') {
    body = (
      <div className="kid-center">
        <ModelThumb bookId={task.bookId} page={task.page} endPage={task.endPage} doc={doc} className="kid-hero" />
        <h1 className="kid-name">{name}</h1>
        <button className="kid-go" onClick={() => setScreen('build')} aria-label="Begin met bouwen">▶</button>
      </div>
    )
  } else if (screen === 'done') {
    body = (
      <div className="kid-center kid-done">
        <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 8) * 0.15}s` }} />
        ))}</div>
        <div className="kid-stars" aria-label="Klaar!">⭐⭐⭐</div>
        <ModelThumb bookId={task.bookId} page={task.page} endPage={task.endPage} doc={doc} className="kid-hero" />
        <h1 className="kid-name">Klaar!</h1>
        <button className="kid-again" onClick={restart} aria-label="Nog een keer">↺</button>
      </div>
    )
  } else {
    const total = info?.total
    const index = info?.index ?? 0
    body = (
      <>
        <div className="kid-stage">
          <FrameViewer
            ref={viewer}
            doc={doc}
            mode="stappen"
            from={task.page}
            to={task.endPage}
            start={task.pos ?? { page: task.page, frame: 0 }}
            onChange={onChange}
            onEnd={finish}
          />
        </div>
        <footer className="kid-foot">
          <button className="kid-back" onClick={() => viewer.current?.flip(-1)} disabled={info?.atStart} aria-label="Terug">◀</button>
          {total ? (
            <div className="kid-progress" aria-label={`Stap ${index + 1} van ${total}`}>
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className={i < index ? 'done' : i === index ? 'now' : ''} style={{ background: i <= index ? COLORS[i % COLORS.length] : undefined }} />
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
    <div className={'kid kid-' + screen}>
      <header className="kid-top">
        {screen === 'build' && doc ? (
          <button className="kid-mini" onClick={() => setScreen('start')} aria-label="Zo wordt het">
            <ModelThumb bookId={task.bookId} page={task.page} endPage={task.endPage} doc={doc} className="kid-mini-img" />
          </button>
        ) : <span />}
        {lock}
      </header>
      {body}

      {parent && (
        <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) setParent(false) }}>
          <div className="panel" role="dialog" aria-modal="true" aria-label="Voor ouders">
            <div className="phead">
              <h2>Voor ouders</h2>
              <button className="x" onClick={() => setParent(false)} aria-label="Sluiten">×</button>
            </div>
            <p>{name} · {book?.title}</p>
            <div className="actions col">
              <button className="btn pri big" onClick={() => { setKidTask(undefined); go({ name: 'book', id: task.bookId, page: task.page }) }}>Ander model kiezen</button>
              <button className="btn big" onClick={() => { setKidTask(undefined); go({ name: 'home' }) }}>Kindermodus stoppen</button>
              <button className="btn" onClick={() => setParent(false)}>Verder bouwen</button>
            </div>
          </div>
        </div>
      )}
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
