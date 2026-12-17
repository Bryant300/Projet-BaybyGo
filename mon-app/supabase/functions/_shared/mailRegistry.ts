import { isRecord } from './emailTemplates.ts'
import type { Fetcher, ReadEnvironment } from './mailer.ts'

export type MailClaim = 'reserved' | 'duplicate' | 'rate_limited' | 'disabled' | 'unavailable'
export type MailOutcome =
  | { status: 'accepted'; messageId: string }
  | { status: 'rejected' | 'unknown' }

export interface MailRegistry {
  reserve(eventId: string): Promise<MailClaim>
  record(eventId: string, outcome: MailOutcome): Promise<boolean>
}

function isServiceRoleJwt(key: string) {
  const parts = key.split('.')
  if (parts.length !== 3 || !parts.every((part) => /^[a-zA-Z0-9_-]+$/.test(part))) return false
  try {
    const claims: unknown = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    return isRecord(claims) && claims.role === 'service_role'
  } catch {
    return false
  }
}

export function registryHeaders(env: ReadEnvironment): Headers | null {
  let namedKey: unknown
  try {
    const keys: unknown = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}')
    if (isRecord(keys)) namedKey = keys.default
  } catch {
    return null
  }
  const secret = [namedKey, env('SUPABASE_SECRET_KEY')]
    .find((key): key is string => typeof key === 'string' && /^sb_secret_[a-zA-Z0-9_-]+$/.test(key))
  const headers = new Headers({ 'content-type': 'application/json', accept: 'application/json' })
  if (secret) {
    headers.set('apikey', secret)
    return headers
  }

  const key = env('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!isServiceRoleJwt(key)) return null
  headers.set('apikey', key)
  headers.set('authorization', 'Bearer ' + key)
  return headers
}

export function registryUrl(env: ReadEnvironment) {
  try {
    const url = new URL(env('SUPABASE_URL') ?? '')
    const local = ['127.0.0.1', 'localhost', '[::1]', 'kong'].includes(url.hostname)
    if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))) return null
    return url
  } catch {
    return null
  }
}

export function createMailRegistry(env: ReadEnvironment, fetcher: Fetcher = fetch): MailRegistry {
  async function rpc(name: string, body: Record<string, string | null>) {
    const url = registryUrl(env)
    const headers = registryHeaders(env)
    if (!url || !headers) return null

    try {
      const response = await fetcher(new URL('/rest/v1/rpc/' + name, url), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(3_000),
      })
      if (!response.ok) return null
      return await response.json() as unknown
    } catch {
      return null
    }
  }

  return {
    async reserve(eventId) {
      const claim = await rpc('com06_reserve_mail_send', { p_event_id: eventId })
      if (claim === 'reserved' || claim === 'duplicate' || claim === 'rate_limited' || claim === 'disabled') {
        return claim
      }
      return 'unavailable'
    },
    async record(eventId, outcome) {
      return await rpc('com06_record_mail_outcome', {
        p_event_id: eventId,
        p_status: outcome.status,
        p_provider_message_id: outcome.status === 'accepted' ? outcome.messageId : null,
      }) === true
    },
  }
}
