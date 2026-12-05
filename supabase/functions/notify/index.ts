// A message to the parent's phones when a child finishes a model.
//   GET                                   → { publicKey } (VAPID public key, public by design)
//   POST { kid, model, status, exclude? }  (user JWT) → push to the user's devices, except `exclude`
//   POST { test: true }                    (user JWT) → a test message
import { createClient } from 'npm:@supabase/supabase-js@2'
import { encryptPayload, vapidHeader } from '../_shared/webpush.ts'

const URL_ = Deno.env.get('SUPABASE_URL')!
const SECRET = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const PUBLIC = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim()
let PRIVATE: JsonWebKey | null = null
try { PRIVATE = JSON.parse(Deno.env.get('VAPID_PRIVATE_JWK') ?? 'null') } catch { PRIVATE = null }
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://example.invalid').trim()

const admin = createClient(URL_, SECRET, { auth: { persistSession: false, autoRefreshToken: false } })
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json', ...cors } })
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n)

async function send(userId: string, msg: { title: string; body: string; tag: string; url?: string }, exclude?: string) {
  if (!PUBLIC || !PRIVATE) return 0
  const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  let sent = 0
  for (const s of subs ?? []) {
    if (s.endpoint === exclude) continue
    try {
      const body = await encryptPayload(new TextEncoder().encode(JSON.stringify(msg)), s.p256dh, s.auth)
      const res = await fetch(s.endpoint, {
        method: 'POST',
        headers: {
          Authorization: await vapidHeader(s.endpoint, PUBLIC, PRIVATE, APP_URL),
          'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high',
        },
        body,
      })
      if (res.status === 404 || res.status === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
      else if (res.ok) sent++
      else console.error('push', res.status, (await res.text()).slice(0, 200))
    } catch (e) { console.error('push', e) }
  }
  return sent
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method === 'GET') return json({ publicKey: PUBLIC, configured: Boolean(PUBLIC && PRIVATE) })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return json({ error: 'Niet ingelogd' }, 401)
  const b = await req.json().catch(() => ({}))
  if (b.test) return json({ sent: await send(data.user.id, { title: 'Bouwbox', body: 'Seintjes werken! Je hoort het als je kind klaar is.', tag: 'test' }) })
  const kid = clip(b.kid, 40) || 'Je kind'
  const model = clip(b.model, 120)
  const body = b.status === 'tekort'
    ? `${kid} mist onderdelen voor ${model || 'het model'}.`
    : `${kid} is klaar met ${model || 'bouwen'}! ⭐`
  const sent = await send(data.user.id, { title: b.status === 'tekort' ? 'Hulp nodig 🧩' : 'Klaar met bouwen! 🎉', body, tag: `build-${Date.now()}`, url: './' }, clip(b.exclude, 1000))
  return json({ sent })
})
