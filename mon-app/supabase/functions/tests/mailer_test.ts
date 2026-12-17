import assert from 'node:assert/strict'
import { type MailTemplate, parseTemplate, renderEmail } from '../_shared/emailTemplates.ts'
import { type MailRequest, readBrevoConfig, sendBrevoEmail } from '../_shared/mailer.ts'
import { eventId, recipient, values } from './fixtures.ts'

const config = readBrevoConfig((name) => values[name])!
const request: MailRequest = { eventId, recipient, template: 'test', params: {} }

Deno.test('les huit modèles ont un objet, une version HTML et une version texte', () => {
  const examples: MailTemplate[] = [
    { template: 'test', params: {} },
    {
      template: 'reservation-confirmed',
      params: { reference: 'BG-1', pickupLabel: 'Retrait fourni', returnLabel: 'Retour fourni' },
    },
    { template: 'reservation-cancelled', params: { reference: 'BG-1' } },
    { template: 'return-reminder', params: { reference: 'BG-1', returnLabel: 'Retour fourni' } },
    { template: 'pickup-reminder', params: { reference: 'BG-1', pickupLabel: 'Retrait fourni' } },
    { template: 'extension-approved', params: { reference: 'BG-1', returnLabel: 'Retour fourni' } },
    { template: 'extension-rejected', params: { reference: 'BG-1' } },
    { template: 'payment-confirmed', params: { reference: 'P-1', amountLabel: '20,00 €' } },
  ]

  for (const example of examples) {
    const parsed = parseTemplate(example.template, example.params)
    assert.deepEqual(parsed, example)
    const result = renderEmail(example)
    assert.ok(result.subject && result.text.includes(result.subject))
    assert.ok(result.html.includes('lang="fr"') && result.html.includes('#154539'))
  }
})

Deno.test('le HTML échappe les paramètres et le texte reste lisible', () => {
  const reference = `<&"'>`
  const html = renderEmail({ template: 'reservation-cancelled', params: { reference } })
  assert.ok(html.html.includes('&lt;&amp;&quot;&#39;&gt;'))
  assert.ok(!html.html.includes(reference))
  assert.ok(html.text.includes(reference))
})

Deno.test('les paramètres supplémentaires, manquants ou invalides sont refusés', () => {
  assert.equal(parseTemplate('constructor', {}), null)
  assert.equal(parseTemplate('test', { html: '<b>libre</b>' }), null)
  assert.equal(parseTemplate('payment-confirmed', { reference: 'P-1' }), null)
  assert.equal(parseTemplate('reservation-cancelled', { reference: 'a\nb' }), null)
  assert.equal(parseTemplate('reservation-cancelled', { reference: 'a'.repeat(121) }), null)
})

Deno.test('la configuration Brevo est contrôlée avant tout appel', () => {
  for (const key of ['BREVO_API_KEY', 'BREVO_SENDER_EMAIL', 'BREVO_SENDER_NAME']) {
    assert.equal(readBrevoConfig((name) => name === key ? undefined : values[name]), null)
  }
  assert.equal(readBrevoConfig((name) => name === 'BREVO_SENDER_EMAIL' ? 'bad@email..invalid' : values[name]), null)
})

Deno.test('le transport envoie les deux formats et renvoie l’identifiant Brevo', async () => {
  const result = await sendBrevoEmail(config, request, (url, init) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email')
    assert.equal(init?.method, 'POST')
    assert.equal(new Headers(init?.headers).get('api-key'), 'mock')
    assert.equal(init?.redirect, 'error')
    const body = JSON.parse(String(init?.body))
    assert.equal(body.headers.idempotencyKey, eventId)
    assert.deepEqual(body.messageVersions, [{ to: [{ email: recipient }] }])
    assert.match(body.htmlContent, /Baby GO/)
    assert.match(body.textContent, /Baby GO/)
    return Promise.resolve(Response.json({ messageIds: ['message-test'] }, { status: 201 }))
  })

  assert.deepEqual(result, { ok: true, messageId: 'message-test' })
})

Deno.test('le transport accepte un contenu préparé par le code serveur', async () => {
  const result = await sendBrevoEmail(config, {
    recipient,
    eventId,
    subject: 'Objet',
    html: '<p>Bonjour</p>',
    text: 'Bonjour',
  }, (_url, init) => {
    assert.equal(JSON.parse(String(init?.body)).subject, 'Objet')
    return Promise.resolve(Response.json({ messageId: 'known-id' }, { status: 201 }))
  })
  assert.deepEqual(result, { ok: true, messageId: 'known-id' })
})

Deno.test('les réponses Brevo sont catégorisées sans exposer le diagnostic', async () => {
  const cases = [
    [400, { message: 'détail confidentiel' }, 'provider_rejected'],
    [400, { code: 'duplicate_parameter' }, 'duplicate'],
    [429, {}, 'provider_unavailable'],
    [500, {}, 'provider_unavailable'],
    [201, {}, 'unexpected_response'],
  ] as const

  for (const [status, payload, code] of cases) {
    assert.deepEqual(await sendBrevoEmail(config, request, () => Promise.resolve(Response.json(payload, { status }))), {
      ok: false,
      code,
    })
  }
})

Deno.test('le délai d’attente annule le transport sans relance automatique', async () => {
  let calls = 0
  const result = await sendBrevoEmail(config, request, (_url, init) => {
    calls++
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
    })
  }, 5)
  assert.deepEqual(result, { ok: false, code: 'timeout' })
  assert.equal(calls, 1)
})
