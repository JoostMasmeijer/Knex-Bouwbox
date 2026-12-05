import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { FrameViewer, type FrameInfo, type FrameViewerHandle } from '../components/FrameViewer'
import { ensureThumb, ModelThumb } from '../components/ModelThumb'
import { models3dFor } from '../data/models3d'
import { toDutch } from '../data/names-nl'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setProgress, thumbId } from '../lib/db'
import { go } from '../lib/route'
import { listKids, reportBuild, useSession, type Kid } from '../lib/cloud'
import { startForKid } from '../lib/family'
import { getKid, getTablet, setKid, setTablet, updateKidModel, type KidSession, type KidTask } from '../lib/settings'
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
  const [gate, setGate] = useState(false)
  const tablet = getTablet()
  useWakeLock()
  const i = session.current
  const task = i !== undefined ? session.models[i] : undefined
  const many = session.models.length > 1
  const toChooser = () => setKid({ ...session, current: undefined })

  return (
    <div className="kid">
      {task && i !== undefined ? (
        <KidBuild key={i} index={i} task={task} kid={session.kid} lock={<HoldToUnlock onUnlock={() => setGate(true)} />} onHome={many ? toChooser : undefined} />
      ) : (
        <KidChooser session={session} lock={<HoldToUnlock onUnlock={() => setGate(true)} />} />
      )}
      {gate && <MathGate onPass={() => { setGate(false); setParent(true) }} onCancel={() => setGate(false)} />}

      {parent && (
        <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) setParent(false) }}>
          <div className="panel" role="dialog" aria-modal="true" aria-label="Voor ouders">
            <div className="phead">
              <h2>Voor ouders</h2>
              <button className="x" onClick={() => setParent(false)} aria-label="Sluiten">×</button>
            </div>
            <p>{session.kid ? `${session.kid.animal} ${session.kid.name} · ` : ''}{task ? toDutch(task.name) : `${session.models.length} modellen klaargezet`}</p>
            <div className="actions col">
              {many && task && <button className="btn big" onClick={() => { setParent(false); toChooser() }}>Naar de keuzeplaatjes</button>}
              {session.kid && <button className="btn big" onClick={() => setKid(undefined)}>Ander kind</button>}
              {tablet ? (
                <button className="btn big" onClick={() => { setKid(undefined); setTablet(false); go({ name: 'home' }) }}>Kindertablet uitzetten</button>
              ) : <>
              <button className="btn pri big" onClick={() => {
                setKid(undefined)
                const m = task ?? session.models[0]
                go(m ? { name: 'book', id: m.bookId, page: m.page } : { name: 'home' })
              }}>Andere modellen kiezen</button>
              <button className="btn big" onClick={() => { setKid(undefined); go({ name: 'home' }) }}>Kindermodus stoppen</button>
              </>}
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
  // On a new tablet the photos are not there yet: fetch each booklet once and make them.
  const ids = session.models.map((m) => thumbId(m.bookId, m.page))
  const have = useLiveQuery(() => db.thumbs.bulkGet(ids), [ids.join('|')])
  const missing = have ? [...new Set(session.models.filter((_, i) => !have[i]).map((m) => m.bookId))] : []
  const [trouble, setTrouble] = useState<Record<string, string>>({})
  return (
    <div className="kid-screen kid-choose">
      <header className="kid-top">
        <div className="kid-stars-small" aria-label={`${done} klaar`}>{'⭐'.repeat(Math.min(done, 8))}</div>
        {lock}
      </header>
      {missing.map((id) => (
        <PhotoMaker key={id} bookId={id} models={session.models.filter((m) => m.bookId === id)}
          onTrouble={(msg) => setTrouble((t) => (t[id] === msg ? t : { ...t, [id]: msg }))} />
      ))}
      <div className={'kid-tiles n' + Math.min(session.models.length, 6)}>
        {session.models.map((m, i) => (
          <button key={m.bookId + ':' + m.page} className={'kid-tile' + (m.done ? ' done' : '')}
            style={{ ['--c' as string]: COLORS[i % COLORS.length] }}
            onClick={() => setKid({ ...session, current: i })} aria-label={toDutch(m.name) + (m.done ? ', klaar' : '')}>
            <ModelThumb bookId={m.bookId} page={m.page} endPage={m.endPage} className="kid-tile-img"
              fallback={trouble[m.bookId]
                ? <span className="kid-tile-wait"><span aria-hidden="true">📶</span><small>{trouble[m.bookId]}</small></span>
                : <span className="kid-spinner small" aria-label="Even laden" />} />
            <span className="kid-tile-name">{toDutch(m.name)}</span>
            {m.done && <span className="kid-tile-star" aria-hidden="true">⭐</span>}
            {!m.done && m.pos && <span className="kid-tile-busy" aria-hidden="true">🔧</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Fetches a booklet (once, then it stays on this device) and makes the photos of its models. */
function PhotoMaker({ bookId, models, onTrouble }: { bookId: string; models: KidTask[]; onTrouble: (msg: string) => void }) {
  const { doc, phase, retry } = useBookDoc(bookId)
  const tell = useRef(onTrouble)
  tell.current = onTrouble
  useEffect(() => {
    if (doc) for (const m of models) ensureThumb(doc, m.bookId, m.page, m.endPage)
  }, [doc, models])
  useEffect(() => {
    if (phase.kind !== 'error') return
    tell.current('Het boekje komt niet binnen. Is er internet? Ik probeer het steeds opnieuw.')
    // Try again when the tablet is back online.
    const again = () => retry()
    addEventListener('online', again)
    const t = setInterval(again, 30000)
    return () => { removeEventListener('online', again); clearInterval(t) }
  }, [phase, retry])
  return null
}

function KidBuild({ index, task, kid, lock, onHome }: { index: number; task: KidTask; kid?: KidSession['kid']; lock: React.ReactNode; onHome?: () => void }) {
  const { book, phase, doc } = useBookDoc(task.bookId)
  const [screen, setScreen] = useState<'start' | 'build' | 'done'>(task.done ? 'done' : task.pos ? 'build' : 'start')
  const viewer = useRef<FrameViewerHandle>(null)
  const [info, setInfo] = useState<FrameInfo>()
  // Where to start: read once, so saving the position does not move the viewer.
  const [start, setStart] = useState(() => getKid()?.models[index]?.pos ?? { page: task.page, frame: 0 })
  // A model rebuilt in 3D: the child builds in 3D (turn it, zoom in); the booklet is one tap away.
  const m3ds = book ? models3dFor(book.code, task.page, task.endPage) : []
  const m3d = m3ds[0]
  // A page can hold two models (IJshoorntje and Vis): their steps follow each other.
  const seq = m3ds.flatMap((m) => Array.from({ length: m.steps }, (_, i) => ({ m, s: i + 1 })))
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
    // Family: store it and send the parent a seintje.
    if (kid && !task.done) reportBuild(kid, { bookId: task.bookId, page: task.page, name: task.name, dutch: toDutch(task.name) }, 'gelukt').catch(() => {})
    setScreen('done')
  }, [index, task.bookId, task.page, task.name, task.done, kid])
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
    const total3d = seq.length
    const at = Math.min(step3d, total3d) - 1
    const last = step3d >= total3d
    const cur = seq[at]
    body = (
      <>
        <div className="kid-stage">
          <Suspense fallback={<div className="kid-center"><div className="kid-spinner" aria-label="Even wachten" /></div>}>
            <Stage3D key={cur.m.id} model={cur.m} step={cur.s} className="kid3d-fill" />
          </Suspense>
        </div>
        <footer className="kid-foot">
          <button className="kid-back" onClick={() => setStep3d(step3d - 1)} disabled={step3d <= 1} aria-label="Terug">◀</button>
          <div className="kid-progress" aria-label={`Stap ${at + 1} van ${total3d}`}>
            {Array.from({ length: total3d }, (_, i) => (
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

/** Before the parent menu: a sum a young child cannot do (yet). */
function MathGate({ onPass, onCancel }: { onPass: () => void; onCancel: () => void }) {
  const make = () => { const a = 6 + Math.floor(Math.random() * 7), b = 4 + Math.floor(Math.random() * 6); return { a, b } }
  const [q, setQ] = useState(make)
  const [answer, setAnswer] = useState('')
  const [wrong, setWrong] = useState(false)
  const press = (d: string) => {
    const next = (answer + d).slice(0, 3)
    setAnswer(next)
    setWrong(false)
    if (next.length >= String(q.a + q.b).length) {
      if (Number(next) === q.a + q.b) onPass()
      else { setWrong(true); setAnswer(''); setQ(make()) }
    }
  }
  return (
    <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div className="panel mathgate" role="dialog" aria-modal="true" aria-label="Voor ouders: reken de som uit">
        <div className="phead">
          <h2>Voor ouders</h2>
          <button className="x" onClick={onCancel} aria-label="Sluiten">×</button>
        </div>
        <p className="sum" aria-live="polite">{q.a} + {q.b} = <b>{answer || '?'}</b></p>
        {wrong && <p className="mute">Niet goed, probeer deze.</p>}
        <div className="pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => <button key={d} className="btn big" onClick={() => press(d)}>{d}</button>)}
          <button className="btn big" onClick={() => setAnswer('')} aria-label="Wissen">⌫</button>
        </div>
      </div>
    </div>
  )
}

/** The children's tablet: "Wie gaat er bouwen?" — each child taps their animal. */
export function KidPicker() {
  const session = useSession()
  const [kids, setKids] = useState<Kid[]>()
  const [note, setNote] = useState('')
  const [gate, setGate] = useState(false)
  const [parent, setParent] = useState(false)
  const [busy, setBusy] = useState('')
  useWakeLock()
  useEffect(() => {
    if (!session) return
    const load = () => listKids().then(setKids).catch(() => setNote('offline'))
    load()
    const onFocus = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onFocus)
    return () => document.removeEventListener('visibilitychange', onFocus)
  }, [session])

  const pick = async (k: Kid) => {
    setBusy(k.id); setNote('')
    try {
      const r = await startForKid(k)
      if (!r.started) setNote(k.id)
    } catch { setNote('offline') } finally { setBusy('') }
  }

  return (
    <div className="kid">
      <div className="kid-screen kid-choose">
        <header className="kid-top">
          <span />
          <HoldToUnlock onUnlock={() => setGate(true)} />
        </header>
        {session === null ? (
          <div className="kid-center"><div className="kid-big-emoji" aria-hidden="true">🔑</div><p className="kid-parent-note">Vraag papa of mama om in te loggen.</p></div>
        ) : !kids ? (
          note === 'offline'
            ? <div className="kid-center"><div className="kid-big-emoji" aria-hidden="true">📶</div><p className="kid-parent-note">Geen internet. Probeer het zo nog eens.</p></div>
            : <div className="kid-center"><div className="kid-spinner" aria-label="Even wachten" /></div>
        ) : (
          <>
            <h1 className="kid-question">Wie gaat er bouwen?</h1>
            <div className={'kid-tiles who n' + Math.min(kids.length, 6)}>
              {kids.map((k, i) => (
                <button key={k.id} className="kid-tile who" style={{ ['--c' as string]: COLORS[i % COLORS.length] }} onClick={() => pick(k)} disabled={!!busy} aria-label={k.name}>
                  <span className="who-animal" aria-hidden="true">{busy === k.id ? '⏳' : k.animal}</span>
                  <span className="kid-tile-name">{k.name}</span>
                  {note === k.id && <span className="who-empty">Nog niks op je lijstje 🙂</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {gate && <MathGate onPass={() => { setGate(false); setParent(true) }} onCancel={() => setGate(false)} />}
      {parent && (
        <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) setParent(false) }}>
          <div className="panel" role="dialog" aria-modal="true" aria-label="Voor ouders">
            <div className="phead"><h2>Voor ouders</h2><button className="x" onClick={() => setParent(false)} aria-label="Sluiten">×</button></div>
            <p>Dit is de kindertablet. Lijstjes vul je in de Bouwbox op je eigen telefoon, met de knop <b>Kind</b> bij Modellen.</p>
            <div className="actions col">
              <button className="btn pri big" onClick={() => { setTablet(false); go({ name: session ? 'home' : 'storage' }) }}>{session ? 'Kindertablet uitzetten' : 'Uitzetten en inloggen'}</button>
              <button className="btn" onClick={() => setParent(false)}>Terug</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
