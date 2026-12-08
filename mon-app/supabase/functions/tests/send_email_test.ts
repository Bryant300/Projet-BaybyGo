import assert from 'node:assert/strict'
import { type Fetcher } from '../_shared/mailer.ts'
import { createMailRegistry, type MailOutcome, type MailRegistry } from '../_shared/mailRegistry.ts'
import { deriveMailEventId } from '../_shared/mailEventId.ts'
import { createSendEmailHandler } from '../send-email/handler.ts'
import { eventId, now, recipient, token, values } from './fixtures.ts'

const body = { template: 'test', params: {}, recipient, eventId }
const url = 'http://localhost/send-email'

function request(payload: unknown = body, callerToken = token) {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-mailer-token': callerToken },
    body: JSON.stringify(payload),
  })
}

function handler(overrides: Record<string, string | undefined> = {}, fetcher: Fetcher = () => {
  assert.fail('Brevo ne devrait pas être appelé')
}) {
  return createSendEmailHandler({ env: (name) => ({ ...values, ...overrides })[name], now: () => now, fetcher })
}

Deno.test('rejette une méthode non autorisée, une requête anonyme et un JWT utilisateur', async () => {
  const send = handler()
  const invalidMethod = await send(new Request(url, { method: 'OPTIONS' }))
  assert.equal(invalidMethod.status, 405)
  assert.equal(invalidMethod.headers.get('allow'), 'POST')
  assert.equal((await send(request(body, ''))).status, 401)
  assert.equal((await send(request(body, 'b'.repeat(64)))).status, 401)
  assert.equal(
    (await send(
      new Request(url, {
        method: 'POST',
        headers: { authorization: 'Bearer jwt-utilisateur', apikey: 'clé-publique' },
      }),
    )).status,
    401,
  )
})

Deno.test('refuse les champs libres, les modèles inconnus, les identifiants invalides et le JSON incorrect', async () => {
  const send = handler()
  for (
    const input of [
      { ...body, subject: 'Libre' },
      { ...body, html: '<b>Libre</b>' },
      { ...body, template: 'newsletter' },
      { ...body, recipient: 'invalide' },
      { ...body, eventId: 'invalide' },
      { ...body, params: null },
      [body],
    ]
  ) assert.equal((await send(request(input))).status, 400)
  assert.equal(
    (await send(
      new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-mailer-token': token },
        body: '{"recipient":',
      }),
    )).status,
    400,
  )
})

Deno.test('contrôle le type MIME et le plafond du corps même sans Content-Length', async () => {
  const send = handler()
  assert.equal(
    (await send(
      new Request(url, {
        method: 'POST',
        headers: { 'x-mailer-token': token },
        body: '{}',
      }),
    )).status,
    415,
  )
  const bytes = new TextEncoder().encode('é'.repeat(2_049))
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 2_000))
      controller.enqueue(bytes.subarray(2_000))
      controller.close()
    },
  })
  const oversized = new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-mailer-token': token },
    body: stream,
  })
  assert.equal((await send(oversized)).status, 413)
})

Deno.test('le mode test exige la liste autorisée, le modèle test, le même événement et une fenêtre active', async () => {
  const send = handler()
  assert.equal((await send(request({ ...body, recipient: 'other@example.invalid' }))).status, 403)
  assert.equal((await send(request({ ...body, eventId: 'c3d4e5f6-a7b8-4c3d-8e4f-5a6b7c8d9e10' }))).status, 403)
  assert.equal(
    (await send(
      request({
        recipient,
        eventKey: 'reservation:123',
        template: 'reservation-cancelled',
        params: { reference: 'BG-1' },
      }),
    )).status,
    403,
  )
  assert.equal((await handler({ MAILER_TEST_RECIPIENTS: '' })(request())).status, 503)
  assert.equal((await handler({ MAILER_TEST_EXPIRES_AT: '2030-01-02T09:59:00Z' })(request())).status, 503)
  assert.equal((await handler({ MAILER_TEST_EXPIRES_AT: '2030-01-02T10:11:00Z' })(request())).status, 503)
})

Deno.test('la fonction échoue à la fermeture avec une configuration manquante ou un mode inconnu', async () => {
  assert.equal((await handler({ MAILER_CALLER_TOKEN: '' })(request())).status, 503)
  assert.equal((await handler({ BREVO_API_KEY: undefined })(request())).status, 503)
  assert.equal((await handler({ MAILER_MODE: 'invalid' })(request())).status, 503)
})

Deno.test('le mode test conserve son UUID et bloque un rejeu concurrent avant Brevo', async () => {
  const keys = new Set<string>()
  const registry: MailRegistry = {
    reserve: (id) => {
      if (keys.has(id)) return Promise.resolve('duplicate')
      keys.add(id)
      return Promise.resolve('reserved')
    },
    record: () => Promise.resolve(true),
  }
  let calls = 0
  const mock: Fetcher = (_url, init) => {
    calls++
    const id = JSON.parse(String(init?.body)).headers.idempotencyKey
    assert.equal(id, eventId)
    return Promise.resolve(Response.json({ messageIds: ['message-test'] }, { status: 201 }))
  }

  const send = () =>
    createSendEmailHandler({
      env: (name) => name === 'MAILER_MODE' ? undefined : values[name],
      now: () => now,
      fetcher: mock,
      registry,
    })
  const [first, second] = await Promise.all([send()(request()), send()(request())])
  assert.equal(first.status, 202)
  assert.deepEqual(await first.json(), { ok: true, messageId: 'message-test' })
  assert.equal(second.status, 409)
  assert.deepEqual(await second.json(), { ok: false, code: 'duplicate' })
  assert.equal(calls, 1)
})

