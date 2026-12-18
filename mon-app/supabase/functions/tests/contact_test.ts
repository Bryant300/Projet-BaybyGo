import assert from 'node:assert/strict'
import { createContactHandler } from '../contact/handler.ts'
import { createSendEmailHandler } from '../send-email/handler.ts'

const settings: Record<string, string> = {
  SUPABASE_URL: 'https://local.invalid',
  MAILER_CALLER_TOKEN: 'a'.repeat(64),
  MAILER_MODE: 'production',
  BREVO_API_KEY: 'fake',
  BREVO_SENDER_NAME: 'Test',
  BREVO_SENDER_EMAIL: 'sender@example.org',
  CONTACT_RECIPIENT: 'shop@example.org',
}
const env = (key: string) => settings[key]
const fields = { name: 'Lou', email: 'lou@example.org', subject: 'Retrait', message: 'Bonjour\n<test>' }
const post = (body: unknown) => new Request('https://local.invalid/contact', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

Deno.test('contact transmet au seul destinataire configuré et bloque le doublon', async () => {
  const ids = new Set<string>()
  const sent: string[] = []
  const send = createSendEmailHandler({
    env,
    registry: {
      async reserve(id) {
        if (ids.has(id)) return 'duplicate'
        ids.add(id)
        return 'reserved'
      },
      async record() { return true },
    },
    fetcher: async (_, init) => {
      sent.push(String(init?.body))
      return Response.json({ messageId: 'mock' }, { status: 201 })
    },
  })
  const contact = createContactHandler(env, (url, init) => send(new Request(url, init)))
  const result = await contact(post(fields))
  assert.equal(result.status, 202)
  assert.deepEqual(await result.json(), { ok: true })
  assert.equal((await contact(post(fields))).status, 409)
  assert.equal(sent.length, 1)
  const payload = JSON.parse(sent[0])
  assert.deepEqual(payload.messageVersions, [{ to: [{ email: settings.CONTACT_RECIPIENT }] }])
  assert.match(payload.htmlContent, /Bonjour<br>&lt;test&gt;/)
  assert.ok(payload.textContent.includes(fields.email))
})

Deno.test('contact refuse les données invalides avant tout appel', async () => {
  let calls = 0
  const contact = createContactHandler(env, async () => { calls++; return new Response() })
  for (const changes of [{ recipient: 'other@example.org' }, { email: 'x' }, { message: ' ' },
    { message: 'x'.repeat(1001) }, { subject: 'a\nb' }]) {
    assert.equal((await contact(post({ ...fields, ...changes }))).status, 400)
  }
  assert.equal((await contact(post({ message: 'x'.repeat(9000) }))).status, 413)
  assert.equal(calls, 0)
})

Deno.test('contact ne confirme jamais un refus ou une configuration absente', async () => {
  const missing = createContactHandler(() => undefined)
  assert.equal((await missing(post(fields))).status, 503)
  for (const status of [202, 429, 500]) {
    const contact = createContactHandler(env, async () => Response.json({ ok: false }, { status }))
    assert.equal((await contact(post(fields))).status, status === 429 ? 429 : 502)
  }
})
