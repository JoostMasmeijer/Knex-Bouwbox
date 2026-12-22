import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useMemo } from 'react'
import { ModelPicture } from '../components/ModelThumb'
import { BUILDS, buildFor, buildsFromBooks, inBoxes, searchBuilds, THEMES, type Build, type Theme } from '../data/builds'
import { toDutch } from '../data/names-nl'
import { db, thumbId, type Progress } from '../lib/db'
import { href, useKept } from '../lib/route'
import { getBusy, getAgeFilter, getAges, getBoxes, getKidList, setAgeFilter, startKid, useSetting } from '../lib/settings'
import { boxName } from './BuildPage'

// The start screen: search for what you want to make, not for a booklet.

const KidsRow = lazy(() => import('./Family').then((m) => ({ default: m.KidsRow })))
const STEP = 24

export function Home() {
  const books = useLiveQuery(() => db.books.toArray())
  const progress = useLiveQuery(() => db.progress.toArray())
  const boxes = useSetting(getBoxes)
  const age = useSetting(getAgeFilter)
  const ages = useSetting(getAges)
  const [q, setQ] = useKept('q', '')
  const [theme, setTheme] = useKept<Theme | ''>('theme', '')
  const [everything, setEverything] = useKept('everything', false)
  const [harder, setHarder] = useKept('harder', false)
  const [limit, setLimit] = useKept('limit', STEP)

  const all = useMemo(() => [...BUILDS, ...buildsFromBooks(books ?? [])], [books])
  if (!books || !progress) return null

  const status = new Map(progress.map((p) => [p.id, p.status]))
  const ageOf = (b: Build) => ages[b.id] ?? b.age
  const found = searchBuilds(all, q).filter((b) => !theme || b.theme === theme)
  const fits = (b: Build) => !age || harder || ageOf(b) <= age
  const easyFirst = (l: Build[]) => (q ? l : [...l].sort((a, b) => ageOf(a) - ageOf(b)))
  const mine = (b: Build) => inBoxes(b, boxes) || !b.bookId.startsWith('cat-') && b.code !== 'bouwbox'
  const own = easyFirst(found.filter(mine))
  const rest = easyFirst(found.filter((b) => !mine(b)))
  const ownFit = own.filter(fits), restFit = rest.filter(fits)
  const hidden = own.length + rest.length - ownFit.length - restFit.length
  const showRest = !boxes?.length || everything || !!q || !ownFit.length

  const card = (b: Build) => <Card key={b.id} b={b} age={ageOf(b)} status={status.get(thumbId(b.bookId, b.page, b.part))} mine={mine(b)} />
  return (
    <>
      <ForKids />
      <Busy all={all} />
      <h1 className="ask">Wat gaan we maken?</h1>
      <input className="search" type="search" placeholder="Dino, vliegtuig, boot…" aria-label="Zoek wat je wilt maken"
        value={q} onChange={(e) => { setQ(e.target.value); setLimit(STEP) }} enterKeyHint="search" />
      <section className="pick" aria-label="Kiezen">
        <div className="pick-box" role="group" aria-label="Welke modellen">
          {boxes?.length
            ? <button aria-pressed={!everything} onClick={() => setEverything(false)}><span className="tick" aria-hidden="true">✓</span>Met onze {boxes.length > 1 ? 'dozen' : 'doos'}</button>
            : <a href="#/dozen">Welke doos hebben jullie?</a>}
          <button aria-pressed={everything || !boxes?.length} onClick={() => setEverything(true)}>Alle modellen</button>
        </div>
        <div className="pick-age" role="group" aria-labelledby="leeftijd">
          <p id="leeftijd">Hoe oud is je kind?</p>
          {!!age && <button className="pick-all" onClick={() => setAgeFilter(0)}>Alle leeftijden</button>}
          <div className="ages">
            {[4, 5, 6, 7, 8, 9].map((n) => (
              <button key={n} aria-pressed={age === n} aria-label={`${n} jaar${n === 9 ? ' of ouder' : ''}`} onClick={() => { setAgeFilter(age === n ? 0 : n); setHarder(false) }}>{n}{n === 9 && '+'}</button>
            ))}
          </div>
        </div>
      </section>
      <div className="themes" role="group" aria-label="Soort">
        {THEMES.map((t) => (
          <button key={t.id} className="theme" aria-pressed={theme === t.id} onClick={() => setTheme(theme === t.id ? '' : t.id)}>
            <span aria-hidden="true">{t.emoji}</span>{t.label}
          </button>
        ))}
      </div>

      {!!boxes?.length && (
        <h2 className="section">Kan met jullie {boxes.length > 1 ? 'dozen' : 'doos'} <small>{boxes.map((c) => boxName(c) ?? c).join(', ')} · <a href="#/dozen">wijzigen</a></small></h2>
      )}
      {ownFit.length > 0 && <div className="cards">{ownFit.map(card)}</div>}
      {!!boxes?.length && !ownFit.length && <p className="mute">Niets gevonden bij jullie eigen doos.</p>}

      {showRest ? restFit.length > 0 && (
        <>
          {!!boxes?.length && <h2 className="section">Uit andere dozen <small>hier heb je andere stukjes voor nodig</small></h2>}
          <div className="cards">{restFit.slice(0, limit).map(card)}</div>
          {restFit.length > limit && <button className="btn big wide" onClick={() => setLimit(limit + 48)}>Nog {restFit.length - limit} laten zien</button>}
        </>
      ) : restFit.length > 0 && (
        <button className="btn big wide more" onClick={() => setEverything(true)}>Ook {restFit.length} modellen uit andere dozen</button>
      )}
      {!found.length && <p className="tip">Niets gevonden voor “{q}”. Probeer een ander woord, of zet jullie eigen boekje erbij via <a href="#/dozen">Dozen</a>.</p>}
      {hidden > 0 && <button className="btn wide more" onClick={() => setHarder(true)}>Nog {hidden} moeilijkere, om samen te bouwen</button>}

      <Built list={progress} />
    </>
  )
}

