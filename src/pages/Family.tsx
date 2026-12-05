import { useCallback, useEffect, useState } from 'react'
import {
  addKid, ANIMALS, cloudConfigured, countBuilds, disablePush, enablePush, listKidModels, listKids, pushState, removeKid,
  recovering, resetPassword, setOnList, setPassword, signIn, signOut, signUp, testPush, useSession, type Kid, type ModelRef, type PushState,
} from '../lib/cloud'
import { setTablet } from '../lib/settings'

// "Gezin": a parent logs in; children get a profile (name + animal) and their
// own list; a phone can get a seintje; a tablet can become the children's tablet.

export function FamilySection() {
  const session = useSession()
  if (!cloudConfigured) return null
  return (
    <section aria-labelledby="gezin">
      <h1 className="section" id="gezin">Gezin</h1>
      {session === undefined ? <p className="mute">Even kijken…</p> : session ? <Family email={session.user.email ?? ''} /> : <Login />}
    </section>
  )
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>()
  const run = (f: () => Promise<void>, ok?: string) => async () => {
    setBusy(true); setMsg(undefined)
    try { await f(); if (ok) setMsg({ text: ok }) } catch (e) { setMsg({ text: (e as Error).message, bad: true }) } finally { setBusy(false) }
  }
  const valid = /\S+@\S+\.\S+/.test(email)
  return (
    <form className="family-login" onSubmit={(e) => { e.preventDefault(); run(() => signIn(email, password))() }}>
      <p className="mute">Log in om je kinderen een eigen lijstje te geven op hun tablet, en een seintje te krijgen als ze klaar zijn met bouwen.</p>
      <label className="field">E-mailadres
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">Wachtwoord
        <input type="password" autoComplete="current-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      <div className="actions">
        <button className="btn pri" disabled={busy || !valid || password.length < 8}>Inloggen</button>
        <button type="button" className="btn" disabled={busy || !valid || password.length < 8}
          onClick={run(() => signUp(email, password), 'Account gemaakt. Kijk in je mail en tik op de link om je e-mailadres te bevestigen. Log daarna hier in.')}>Account maken</button>
        <button type="button" className="btn" disabled={busy || !valid}
          onClick={run(() => resetPassword(email), 'Als dit adres een account heeft, staat er een mail klaar met een link om een nieuw wachtwoord te kiezen.')}>Wachtwoord vergeten</button>
      </div>
      {msg && <p className={msg.bad ? 'msg bad' : 'msg'} role="status">{msg.text}</p>}
    </form>
  )
}

