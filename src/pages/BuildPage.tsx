import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useState } from 'react'
import { ModelPicture } from '../components/ModelThumb'
import { BUILDS, buildsFromBooks, OWN_CODE, type Build } from '../data/builds'
import { CATALOG } from '../data/catalog'
import { MODELS_3D } from '../data/models3d'
import { SET_12418 } from '../data/parts'
import { addFromCatalog } from '../lib/books'
import { db, setProgress, thumbId } from '../lib/db'
import { partsFor } from '../lib/knex3d'
import { go } from '../lib/route'
import { getAges, getBoxes, getKidList, sameModel, setAge, toggleKidList, useSetting } from '../lib/settings'
import { useBookDoc } from '../lib/useBookDoc'

const KidToggles = lazy(() => import('./Family').then((m) => ({ default: m.KidToggles })))
const PartsNeeded = lazy(() => import('../components/PartsNeeded'))

export const boxName = (code: string) => CATALOG.find((c) => c.code === code)?.name

/** Everything about one model: what it looks like, for whom, and start building. */
export function BuildPage({ id }: { id: string }) {
  const books = useLiveQuery(() => db.books.toArray())
  if (!books) return null
  const build = [...BUILDS, ...buildsFromBooks(books)].find((b) => b.id === id)
  if (!build) return <div className="empty"><h1>Dit model is er niet</h1><a className="btn pri big" href="#/">Naar alle modellen</a></div>
  return <Detail key={build.id} b={build} />
}

function Detail({ b }: { b: Build }) {
  const own = b.code === OWN_CODE
  const ages = useSetting(getAges)
  const boxes = useSetting(getBoxes)
  const age = ages[b.id] ?? b.age
  const status = useLiveQuery(() => db.progress.get(thumbId(b.bookId, b.page, b.part)), [b.id])?.status
  const mark = (s: 'gelukt' | 'tekort') => setProgress(b.bookId, b.page, b.name, status === s ? undefined : s, b.part)
  const openBook = async () => {
    const item = CATALOG.find((c) => 'cat-' + c.code === b.bookId)
    if (item) await addFromCatalog(item)
    go({ name: 'book', id: b.bookId, page: b.page })
  }
  const m3d = MODELS_3D.find((m) => m.id === b.m3d)
  // A model from another box: does ours have the parts? (We know the contents of one box.)
  const home = boxes?.includes(b.box) ? undefined : boxes?.find((c) => c === '12418')
  const short = m3d && home ? partsFor(m3d).filter((x) => x.count > (SET_12418[x.part.id] ?? 0)).map((x) => `${x.count - (SET_12418[x.part.id] ?? 0)}× ${x.part.name}`) : []
  const count = m3d ? partsFor(m3d).reduce((n, x) => n + x.count, 0) : 0
  return (
    <article className="detail">
      <div className="d-pic">
        {b.m3d ? <ModelPicture model={b} className="d-img" /> : <BookPhoto b={b} />}
      </div>
      <div className="d-body">
        <h1>{b.dutch}</h1>
        <p className="d-facts">
          {own ? 'Ontwerp van de Bouwbox' : <>Uit <strong>{boxName(b.code) ?? 'jullie eigen boekje'}</strong>{b.code && ` (${b.code})`}, blz. {b.page}</>}
          {m3d && <> · {count} stukjes · {m3d.steps} stapjes</>}
        </p>
        {b.box && boxName(b.box) && (
          <p className={'d-box' + (boxes?.includes(b.box) ? ' yes' : '')}>
            {boxes?.includes(b.box) ? `✓ Te bouwen met jullie doos ${boxName(b.box)}` : `Je hebt de doos ${boxName(b.box)} (${b.box}) nodig`}
          </p>
        )}
        {own && status !== 'gelukt' && <p className="tip small">Nog niet in het echt gebouwd: de maten zijn nagerekend, maar jullie zijn de eersten. Lukt het? Tik dan onderaan op Gelukt.</p>}
        {short.length > 0 && <p className="tip small">Jullie doos {boxName(home!)} heeft hiervoor te weinig: {short.join(', ')}.</p>}
        <div className="actions">
          {b.m3d
            ? <><a className="btn pri big" href={`#/3d/${b.m3d}`}>▶ Bouwen in 3D</a>{!own && <button className="btn big" onClick={openBook}>In het boekje</button>}</>
            : <button className="btn pri big" onClick={openBook}>▶ Bouwen</button>}
        </div>

        <h2 className="sub">Klaarzetten voor</h2>
        <ForWhom b={b} />

        <h2 className="sub">Leeftijd</h2>
        <div className="stepper">
          <button className="btn sm" onClick={() => setAge(b.id, Math.max(3, age - 1))} disabled={age <= 3} aria-label="Jonger">−</button>
          <strong>vanaf {age} jaar</strong>
          <button className="btn sm" onClick={() => setAge(b.id, Math.min(12, age + 1))} disabled={age >= 12} aria-label="Ouder">+</button>
        </div>
        <p className="mute small">Dit is onze schatting; op de dozen staat meestal 7+. Pas hem aan voor jullie kind.</p>

        <h2 className="sub">Hoe ging het?</h2>
        <div className="actions tight">
          <button className={'btn' + (status === 'gelukt' ? ' on' : '')} aria-pressed={status === 'gelukt'} onClick={() => mark('gelukt')}>⭐ Gelukt</button>
          <button className={'btn' + (status === 'tekort' ? ' on' : '')} aria-pressed={status === 'tekort'} onClick={() => mark('tekort')}>🧩 Stukjes tekort</button>
        </div>

        {m3d && <>
          <h2 className="sub">Dit heb je nodig</h2>
          <Suspense fallback={<p className="mute">Stukjes tekenen…</p>}><PartsNeeded model={m3d} /></Suspense>
        </>}
      </div>
    </article>
  )
}