function Card({ b, age, status, mine }: { b: Build; age: number; status?: string; mine: boolean }) {
  return (
    <a className={mine ? 'mcard mine' : 'mcard'} href={href({ name: 'build', id: b.id })}>
      <ModelPicture model={b} className="mc-pic" />
      {mine && <span className="mc-mine"><span aria-hidden="true">✓</span> Onze doos</span>}
      {status === 'gelukt' && <span className="mc-star" role="img" aria-label="Gebouwd">⭐</span>}
      <h3>{b.dutch}</h3>
      <p><span className="age">{age}+</span>{b.m3d && <span className="tag3d">3D</span>}{status === 'tekort' && <span>🧩 tekort</span>}{!mine && <small>{boxName(b.box) ?? 'eigen boekje'}</small>}</p>
    </a>
  )
}

/** The last model you were building: go on where you stopped. */
function Busy({ all }: { all: Build[] }) {
  const last = useSetting(getBusy)[0]
  const b = last && all.find((x) => x.id === last.id)
  if (!last || !b || (!last.book && !b.m3d)) return null
  return (
    <a className="fk busy" href={href(last.book ? { name: 'book', id: b.bookId, page: last.step, part: b.part } : { name: 'model3d', id: b.m3d! })}>
      <ModelPicture model={b} className="fk-pic" />
      <span className="fk-text"><strong>Verder met {b.dutch}</strong><small>Je was {last.book ? 'op blz.' : 'bij stap'} {last.step}</small></span>
      <span className="fk-go" aria-hidden="true">▶</span>
    </a>
  )
}

/** One row per child: what is ready, and go. */
function ForKids() {
  const list = useSetting(getKidList)
  const local = list.length > 0 && (
    <section className="forkids" aria-label="Voor de kinderen">
      <button className="fk" onClick={() => startKid(list)}>
        <span className="fk-animal" aria-hidden="true">🧒</span>
        <span className="fk-text"><strong>Mijn kind</strong><small>{list.map((m) => buildFor(m)?.dutch ?? toDutch(m.name)).join(', ')}</small></span>
        <span className="fk-go" aria-hidden="true">▶</span>
      </button>
    </section>
  )
  if (localStorage.getItem('bouwbox.auth')) return <Suspense fallback={null}><KidsRow fallback={local} /></Suspense>
  return local
}

function Built({ list }: { list: Progress[] }) {
  const done = list.filter((p) => p.status === 'gelukt').sort((a, b) => b.at - a.at)
  if (!done.length) return null
  return (
    <>
      <h2 className="section">Gebouwd <small>⭐ {done.length}</small></h2>
      <ul className="shelf">
        {done.map((p) => {
          const b = buildFor(p)
          return (
            <li key={p.id}>
              <a href={b ? href({ name: 'build', id: b.id }) : href({ name: 'book', id: p.bookId, page: p.page })}>
                <ModelPicture model={p} className="shelf-thumb" />
                <span>{b?.dutch ?? toDutch(p.name)}</span>
                <small>{new Date(p.at).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}</small>
              </a>
            </li>
          )
        })}
      </ul>
    </>
  )
}