function Family({ email }: { email: string }) {
  const [kids, setKids] = useState<Kid[]>()
  const [counts, setCounts] = useState<Record<string, { list: number; built: number }>>({})
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [animal, setAnimal] = useState(ANIMALS[0])
  const [confirm, setConfirm] = useState('')

  const load = useCallback(async () => {
    try {
      const [k, models, built] = await Promise.all([listKids(), listKidModels(), countBuilds()])
      setKids(k)
      const c: Record<string, { list: number; built: number }> = {}
      for (const x of k) c[x.id] = { list: models.filter((m) => m.kid_id === x.id).length, built: built[x.id] ?? 0 }
      setCounts(c)
      setError('')
    } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { load() }, [load])

  const add = async () => {
    if (!name.trim()) return
    try { await addKid(name, animal, kids?.length ?? 0); setName(''); load() } catch (e) { setError((e as Error).message) }
  }
  const remove = async (k: Kid) => {
    if (confirm !== k.id) { setConfirm(k.id); return }
    setConfirm('')
    try { await removeKid(k.id); load() } catch (e) { setError((e as Error).message) }
  }

  return (
    <>
      <p className="mute">Ingelogd als <strong>{email}</strong> · <button className="linkbtn" onClick={() => signOut()}>Uitloggen</button></p>
      {error && <p className="msg bad">{error}</p>}

      <h2 className="sub">Kinderen</h2>
      {kids && !kids.length && <p className="mute">Nog geen kinderen. Voeg ze hieronder toe; je kiest daarna per kind modellen in een boekje (knop <b>Kind</b> bij Modellen).</p>}
      <ul className="rows kids">
        {kids?.map((k) => (
          <li key={k.id}>
            <span className="kid-animal" aria-hidden="true">{k.animal}</span>
            <span className="rname">{k.name}<small>{counts[k.id]?.list ?? 0} op de lijst · ⭐ {counts[k.id]?.built ?? 0} gebouwd</small></span>
            <button className="btn sm danger" onClick={() => remove(k)}>{confirm === k.id ? 'Zeker?' : 'Weg'}</button>
          </li>
        ))}
      </ul>
      <form className="kid-add" onSubmit={(e) => { e.preventDefault(); add() }}>
        <label className="field">Naam
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Voornaam" autoComplete="off" />
        </label>
        <div className="animals" role="radiogroup" aria-label="Dier">
          {ANIMALS.map((a) => (
            <button type="button" key={a} role="radio" aria-checked={animal === a} className={animal === a ? 'on' : ''} onClick={() => setAnimal(a)}>{a}</button>
          ))}
        </div>
        <button className="btn pri" disabled={!name.trim()}>Kind toevoegen</button>
      </form>

      <h2 className="sub">Seintje op deze telefoon</h2>
      <PushRow />

      <h2 className="sub">Kindertablet</h2>
      <p className="mute">Maak van dit apparaat de tablet van de kinderen. Hij opent dan met <b>Wie gaat er bouwen?</b> en toont alleen hun lijstjes. Eruit: het slotje 3 tellen vasthouden en een rekensom maken.</p>
      <button className="btn" disabled={!kids?.length} onClick={() => setTablet(true)}>Dit is de kindertablet</button>
    </>
  )
}

function PushRow() {
  const [state, setState] = useState<PushState>()
  const [msg, setMsg] = useState('')
  const refresh = () => pushState().then(setState).catch(() => setState('unsupported'))
  useEffect(() => { refresh() }, [])
  const act = (f: () => Promise<unknown>, ok = '') => async () => {
    setMsg('')
    try { const r = await f(); setMsg(typeof r === 'number' ? (r ? 'Verstuurd! Kijk op je scherm.' : 'Geen telefoon gevonden om naar te sturen.') : ok) } catch (e) { setMsg((e as Error).message) }
    refresh()
  }
  if (state === undefined) return null
  if (state === 'needs-homescreen') return <p className="mute">Zet de Bouwbox eerst op je beginscherm (Safari: deel-knop → "Zet op beginscherm") en open hem van daaruit. Alleen dan kan iOS seintjes geven.</p>
  if (state === 'unsupported') return <p className="mute">Deze browser kan geen seintjes ontvangen.</p>
  if (state === 'denied') return <p className="mute">Meldingen staan uit voor de Bouwbox. Zet ze aan bij Instellingen → Meldingen.</p>
  return (
    <>
      <p className="mute">{state === 'on' ? 'Aan: je krijgt een seintje als een kind klaar is, of onderdelen mist.' : 'Krijg een seintje als een kind klaar is met bouwen.'}</p>
      <div className="actions tight">
        {state === 'on'
          ? <><button className="btn" onClick={act(testPush)}>Stuur een test</button><button className="btn" onClick={act(disablePush, 'Seintjes staan uit op deze telefoon.')}>Uitzetten</button></>
          : <button className="btn pri" onClick={act(enablePush, 'Aan! Stuur gerust een test.')}>Seintjes aanzetten</button>}
      </div>
      {msg && <p className="msg" role="status">{msg}</p>}
    </>
  )
}

/** In the reader: put this model on a child's own list (shared with the children's tablet). */
export function KidListToggles({ model, onKids }: { model: ModelRef; onKids?: (n: number) => void }) {
  const session = useSession()
  const [kids, setKids] = useState<Kid[]>()
  const [on, setOn] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  useEffect(() => {
    if (!session) return
    Promise.all([listKids(), listKidModels()]).then(([k, models]) => {
      setKids(k)
      onKids?.(k.length)
      setOn(new Set(models.filter((m) => m.book_id === model.bookId && m.page === model.page).map((m) => m.kid_id)))
    }).catch((e) => setError((e as Error).message))
  }, [session, model.bookId, model.page, onKids])
  if (!session || !kids?.length) return null
  const toggle = async (k: Kid) => {
    const now = !on.has(k.id)
    try {
      await setOnList(k.id, model, now, Date.now() % 1e9)
      const next = new Set(on)
      if (now) next.add(k.id); else next.delete(k.id)
      setOn(next)
    } catch (e) { setError((e as Error).message) }
  }
  return (
    <div className="kidlists">
      <p className="mute small">Op het lijstje van:</p>
      {kids.map((k) => (
        <button key={k.id} className={'btn big' + (on.has(k.id) ? ' on' : '')} aria-pressed={on.has(k.id)} onClick={() => toggle(k)}>
          <span aria-hidden="true">{k.animal}</span> {on.has(k.id) ? `✓ ${k.name}` : `+ ${k.name}`}
        </button>
      ))}
      {error && <p className="msg bad">{error}</p>}
    </div>
  )
}

/** After a "forgot password" link: choose a new password. */
export function SetPassword() {
  const session = useSession()
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  if (!recovering || !session) return null
  return (
    <div className="sheet">
      <form className="panel" role="dialog" aria-modal="true" aria-label="Nieuw wachtwoord" onSubmit={async (e) => {
        e.preventDefault()
        try { await setPassword(pw) } catch (err) { setMsg((err as Error).message) }
      }}>
        <div className="phead"><h2>Nieuw wachtwoord</h2></div>
        <label className="field">Kies een nieuw wachtwoord (minstens 8 tekens)
          <input type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required />
        </label>
        {msg && <p className="msg bad">{msg}</p>}
        <div className="actions"><button className="btn pri" disabled={pw.length < 8}>Opslaan</button></div>
      </form>
    </div>
  )
}