const production = {
  recipient,
  eventKey: 'reservation:123',
  template: 'reservation-cancelled',
  params: { reference: 'BG-123' },
}
const productionEnv = (name: string) => name === 'MAILER_MODE' ? 'production' : values[name]

Deno.test('la clé métier dérive un UUID v5 stable par modèle', async () => {
  const id = await deriveMailEventId('reservation-cancelled', 'reservation:123')
  assert.match(id, /^[a-f0-9-]{14}5[a-f0-9-]{21}$/)
  assert.equal(id, await deriveMailEventId('reservation-cancelled', 'reservation:123'))
  assert.notEqual(id, await deriveMailEventId('reservation-confirmed', 'reservation:123'))
  assert.notEqual(id, await deriveMailEventId('reservation-cancelled', 'reservation:124'))
})

Deno.test('la production réserve puis envoie avec le même UUID et enregistre le résultat', async () => {
  const calls: string[] = []
  let reserved: string | undefined
  const options = {
    env: (name: string) =>
      ({
        SUPABASE_URL: 'https://database.example.invalid',
        SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_mock' }),
      })[name] ?? productionEnv(name),
    fetcher: ((url, init) => {
      const path = new URL(String(url)).pathname
      calls.push(path)
      const data = JSON.parse(String(init?.body))
      if (path === '/v3/smtp/email') {
        assert.equal(data.headers.idempotencyKey, reserved)
        return Promise.resolve(Response.json({ messageIds: ['message-test'] }, { status: 201 }))
      }
      assert.equal(new Headers(init?.headers).get('apikey'), 'sb_secret_mock')
      assert.equal(new Headers(init?.headers).get('authorization'), null)
      if (path.endsWith('com06_reserve_mail_send')) {
        if (reserved) {
          assert.equal(data.p_event_id, reserved)
          return Promise.resolve(Response.json('duplicate'))
        }
        reserved = data.p_event_id
        return Promise.resolve(Response.json('reserved'))
      }
      assert.deepEqual(data, { p_event_id: reserved, p_status: 'accepted', p_provider_message_id: 'message-test' })
      return Promise.resolve(Response.json(true))
    }) as Fetcher,
  }
  const send = createSendEmailHandler(options)
  assert.equal((await send(request(production, ''))).status, 401)
  assert.equal((await send(request())).status, 403)
  assert.equal((await send(request({ ...production, eventKey: 'adresse@example.invalid' }))).status, 400)
  assert.deepEqual(calls, [])
  assert.equal((await send(request(production))).status, 202)
  assert.equal((await send(request(production))).status, 409)
  assert.deepEqual(calls, [
    '/rest/v1/rpc/com06_reserve_mail_send',
    '/v3/smtp/email',
    '/rest/v1/rpc/com06_record_mail_outcome',
    '/rest/v1/rpc/com06_reserve_mail_send',
  ])
})

Deno.test('quota dépassé et registre indisponible bloquent le transport', async () => {
  let calls = 0
  for (const [claim, expected] of [['rate_limited', 429], ['disabled', 503], ['unavailable', 503]] as const) {
    const send = createSendEmailHandler({
      env: productionEnv,
      registry: { reserve: () => Promise.resolve(claim), record: () => Promise.resolve(false) },
      fetcher: () => {
        calls++
        throw new Error('appel inattendu')
      },
    })
    assert.equal((await send(request(production))).status, expected)
  }
  assert.equal(calls, 0)
})

Deno.test('une clé publique ne donne aucun droit et une erreur RPC est masquée', async () => {
  let calls = 0
  const jwt = (role: string) => 'a.' + btoa(JSON.stringify({ role })).replace(/=+$/, '') + '.z'
  const mock: Fetcher = (_url, init) => {
    calls++
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + jwt('service_role'))
    return Promise.resolve(Response.json({ message: 'détail confidentiel' }, { status: 403 }))
  }
  const env = (role: string) => (name: string) =>
    ({
      SUPABASE_URL: 'https://database.example.invalid',
      SUPABASE_SERVICE_ROLE_KEY: jwt(role),
    })[name]
  assert.equal(await createMailRegistry(env('anon'), mock).reserve(eventId), 'unavailable')
  assert.equal(calls, 0)
  assert.equal(await createMailRegistry(env('service_role'), mock).reserve(eventId), 'unavailable')
  assert.equal(calls, 1)
})

Deno.test('le rejet et le délai dépassé Brevo conservent la réservation', async () => {
  const outcomes: MailOutcome[] = []
  const registry: MailRegistry = {
    reserve: () => Promise.resolve('reserved'),
    record: (_id, outcome) => {
      outcomes.push(outcome)
      return Promise.resolve(true)
    },
  }
  const reject = createSendEmailHandler({
    env: productionEnv,
    registry,
    fetcher: () => Promise.resolve(Response.json({}, { status: 400 })),
  })
  assert.equal((await reject(request(production))).status, 502)
  const timeout = createSendEmailHandler({
    env: productionEnv,
    registry,
    fetcher: (_url, options) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(new DOMException('timeout', 'AbortError')), {
          once: true,
        })
      }),
  })
  assert.equal((await timeout(request(production))).status, 504)
  assert.deepEqual(outcomes, [{ status: 'rejected' }, { status: 'unknown' }])
})

Deno.test('l’acceptation Brevo reste visible si l’écriture du résultat échoue', async () => {
  const send = createSendEmailHandler({
    env: productionEnv,
    registry: { reserve: () => Promise.resolve('reserved'), record: () => Promise.resolve(false) },
    fetcher: () => Promise.resolve(Response.json({ messageId: 'message-test' }, { status: 201 })),
  })
  const result = await send(request(production))
  assert.equal(result.status, 202)
  assert.deepEqual(await result.json(), { ok: true, messageId: 'message-test', outcomeRecorded: false })
})
