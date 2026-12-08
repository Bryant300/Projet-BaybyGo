import { timingSafeEqual } from 'node:crypto'
import { isRecord, parseTemplate } from '../_shared/emailTemplates.ts'
import { deriveMailEventId, isMailEventKey } from '../_shared/mailEventId.ts'
import { createMailRegistry, type MailOutcome, type MailRegistry } from '../_shared/mailRegistry.ts'
import {
  type Fetcher,
  isEmail,
  isEventId,
  type MailRequest,
  readBrevoConfig,
  type ReadEnvironment,
  sendBrevoEmail,
} from '../_shared/mailer.ts'

const maxBodyBytes = 4_096
const testWindowMs = 10 * 60 * 1_000
const utf8 = new TextEncoder()
const tokenFormat = /^[a-f0-9]{64}$/

interface HandlerOptions {
  env: ReadEnvironment
  fetcher?: Fetcher
  registry?: MailRegistry
  now?: () => number
}

function reply(status: number, body: Record<string, unknown>, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers)
  responseHeaders.set('cache-control', 'no-store')
  return Response.json(body, { status, headers: responseHeaders })
}

function failure(status: number, code: string, headers?: HeadersInit) {
  return reply(status, { ok: false, code }, headers)
}

async function readJson(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return { status: 400 } as const

  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBodyBytes) return { status: 413 } as const
      text += decoder.decode(value, { stream: true })
    }

    return { status: 200, value: JSON.parse(text + decoder.decode()) as unknown } as const
  } catch {
    return { status: 400 } as const
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

function parseRequest(input: unknown): MailRequest | null {
  if (
    !isRecord(input) ||
    Object.keys(input).length !== 4 || !isEmail(input.recipient)
  ) return null

  const template = parseTemplate(input.template, input.params)
  if (!template) return null
  if (template.template === 'test') {
    return isEventId(input.eventId)
      ? { recipient: input.recipient, eventId: input.eventId.toLowerCase(), ...template }
      : null
  }
  return isMailEventKey(input.eventKey) ? { recipient: input.recipient, eventKey: input.eventKey, ...template } : null
}

function authorizeTest(message: Extract<MailRequest, { template: 'test' }>, env: ReadEnvironment, now: number) {
  const eventId = env('MAILER_TEST_EVENT_ID')
  const expiresAt = env('MAILER_TEST_EXPIRES_AT') ?? ''
  const expiresIn = Date.parse(expiresAt) - now
  const recipients = (env('MAILER_TEST_RECIPIENTS') ?? '').split(',').map((email) => email.trim()).filter(Boolean)

  if (
    !isEventId(eventId) || !expiresAt.endsWith('Z') || !(expiresIn > 0 && expiresIn <= testWindowMs) ||
    recipients.length === 0 || !recipients.every(isEmail)
  ) return failure(503, 'test_window_unavailable')
  if (
    message.eventId !== eventId.toLowerCase() || !recipients.includes(message.recipient)
  ) return failure(403, 'test_request_forbidden')
  return null
}

export function createSendEmailHandler(
  { env, fetcher = fetch, registry = createMailRegistry(env, fetcher), now = Date.now }: HandlerOptions,
) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return failure(405, 'method_not_allowed', { allow: 'POST' })

    const expectedToken = env('MAILER_CALLER_TOKEN') ?? ''
    const callerToken = request.headers.get('x-mailer-token') ?? ''
    if (!tokenFormat.test(expectedToken)) return failure(503, 'mailer_unavailable')
    if (!tokenFormat.test(callerToken) || !timingSafeEqual(utf8.encode(expectedToken), utf8.encode(callerToken))) {
      return failure(401, 'unauthorized')
    }

    if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return failure(415, 'json_required')
    }
    if (Number(request.headers.get('content-length')) > maxBodyBytes) return failure(413, 'body_too_large')

    const input = await readJson(request)
    if (input.status !== 200) return failure(input.status, input.status === 413 ? 'body_too_large' : 'invalid_request')

    const message = parseRequest(input.value)
    if (!message) return failure(400, 'invalid_request')

    const mode = env('MAILER_MODE') || 'test'
    if (mode === 'test') {
      if (message.template !== 'test') return failure(403, 'test_request_forbidden')
      const denied = authorizeTest(message, env, now())
      if (denied) return denied
    } else if (mode !== 'production') {
      return failure(503, 'mailer_unavailable')
    } else if (message.template === 'test') {
      return failure(403, 'production_request_forbidden')
    }

    const config = readBrevoConfig(env)
    if (!config) return failure(503, 'mailer_unavailable')

    const eventId = message.template === 'test'
      ? message.eventId
      : await deriveMailEventId(message.template, message.eventKey)
    const claim = await registry.reserve(eventId).catch(() => 'unavailable')
    if (claim === 'duplicate') return failure(409, 'duplicate')
    if (claim === 'rate_limited') return failure(429, 'rate_limited')
    if (claim !== 'reserved') return failure(503, 'registry_unavailable')

    const result = await sendBrevoEmail(config, { ...message, eventId }, fetcher)
    const outcome: MailOutcome = result.ok
      ? { status: 'accepted', messageId: result.messageId }
      : { status: result.code === 'provider_rejected' ? 'rejected' : 'unknown' }
    const recorded = await registry.record(eventId, outcome).catch(() => false)
    if (result.ok) return reply(202, recorded ? result : { ...result, outcomeRecorded: false })
    if (result.code === 'duplicate') return failure(409, result.code)
    if (result.code === 'timeout') return failure(504, result.code)
    return failure(502, result.code)
  }
}
