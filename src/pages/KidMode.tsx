import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { FrameViewer, type FrameInfo, type FrameViewerHandle } from '../components/FrameViewer'
import { ensureThumb, ModelPicture } from '../components/ModelThumb'
import { Steps } from '../components/Steps'
import { buildFor, OWN_CODE } from '../data/builds'
import { CATALOG } from '../data/catalog'
import { model3dById } from '../data/models3d'
import { toDutch } from '../data/names-nl'
import { useLiveQuery } from 'dexie-react-hooks'
import { addFromCatalog, catalogBookId } from '../lib/books'
import { db, setProgress, thumbId } from '../lib/db'
import { go } from '../lib/route'
import { useSession, type Kid } from '../lib/cloud'
import { familyFromCache, loadFamily, reportBuild, startForKid } from '../lib/family'
import type { Model3D } from '../lib/knex3d'
import { getKid, getTablet, setKid, setTablet, updateKidModel, type KidSession, type KidTask } from '../lib/settings'
import { useBookDoc } from '../lib/useBookDoc'
import { useWakeLock } from '../lib/wakelock'
import { has3D } from '../lib/webgl'

// Child mode: only the models a parent chose. Made for children from 4 years:
// no reading needed, very large buttons, nothing that deletes or leaves.
// A parent leaves by holding the lock for 3 seconds.

