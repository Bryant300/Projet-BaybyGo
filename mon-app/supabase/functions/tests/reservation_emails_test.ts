import assert from 'node:assert/strict'
import { type Fetcher } from '../_shared/mailer.ts'
import { createReservationEmailsHandler } from '../reservation-emails/handler.ts'
import { token } from './fixtures.ts'

const base = 'http://127.0.0.1:54321'
const booking = 'aaaaaaaa-0000-4000-8000-000000000001'
const env: Record<string, string> = {
  SUPABASE_URL: base,
  SUPABASE_ANON_KEY: 'public-key',
  SUPABASE_SECRET_KEY: 'sb_secret_fictif',
  MAILER_CALLER_TOKEN: token,
}

type Call = { url: string; init?: RequestInit }

function fake(routes: Record<string, (init?: RequestInit) => Response>) {
  const calls: Call[] = []
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, init })
    const route = Object.keys(routes).find((path) => url.endsWith(path))
    if (!route) return Promise.reject(new Error('Appel inattendu : ' + url))
    return Promise.resolve(routes[route](init))
  }) as Fetcher
  return { fetcher, calls }
}

function familyRequest(body: unknown, authorization = 'Bearer user.jwt.fictif') {
  return new Request('http://localhost/reservation-emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization },
    body: JSON.stringify(body),
  })
}

const reservation = {
  reference: 'BG-FICTIF',
  status: 'confirmed',
  pickup_at: '2030-01-10T09:00:00Z',
  return_at: '2030-01-12T17:00:00Z',
}

Deno.test('répond au pré-vol CORS et refuse les autres méthodes', async () => {
  const handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher: fake({}).fetcher })
  const preflight = await handle(new Request('http://localhost/x', { method: 'OPTIONS' }))
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*')
  assert.equal((await handle(new Request('http://localhost/x', { method: 'GET' }))).status, 405)
})

Deno.test('refuse une requête sans JWT ou mal formée, sans appel réseau', async () => {
  const { fetcher, calls } = fake({})
  const handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher })
  assert.equal((await handle(familyRequest({ reservationId: booking, kind: 'confirmed' }, ''))).status, 401)
  assert.equal((await handle(familyRequest({ reservationId: 'pas-un-uuid', kind: 'confirmed' }))).status, 400)
  assert.equal((await handle(familyRequest({ reservationId: booking, kind: 'autre' }))).status, 400)
  assert.equal(calls.length, 0)
})

Deno.test('confirme une réservation de la famille via le mailer, avec une clé stable', async () => {
  const { fetcher, calls } = fake({
    '/auth/v1/user': () => Response.json({ email: 'famille@example.invalid' }),
    '/rest/v1/rpc/get_my_reservation': () => Response.json(reservation),
    '/functions/v1/send-email': () => Response.json({ ok: true, messageId: 'id' }),
  })
  const handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher })
  const response = await handle(familyRequest({ reservationId: booking, kind: 'confirmed' }))
  assert.equal(response.status, 200)
  const mail = calls.at(-1)!
  assert.equal(new Headers(mail.init?.headers).get('x-mailer-token'), token)
  const sent = JSON.parse(String(mail.init?.body))
  assert.equal(sent.recipient, 'famille@example.invalid')
  assert.equal(sent.template, 'reservation-confirmed')
  assert.equal(sent.eventKey, `reservation-confirmed:${booking}:${Date.parse(reservation.pickup_at) / 1000}`)
  assert.match(sent.params.pickupLabel, /2030/)
  // Le JWT de la famille est transmis à la base, qui contrôle la propriété.
  const rpc = calls.find((call) => call.url.endsWith('get_my_reservation'))!
  assert.equal(new Headers(rpc.init?.headers).get('authorization'), 'Bearer user.jwt.fictif')
})

Deno.test('n’envoie rien pour une réservation étrangère ou au mauvais statut', async () => {
  const foreign = fake({
    '/auth/v1/user': () => Response.json({ email: 'famille@example.invalid' }),
    '/rest/v1/rpc/get_my_reservation': () => Response.json({ message: 'Réservation introuvable' }, { status: 400 }),
  })
  let handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher: foreign.fetcher })
  assert.equal((await handle(familyRequest({ reservationId: booking, kind: 'confirmed' }))).status, 404)

  const active = fake({
    '/auth/v1/user': () => Response.json({ email: 'famille@example.invalid' }),
    '/rest/v1/rpc/get_my_reservation': () => Response.json(reservation),
  })
  handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher: active.fetcher })
  assert.equal((await handle(familyRequest({ reservationId: booking, kind: 'cancelled' }))).status, 409)
  assert.ok(!active.calls.some((call) => call.url.includes('send-email')))
})

