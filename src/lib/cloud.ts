import { createClient, type Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import type { BuildReport, Save } from './familyCache'

// The family part: parent login, children's profiles and lists, finished builds
// and a "seintje" to the parent's phone. Only which models and progress go to
// Supabase; booklets (PDFs) stay on the device. Everything is protected by
// Row Level Security: a family only sees its own rows.

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const cloudConfigured = Boolean(url && key)

export const supabase = createClient(url ?? 'http://invalid.local', key ?? 'missing', {
  // implicit: the confirmation link also works when opened in another browser.
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'bouwbox.auth' },
})

export interface Kid { id: string; name: string; animal: string; position: number }
export interface KidModelRow {
  id: string; kid_id: string; book_id: string; book_code: string | null
  page: number; end_page: number; part?: number; name: string; position: number; done: boolean
  state: { pos?: { page: number; frame: number }; stap3d?: number }
}

export const ANIMALS = ['🦊', '🐻', '🐼', '🐸', '🦁', '🐰', '🐶', '🐱', '🦄', '🐧', '🐯', '🐵']

// ---- session ----
let current: Session | null = null
/** Arrived through a "forgot password" link: ask for a new password. */
export let recovering = /type=recovery/.test(location.hash)
const listeners = new Set<() => void>()
supabase.auth.getSession().then(({ data }) => { current = data.session; listeners.forEach((l) => l()) })
supabase.auth.onAuthStateChange((e, s) => {
  current = s
  if (e === 'PASSWORD_RECOVERY') recovering = true
  listeners.forEach((l) => l())
})
export const doneRecovering = () => { recovering = false; listeners.forEach((l) => l()) }

/** The parent's login (undefined while it is being read). */
export function useSession(): Session | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(() => current ?? undefined)
  useEffect(() => {
    const on = () => setS(current)
    listeners.add(on)
    supabase.auth.getSession().then(({ data }) => setS(data.session))
    return () => { listeners.delete(on) }
  }, [])
  return s
}

const nl = (msg: string) => {
  if (/invalid login/i.test(msg)) return 'E-mailadres of wachtwoord klopt niet.'
  if (/not confirmed/i.test(msg)) return 'Je e-mailadres is nog niet bevestigd. Tik eerst op de link in de mail.'
  if (/already registered/i.test(msg)) return 'Dit e-mailadres heeft al een account. Log in.'
  if (/password should be|at least/i.test(msg)) return 'Kies een wachtwoord van minstens 8 tekens.'
  if (/rate limit|too many/i.test(msg)) return 'Even te vaak geprobeerd. Wacht een uur en probeer het dan opnieuw.'
  if (/fetch|network/i.test(msg)) return 'Geen verbinding. Probeer het zo nog eens.'
  return 'Dat lukte niet: ' + msg
}
// Supabase results are unions ({data, error: null} | {data: null, error}).
const check = <R extends { error: { message: string } | null }>(r: R): R extends { error: null; data: infer D } ? D : never => {
  if (r.error) throw new Error(nl(r.error.message))
  return (r as unknown as { data: never }).data
}

export const signIn = async (email: string, password: string) => { check(await supabase.auth.signInWithPassword({ email, password })) }
export const signUp = async (email: string, password: string) => {
  const r = check(await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }))
  // Supabase answers "ok" without a user identity when the address already exists.
  if (r.user && !r.user.identities?.length) throw new Error(nl('already registered'))
}
export const resetPassword = async (email: string) => {
  check(await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }))
}
export const setPassword = async (password: string) => { check(await supabase.auth.updateUser({ password })); doneRecovering() }
export const signOut = async () => { check({ data: null, ...(await supabase.auth.signOut({ scope: 'local' })) }) }

// ---- children ----
export async function listKids(): Promise<Kid[]> {
  return check(await supabase.from('kids').select('id, name, animal, position').order('position').order('created_at')) as Kid[]
}
export async function addKid(name: string, animal: string, position: number) {
  check(await supabase.from('kids').insert({ name: name.trim().slice(0, 40), animal, position }))
}
export async function removeKid(id: string) { check(await supabase.from('kids').delete().eq('id', id)) }

