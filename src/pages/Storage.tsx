import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useState } from 'react'
import { askPersistent, db, deleteBook, forgetFile, type Book } from '../lib/db'

// The family part brings the Supabase client: load it only on this page.
const FamilySection = lazy(() => import('./Family').then((m) => ({ default: m.FamilySection })))

const mb = (bytes?: number) => bytes == null ? '–' : `${(bytes / 1024 / 1024).toLocaleString('nl-NL', { maximumFractionDigits: 1 })} MB`

interface Check { installed: boolean; persisted?: boolean; usage?: number; quota?: number; wakeLock: boolean; online: boolean }

async function runCheck(): Promise<Check> {
  const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
  let persisted: boolean | undefined
  let usage: number | undefined
  let quota: number | undefined
  try { persisted = await navigator.storage?.persisted?.() } catch { /* unsupported */ }
  try { const e = await navigator.storage?.estimate?.(); usage = e?.usage; quota = e?.quota } catch { /* unsupported */ }
  return { installed, persisted, usage, quota, wakeLock: 'wakeLock' in navigator, online: navigator.onLine }
}

export function Storage() {
  const books = useLiveQuery(() => db.books.toArray())
  const [check, setCheck] = useState<Check>()
  const [confirm, setConfirm] = useState('')
  const refresh = () => runCheck().then(setCheck)
  useEffect(() => { refresh() }, [books?.length])

  const stored = (books ?? []).filter((b) => b.fileId)
  const total = stored.reduce((s, b) => s + (b.size ?? 0), 0)

  const remove = async (b: Book, all: boolean) => {
    if (confirm !== b.id + all) { setConfirm(b.id + all); return }
    setConfirm('')
    if (all) await deleteBook(b); else await forgetFile(b)
    refresh()
  }

  return (
    <>
      <Suspense fallback={null}><FamilySection /></Suspense>
      <details className="fold">
        <summary>Hoe werkt de kindermodus?</summary>
        <ul>
          <li>Tik bij een model op het dier van je kind om het klaar te zetten. Je kind ziet alleen wat jij klaarzet.</li>
          <li>Terug naar de gewone app: houd het <strong>slotje</strong> 3 tellen vast en maak de rekensom.</li>
          <li>Wil je dat je kind niet uit de app kan? Samsung: <strong>Instellingen → Beveiliging en privacy → Meer beveiligingsinstellingen → Apps vastzetten</strong>. iPad: <strong>Instellingen → Toegankelijkheid → Begeleide toegang</strong>.</li>
          <li>Valt het internet weg, dan bouwt je kind gewoon door. Sterren en seintjes worden later verstuurd.</li>
        </ul>
      </details>
      <details className="fold">
        <summary>Opslag en bewaarde boekjes ({mb(total)})</summary>
      {check && (
        <ul className="checks">
          <Row ok={check.installed} label="Op het beginscherm gezet"
            help={check.installed ? 'De app draait als eigen app.' : 'In Safari: deel-knop → "Zet op beginscherm". Alleen dan bewaart iOS de boekjes voor lange tijd.'} />
          <Row ok={check.persisted} label="Opslag blijvend"
            help={check.persisted ? 'Het apparaat ruimt de boekjes niet zomaar op.' : 'Nog niet gelukt. Een iPhone of iPad doet dit vooral voor apps op het beginscherm.'} />
          <Row ok={check.quota ? check.quota > 500 * 1024 * 1024 : undefined} label="Ruimte"
            help={check.quota ? `${mb(check.usage)} gebruikt van ongeveer ${mb(check.quota)}` : 'Niet te meten op dit apparaat.'} />
          <Row ok={check.wakeLock} label="Scherm blijft aan"
            help={check.wakeLock ? 'Werkt tijdens het lezen.' : 'Kan niet op dit apparaat. Heb je een iPhone of iPad? Werk iOS dan bij naar 18.4 of nieuwer.'} />
          <Row ok={check.online} label="Internet" help={check.online ? 'Online' : 'Offline: bewaarde boekjes werken gewoon.'} />
        </ul>
      )}
      {check && !check.persisted && (
        <button className="btn" onClick={async () => { await askPersistent(); refresh() }}>Vraag om blijvende opslag</button>
      )}

      <h2 className="sub">Bewaarde boekjes</h2>
      {!stored.length && <p className="mute">Nog geen boekjes op dit apparaat.</p>}
      <ul className="rows">
        {stored.map((b) => (
          <li key={b.id}>
            <span className="rname">{b.title}<small>{mb(b.size)}{b.pageCount ? ` · ${b.pageCount} blz.` : ''}</small></span>
            <button className="btn sm" onClick={() => remove(b, false)}>{confirm === b.id + false ? 'Zeker?' : 'PDF wissen'}</button>
            <button className="btn sm danger" onClick={() => remove(b, true)}>{confirm === b.id + true ? 'Zeker?' : 'Weg'}</button>
          </li>
        ))}
      </ul>
      <p className="mute small">"PDF wissen" maakt ruimte vrij; de bladwijzer blijft en het boekje wordt opnieuw opgehaald als je het opent.</p>
      </details>
      <p className="mute small">Versie {__APP_VERSION__}</p>
    </>
  )
}

function Row({ ok, label, help }: { ok?: boolean; label: string; help: string }) {
  return (
    <li>
      <span className={'dot ' + (ok === true ? 'yes' : ok === false ? 'no' : 'unk')} aria-hidden="true">{ok === true ? '✓' : ok === false ? '!' : '?'}</span>
      <span><strong>{label}</strong><small>{help}</small></span>
    </li>
  )
}