Deno.test('le planificateur exige le jeton et envoie les rappels de retrait et de retour', async () => {
  const { fetcher, calls } = fake({
    '/rest/v1/rpc/reservation_reminders_due': () => Response.json([
      { reservation_id: booking, reference: 'BG-1', kind: 'pickup', due_at: '2030-01-10T09:00:00Z', email: 'a@example.invalid' },
      { reservation_id: booking, reference: 'BG-1', kind: 'return', due_at: '2030-01-12T17:00:00Z', email: 'a@example.invalid' },
      { reservation_id: booking, reference: 'BG-1', kind: 'inconnu', due_at: '2030-01-12T17:00:00Z', email: 'a@example.invalid' },
    ]),
    '/functions/v1/send-email': () => Response.json({ ok: false, code: 'duplicate' }, { status: 409 }),
  })
  const handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher })
  const wrong = new Request('http://localhost/x', { method: 'POST', headers: { 'x-mailer-token': 'b'.repeat(64) } })
  assert.equal((await handle(wrong)).status, 401)
  assert.equal(calls.length, 0)

  const response = await handle(new Request('http://localhost/x', { method: 'POST', headers: { 'x-mailer-token': token } }))
  const result = await response.json()
  assert.equal(response.status, 207)
  assert.deepEqual([result.sent, result.failed], [2, 1])
  const templates = calls.filter((call) => call.url.includes('send-email'))
    .map((call) => JSON.parse(String(call.init?.body)).template)
  assert.deepEqual(templates, ['pickup-reminder', 'return-reminder'])
  const due = calls.find((call) => call.url.endsWith('reservation_reminders_due'))!
  assert.equal(new Headers(due.init?.headers).get('apikey'), 'sb_secret_fictif')
})

Deno.test('l’agence prévient la famille de sa décision, avec le JWT admin et une clé par issue', async () => {
  const extension = 'aaaaaaaa-0000-4000-8000-000000000009'
  const { fetcher, calls } = fake({
    '/rest/v1/rpc/extension_decision_mail': () => Response.json({
      reference: 'BG-FICTIF', status: 'approved', new_return_at: '2030-01-15T17:00:00Z', email: 'famille@example.invalid',
    }),
    '/functions/v1/send-email': () => Response.json({ ok: true, messageId: 'id' }),
  })
  const handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher })
  const response = await handle(familyRequest({ kind: 'extension', extensionId: extension }, 'Bearer admin.jwt.fictif'))
  assert.equal(response.status, 200)
  const rpc = calls.find((call) => call.url.endsWith('extension_decision_mail'))!
  assert.equal(new Headers(rpc.init?.headers).get('authorization'), 'Bearer admin.jwt.fictif')
  const sent = JSON.parse(String(calls.at(-1)!.init?.body))
  assert.deepEqual([sent.template, sent.recipient, sent.eventKey],
    ['extension-approved', 'famille@example.invalid', `extension-approved:${extension}`])
  assert.match(sent.params.returnLabel, /2030/)
})

Deno.test('une famille ou une demande non décidée ne déclenche aucun e-mail de décision', async () => {
  const extension = 'aaaaaaaa-0000-4000-8000-000000000009'
  const refused = fake({
    '/rest/v1/rpc/extension_decision_mail': () => Response.json({ code: '42501' }, { status: 403 }),
  })
  let handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher: refused.fetcher })
  assert.equal((await handle(familyRequest({ kind: 'extension', extensionId: extension }))).status, 403)

  const pending = fake({
    '/rest/v1/rpc/extension_decision_mail': () => Response.json({ message: 'aucune ligne' }, { status: 406 }),
  })
  handle = createReservationEmailsHandler({ env: (n) => env[n], fetcher: pending.fetcher })
  assert.equal((await handle(familyRequest({ kind: 'extension', extensionId: extension }))).status, 404)
  assert.equal((await handle(familyRequest({ kind: 'extension', extensionId: 'x' }))).status, 400)
  assert.ok(![...refused.calls, ...pending.calls].some((call) => call.url.includes('send-email')))
})