// three.js is large: load the 3D view only for a model that has one.
const BuildStage = lazy(() => import('../components/BuildStage'))
const Spinner = () => <div className="kid-center"><div className="kid-spinner" aria-label="Even wachten" /></div>
const nameOf = (t: KidTask) => buildFor(t)?.dutch ?? toDutch(t.name)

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
            <p>{session.kid ? `${session.kid.animal} ${session.kid.name} · ` : ''}{task ? nameOf(task) : `${session.models.length} modellen klaargezet`}</p>
            <div className="actions col">
              {session.kid && <button className="btn big" onClick={() => setKid(undefined)}>Ander kind</button>}
              {tablet ? (
                <button className="btn big" onClick={() => { setKid(undefined); setTablet(false); go({ name: 'home' }) }}>Kindertablet uitzetten</button>
              ) : <>
              <button className="btn pri big" onClick={() => {
                setKid(undefined)
                go({ name: 'home' })
              }}>Terug naar de gewone app</button>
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
  // Models with a 3D version bring their own picture.
  const photos = session.models.filter((m) => !buildFor(m)?.m3d)
  const ids = photos.map((m) => thumbId(m.bookId, m.page))
  const have = useLiveQuery(() => db.thumbs.bulkGet(ids), [ids.join('|')])
  const missing = have ? [...new Set(photos.filter((_, i) => !have[i]).map((m) => m.bookId))] : []
  const [trouble, setTrouble] = useState<Record<string, string>>({})
  return (
    <div className="kid-screen kid-choose">
      <header className="kid-top">
        <div className="kid-stars-small" aria-label={`${done} klaar`}>{'⭐'.repeat(Math.min(done, 8))}</div>
        {lock}
      </header>
      {missing.map((id) => (
        <PhotoMaker key={id} bookId={id} models={photos.filter((m) => m.bookId === id)}
          onTrouble={(msg) => setTrouble((t) => (t[id] === msg ? t : { ...t, [id]: msg }))} />
      ))}
      <div className={'kid-tiles n' + Math.min(session.models.length, 6)}>
        {session.models.map((m, i) => (
          <button key={[m.bookId, m.page, m.part ?? 0].join(':')} className={'kid-tile' + (m.done ? ' done' : '')}
            style={{ ['--c' as string]: COLORS[i % COLORS.length] }}
            onClick={() => setKid({ ...session, current: i })} aria-label={nameOf(m) + (m.done ? ', klaar' : '')}>
            <ModelPicture model={m} className="kid-tile-img"
              fallback={trouble[m.bookId]
                ? <span className="kid-tile-wait"><span aria-hidden="true">📶</span><small>{trouble[m.bookId]}</small></span>
                : <span className="kid-spinner small" aria-label="Even laden" />} />
            <span className="kid-tile-name">{nameOf(m)}</span>
            {m.done && <span className="kid-tile-star" aria-hidden="true">⭐</span>}
            {!m.done && (m.pos || (m.stap3d ?? 1) > 1) && <span className="kid-tile-busy" aria-hidden="true">🔧</span>}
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

interface BuildProps { index: number; task: KidTask; kid?: KidSession['kid']; lock: React.ReactNode; onHome?: () => void }

function KidBuild(p: BuildProps) {
  const m3d = model3dById(buildFor(p.task)?.m3d ?? '')
  return m3d && (has3D() || p.task.bookId === OWN_CODE) ? <KidBuild3D {...p} model={m3d} /> : <KidBuildBook {...p} />
}

/** Finished: remember it here, and tell the family (a seintje on the parent's phone). */
function finishTask(index: number, task: KidTask, kid: KidSession['kid']) {
  updateKidModel(index, { done: true, pos: undefined, stap3d: undefined })
  setProgress(task.bookId, task.page, task.name, 'gelukt', task.part)
  if (kid && !task.done) reportBuild({ kid: { id: kid.id, name: kid.name }, bookId: task.bookId, page: task.page, part: task.part ?? 0, name: task.name, dutch: nameOf(task), status: 'gelukt' })
}

/** Building in 3D. Needs no booklet, so it always works without internet. */
function KidBuild3D({ index, task, kid, lock, onHome, model }: BuildProps & { model: Model3D }) {
  const [step, setStepState] = useState(() => Math.min(task.stap3d ?? 1, model.steps))
  const [screen, setScreen] = useState<'start' | 'build' | 'done'>(task.done ? 'done' : step > 1 ? 'build' : 'start')
  const setStep = (n: number) => { setStepState(n); updateKidModel(index, { stap3d: n }) }
  const picture = (cls: string) => <ModelPicture model={task} className={cls} />
  const finish = () => { finishTask(index, task, kid); setScreen('done') }
  const restart = () => { updateKidModel(index, { done: false, stap3d: undefined }); setStepState(1); setScreen('start') }
  return (
    <div className={'kid-screen kid-' + screen}>
      <header className="kid-top">
        {screen === 'build'
          ? <button className="kid-mini" onClick={() => setScreen('start')} aria-label="Zo wordt het">{picture('kid-mini-img')}</button>
          : onHome && screen === 'start' ? <HomeButton onHome={onHome} small /> : <span />}
        {lock}
      </header>
      {screen === 'start' && (
        <div className="kid-center">
          {picture('kid-hero')}
          <h1 className="kid-name">{nameOf(task)}</h1>
          <button className="kid-go" onClick={() => setScreen('build')} aria-label="Begin met bouwen">▶</button>
        </div>
      )}
      {screen === 'build' && <>
        <div className="kid-stage">{has3D()
          ? <Suspense fallback={<Spinner />}><BuildStage model={model} step={step} className="grow" /></Suspense>
          : <div className="kid-center"><div className="kid-big-emoji" aria-hidden="true">🙈</div><p className="kid-parent-note">Dit apparaat kan geen 3D laten zien. Vraag papa of mama.</p></div>}</div>
        <Steps at={step} total={model.steps} onGo={setStep} onEnd={finish} />
      </>}
      {screen === 'done' && (
        <Done name={nameOf(task)} onAgain={restart} onHome={onHome}>
          {has3D() ? <Suspense fallback={picture('kid-hero')}><BuildStage model={model} step={model.steps + 1} className="kid-hero" /></Suspense> : picture('kid-hero')}
        </Done>
      )}
    </div>
  )
}

const HomeButton = ({ onHome, small }: { onHome: () => void; small?: boolean }) =>
  <button className={'kid-home' + (small ? ' small' : '')} onClick={onHome} aria-label="Iets anders kiezen"><TilesIcon /></button>

function Done({ name, children, onAgain, onHome }: { name: string; children: React.ReactNode; onAgain: () => void; onHome?: () => void }) {
  return (
    <div className="kid-center kid-done">
      <div className="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 8) * 0.15}s` }} />
      ))}</div>
      <div className="kid-stars" aria-hidden="true">⭐⭐⭐</div>
      {children}
      <h1 className="kid-name" aria-label={`${name} is klaar`}>Klaar!</h1>
      <div className="kid-row">
        <button className="kid-again" onClick={onAgain} aria-label="Nog een keer">↺</button>
        {onHome && <HomeButton onHome={onHome} />}
      </div>
    </div>
  )
}

/** Building from the booklet, one step at a time. */
function KidBuildBook({ index, task, kid, lock, onHome }: BuildProps) {
  const { book, phase, doc } = useBookDoc(task.bookId)
  // Not on this device yet (the 3D version needs no booklet): get it.
  const item = CATALOG.find((c) => catalogBookId(c.code) === task.bookId)
  useEffect(() => { if (book === null && item) addFromCatalog(item) }, [book, item])
  const [screen, setScreen] = useState<'start' | 'build' | 'done'>(task.done ? 'done' : task.pos ? 'build' : 'start')
  const viewer = useRef<FrameViewerHandle>(null)
  const [info, setInfo] = useState<FrameInfo>()
  // Where to start: read once, so saving the position does not move the viewer.
  const [start, setStart] = useState(() => getKid()?.models[index]?.pos ?? { page: task.page, frame: 0 })
  const onChange = useCallback((i: FrameInfo) => {
    setInfo(i)
    updateKidModel(index, { pos: { page: i.page, frame: i.frame } })
  }, [index])
  const finish = useCallback(() => { finishTask(index, task, kid); setScreen('done') }, [index, task, kid])
  const restart = () => {
    updateKidModel(index, { pos: undefined, done: false })
    setStart({ page: task.page, frame: 0 })
    setScreen('start')
  }
  const build = () => {
    setStart(getKid()?.models[index]?.pos ?? { page: task.page, frame: 0 })
    setScreen('build')
  }
  const photo = (cls: string) => <ModelPicture model={task} doc={doc} className={cls} />

  let body: React.ReactNode
  if ((book === null && !item) || phase.kind === 'error') {
    body = (
      <div className="kid-center">
        <div className="kid-big-emoji" aria-hidden="true">🙈</div>
        <p className="kid-parent-note">Dit boekje kan niet geopend worden. Vraag papa of mama.</p>
        {onHome && <HomeButton onHome={onHome} />}
      </div>
    )
  } else if (!doc || phase.kind !== 'ready') body = <Spinner />
  else if (screen === 'start') {
    body = (
      <div className="kid-center">
        {photo('kid-hero')}
        <h1 className="kid-name">{nameOf(task)}</h1>
        <button className="kid-go" onClick={build} aria-label="Begin met bouwen">▶</button>
      </div>
    )
  } else if (screen === 'done') body = <Done name={nameOf(task)} onAgain={restart} onHome={onHome}>{photo('kid-hero')}</Done>
  else {
    const at = (info?.index ?? 0) + 1
    body = (
      <>
        <div className="kid-stage">
          <FrameViewer ref={viewer} doc={doc} mode="stappen" from={task.page} to={task.endPage} start={start} onChange={onChange} onEnd={finish} />
        </div>
        <Steps at={at} total={info?.total} first={info?.atStart ?? true} last={!!info?.atEnd} onGo={(n) => viewer.current?.flip(n >= at ? 1 : -1)} onEnd={finish} />
      </>
    )
  }
  return (
    <div className={'kid-screen kid-' + screen}>
      <header className="kid-top">
        {screen === 'build' && doc
          ? <button className="kid-mini" onClick={() => setScreen('start')} aria-label="Zo wordt het">{photo('kid-mini-img')}</button>
          : onHome && screen === 'start' ? <HomeButton onHome={onHome} small /> : <span />}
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
  // The last known children right away; the server only refreshes them.
  const [kids, setKids] = useState<Kid[] | undefined>(() => familyFromCache()?.kids)
  const [note, setNote] = useState('')
  const [gate, setGate] = useState(false)
  const [parent, setParent] = useState(false)
  const [busy, setBusy] = useState('')
  useWakeLock()
  useEffect(() => {
    if (!session) return
    const load = () => loadFamily().then((f) => setKids(f.kids)).catch(() => setNote('offline'))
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
        {session === null && !kids ? (
          <div className="kid-center"><div className="kid-big-emoji" aria-hidden="true">🔑</div><p className="kid-parent-note">Vraag papa of mama om in te loggen.</p></div>
        ) : !kids?.length ? (
          kids ? <div className="kid-center"><div className="kid-big-emoji" aria-hidden="true">🧒</div><p className="kid-parent-note">Er zijn nog geen kinderen toegevoegd.</p></div>
            : note === 'offline'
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
            <p>Dit is de kindertablet. Lijstjes vul je in de Bouwbox op je eigen telefoon, door bij een model op het dier van je kind te tikken.</p>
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