/** Fetches the booklet if needed, so the photo is there before you start. */
function BookPhoto({ b }: { b: Build }) {
  const [added, setAdded] = useState(false)
  const have = useLiveQuery(() => db.books.get(b.bookId).then((x) => x ?? null), [b.bookId])
  const item = CATALOG.find((c) => 'cat-' + c.code === b.bookId)
  if (have === undefined) return <div className="d-img" />
  if (!have && item && !added) { setAdded(true); addFromCatalog(item) }
  return <PhotoFromBook b={b} />
}
function PhotoFromBook({ b }: { b: Build }) {
  const { doc, phase } = useBookDoc(b.bookId)
  return (
    <>
      <ModelPicture model={b} doc={doc} className="d-img" />
      {phase.kind === 'downloading' && <p className="d-load">Boekje ophalen… {Math.round(phase.progress * 100)}%</p>}
      {phase.kind === 'error' && <p className="d-load">{phase.message}</p>}
    </>
  )
}

function ForWhom({ b }: { b: Build }) {
  const list = useSetting(getKidList)
  const task = { bookId: b.bookId, page: b.page, part: b.part || undefined, endPage: b.endPage, name: b.name }
  const on = list.some((x) => sameModel(x, task))
  const single = (
    <>
      <div className="whom">
        <button className={'who-btn' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggleKidList(task)}>
          <span aria-hidden="true">🧒</span>Mijn kind<i aria-hidden="true">{on ? '✓' : '+'}</i>
        </button>
      </div>
      <p className="mute small">Meer kinderen, of een eigen tablet? <a href="#/instellingen">Voeg ze toe bij Instellingen</a>.</p>
    </>
  )
  // Only load the account code when somebody is logged in here.
  if (!localStorage.getItem('bouwbox.auth')) return single
  return <Suspense fallback={<div className="whom" />}><KidToggles model={{ ...task, bookCode: b.code || undefined }} fallback={single} /></Suspense>
}
