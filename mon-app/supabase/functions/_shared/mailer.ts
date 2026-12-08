import { type EmailContent, isRecord, type MailTemplate, renderEmail } from './emailTemplates.ts'

export type ReadEnvironment = (name: string) => string | undefined
export type Fetcher = typeof fetch

interface BrevoConfig {
  apiKey: string
  sender: { email: string; name: string }
}

export interface TemplateMailRequest {
  recipient: string
  eventId: string
}

export type MailRequest =
  | (TemplateMailRequest & Extract<MailTemplate, { template: 'test' }>)
  | ({ recipient: string; eventKey: string } & Exclude<MailTemplate, { template: 'test' }>)

export type MailResult =
  | { ok: true; messageId: string }
  | { ok: false; code: 'duplicate' | 'provider_rejected' | 'provider_unavailable' | 'timeout' | 'unexpected_response' }

const brevoEndpoint = 'https://api.brevo.com/v3/smtp/email'

export function isEmail(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 254) return false
  const parts = value.split('@')
  if (parts.length !== 2) return false
  const [local, domain] = parts
  return local.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local) &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain)
}

export function isEventId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)
}

export function readBrevoConfig(env: ReadEnvironment): BrevoConfig | null {
  const apiKey = env('BREVO_API_KEY')?.trim()
  const email = env('BREVO_SENDER_EMAIL')?.trim()
  const name = env('BREVO_SENDER_NAME')?.trim()

  if (!apiKey || /\s/.test(apiKey) || !isEmail(email) || !name || name.length > 100 || /[\p{Cc}]/u.test(name)) {
    return null
  }
  return { apiKey, sender: { email, name } }
}

export async function sendBrevoEmail(
  config: BrevoConfig,
  message: TemplateMailRequest & (MailTemplate | EmailContent),
  fetcher: Fetcher = fetch,
  timeoutMs = 8_000,
): Promise<MailResult> {
  const { subject, html, text } = 'template' in message ? renderEmail(message) : message
  const signal = AbortSignal.timeout(timeoutMs)

  try {
    const response = await fetcher(brevoEndpoint, {
      method: 'POST',
      headers: { 'api-key': config.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      redirect: 'error',
      body: JSON.stringify({
        sender: config.sender,
        subject,
        htmlContent: html,
        textContent: text,
        headers: { idempotencyKey: message.eventId },
        messageVersions: [{ to: [{ email: message.recipient }] }],
      }),
      signal,
    })

    const data: unknown = await response.json().catch(() => null)
    if (signal.aborted) return { ok: false, code: 'timeout' }

    if (!response.ok) {
      if (isRecord(data) && data.code === 'duplicate_parameter') return { ok: false, code: 'duplicate' }
      return {
        ok: false,
        code: response.status >= 500 || response.status === 429 ? 'provider_unavailable' : 'provider_rejected',
      }
    }

    const messageId = isRecord(data) && (Array.isArray(data.messageIds) ? data.messageIds[0] : data.messageId)
    return typeof messageId === 'string' && /^[\x21-\x7e]{1,250}$/.test(messageId)
      ? { ok: true, messageId }
      : { ok: false, code: 'unexpected_response' }
  } catch {
    return { ok: false, code: signal.aborted ? 'timeout' : 'provider_unavailable' }
  }
}