export async function listKidModels(kidId?: string): Promise<KidModelRow[]> {
  let q = supabase.from('kid_models').select('*').order('position').order('updated_at')
  if (kidId) q = q.eq('kid_id', kidId)
  return check(await q) as KidModelRow[]
}

export interface ModelRef { bookId: string; bookCode?: string; page: number; part?: number; endPage: number; name: string }

/** Puts a model on a child's list, or takes it off. */
export async function setOnList(kidId: string, m: ModelRef, on: boolean, position = 0) {
  if (on) {
    check(await supabase.from('kid_models').upsert({
      kid_id: kidId, book_id: m.bookId, book_code: m.bookCode ?? null, page: m.page, part: m.part ?? 0, end_page: m.endPage, name: m.name,
      position, done: false, state: {}, updated_at: new Date().toISOString(),
    }, { onConflict: 'kid_id,book_id,page,part' }))
  } else {
    check(await supabase.from('kid_models').delete().eq('kid_id', kidId).eq('book_id', m.bookId).eq('page', m.page).eq('part', m.part ?? 0))
  }
}

/** Sends a child's place in a model; false = no connection, try later. */
export async function sendSave(x: Save): Promise<boolean> {
  const { error } = await supabase.from('kid_models').update({ done: x.done, state: x.state, updated_at: new Date(x.at).toISOString() })
    .eq('kid_id', x.kidId).eq('book_id', x.bookId).eq('page', x.page).eq('part', x.part)
  if (error) console.warn('save', error.message)
  return !error
}

export async function countBuilds(): Promise<Record<string, number>> {
  const rows = check(await supabase.from('builds').select('kid_id').eq('status', 'gelukt')) as { kid_id: string | null }[]
  const out: Record<string, number> = {}
  for (const r of rows) if (r.kid_id) out[r.kid_id] = (out[r.kid_id] ?? 0) + 1
  return out
}

/** A child finished (or misses parts): store it. False = try later. */
export async function sendBuild(b: BuildReport): Promise<boolean> {
  const { error } = await supabase.from('builds').insert({ ...(b.id && { id: b.id }), kid_id: b.kid.id, book_id: b.bookId, page: b.page, part: b.part, name: b.name, status: b.status, at: new Date(b.at).toISOString() })
  // 23505: it did arrive last time. 23503: the child was removed in the meantime; nothing to store any more.
  if (error?.code === '23505') return true
  if (error) { console.warn('build', error.message); return ['23503', '42501'].includes(error.code) && !!current }
  return true
}

/** A message on the parent's phones. */
export async function notifyBuild(b: BuildReport) {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  const own = await reg?.pushManager?.getSubscription().catch(() => null)
  await supabase.functions.invoke('notify', { body: { kid: b.kid.name, model: b.dutch, status: b.status, exclude: own?.endpoint } })
}

// ---- seintjes (Web Push) ----
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const keyBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0))

export type PushState = 'unsupported' | 'needs-homescreen' | 'denied' | 'off' | 'on'

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

export async function pushState(): Promise<PushState> {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !isStandalone()) return 'needs-homescreen'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !VAPID) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

export async function enablePush() {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Meldingen zijn niet toegestaan. Zet ze aan bij Instellingen → Meldingen → Bouwbox.')
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('./sw.js'))
  await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID!) as unknown as BufferSource }))
  const j = sub.toJSON()
  check(await supabase.from('push_subscriptions').upsert(
    { endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth, label: navigator.userAgent.slice(0, 200) },
    { onConflict: 'endpoint' },
  ))
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe()
  }
}

export async function testPush(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('notify', { body: { test: true } })
  if (error) throw new Error('Testseintje versturen lukte niet.')
  return (data as { sent: number }).sent
}
