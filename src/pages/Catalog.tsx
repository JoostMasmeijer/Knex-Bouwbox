import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { CATALOG, CATEGORIES, searchCatalog, type Category, type CatalogItem } from '../data/catalog'
import { addFromCatalog, addFromFile, addFromLink, catalogBookId } from '../lib/books'
import { db } from '../lib/db'
import { go, href } from '../lib/route'
import { getBoxes, setBoxes, useSetting } from '../lib/settings'

export function Catalog() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Category | 'all'>('all')
  const [link, setLink] = useState('')
  const [msg, setMsg] = useState('')
  const mine = useLiveQuery(() => db.books.toArray(), [])
  const have = new Set((mine ?? []).map((b) => b.id))
  const boxes = useSetting(getBoxes) ?? []
  const fileRef = useRef<HTMLInputElement>(null)
  const toggle = (code: string) => setBoxes(boxes.includes(code) ? boxes.filter((c) => c !== code) : [...boxes, code])
  const own = (mine ?? []).filter((b) => !b.id.startsWith('cat-'))
  const list = searchCatalog(CATALOG, q, cat)

  const open = async (item: CatalogItem) => go({ name: 'book', id: await addFromCatalog(item) })

  const addLink = async (e: React.FormEvent) => {
    e.preventDefault()
    const u = link.trim()
    if (!/^https:\/\/\S+$/i.test(u)) { setMsg('Een link begint met https://'); return }
    go({ name: 'book', id: await addFromLink(u) })
  }

  return (
    <>
      <h1 className="ask">Welke dozen hebben jullie?</h1>
      <p className="mute">Zet een vinkje bij jullie dozen. Het beginscherm toont dan eerst wat je daarmee kunt bouwen.</p>
      <input className="search" type="search" placeholder="Naam of nummer op de doos" aria-label="Zoek een doos"
        value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" />
      <div className="chips">
        {CATEGORIES.map((c) => (
          <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
      </div>
      <ul className="rows">
        {list.map((it) => {
          const owned = have.has(catalogBookId(it.code))
          return (
            <li key={it.code}>
              <button className={'have' + (boxes.includes(it.code) ? ' on' : '')} role="checkbox" aria-checked={boxes.includes(it.code)}
                aria-label={`${it.name} hebben wij`} onClick={() => toggle(it.code)}>{boxes.includes(it.code) ? '✓' : ''}</button>
              <span className="rname">{it.name}<small>{it.code}{it.mb && !owned ? ` · ${it.mb.toLocaleString('nl-NL')} MB` : ''}</small></span>
              {it.broken ? (
                <a className="btn sm" href="https://knex.parts/knex-instructions/" target="_blank" rel="noreferrer">Link werkt niet ↗</a>
              ) : (
                <button className="btn sm" onClick={() => open(it)}>Boekje</button>
              )}
            </li>
          )
        })}
        {!list.length && <li className="mute">Niets gevonden. Kijk bij de sites hieronder.</li>}
      </ul>

      {own.length > 0 && <>
        <h2 className="section">Eigen boekjes</h2>
        <ul className="rows">{own.map((b) => <li key={b.id}><span className="rname">{b.title}</span><a className="btn sm" href={href({ name: 'book', id: b.id })}>Boekje</a></li>)}</ul>
      </>}

      <section className="box">
        <h2>Staat jullie boekje er niet bij?</h2>
        <p>Zoek de vijfcijferige code op de doos of het boekje, en zoek op een van deze sites:</p>
        <ul>
          <li><a href="https://www.basicfun.com/knex-instructions/" target="_blank" rel="noreferrer">Basic Fun (officieel)</a></li>
          <li><a href="https://shop.knexusergroup.org.uk/pages/instruction-books-for-knex-sets" target="_blank" rel="noreferrer">K'NEX User Group</a>: ook oude sets</li>
          <li><a href="https://knex.parts/knex-instructions/" target="_blank" rel="noreferrer">knex.parts</a></li>
          <li><a href="https://www.manualslib.com/brand/k-nex/toy.html" target="_blank" rel="noreferrer">ManualsLib</a></li>
        </ul>
        <form className="row2" onSubmit={addLink}>
          <input className="f" type="url" placeholder="Plak hier de link naar de PDF" value={link} onChange={(e) => setLink(e.target.value)} />
          <button className="btn">Toevoegen</button>
        </form>
        {msg && <p className="msg">{msg}</p>}
        <button className="btn" onClick={() => fileRef.current?.click()}>PDF van dit apparaat kiezen</button>
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { setMsg('Kies een PDF-bestand.'); return }
          go({ name: 'book', id: await addFromFile(f) })
        }} />
      </section>
    </>
  )
}
