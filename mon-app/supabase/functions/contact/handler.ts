import { isRecord, parseTemplate } from '../_shared/emailTemplates.ts'
import { isEmail, type ReadEnvironment, type Fetcher } from '../_shared/mailer.ts'
import { readJson } from '../_shared/readJson.ts'

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
  'cache-control': 'no-store',
}

function reply(status: number) {
  return Response.json({ ok: status === 202 }, { status, headers })
}

export function createContactHandler(env: ReadEnvironment, fetcher: Fetcher = fetch) {
  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return reply(405)
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply(415)
    const input = await readJson(request, 8192)
    if (input.status !== 200) return reply(input.status)
    const mail = parseTemplate('contact', input.value)
    if (mail?.template !== 'contact' || !isEmail(mail.params.email)) return reply(400)

    const recipient = env('CONTACT_RECIPIENT')?.trim()
    const token = env('MAILER_CALLER_TOKEN')
    const base = env('SUPABASE_URL')
    if (!isEmail(recipient) || !token || !base) return reply(503)

    try {
      // Une nouvelle tentative du même message réutilise la réservation de l'heure en cours.
      const bytes = new TextEncoder().encode(JSON.stringify(mail.params))
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
      const eventKey = `contact:${Math.floor(Date.now() / 3600000)}:${digest}`
      const body = JSON.stringify({ ...mail, recipient, eventKey })
      if (new TextEncoder().encode(body).length > 4096) return reply(413)
      const response = await fetcher(new URL('/functions/v1/send-email', base), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-mailer-token': token },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      })
      if (response.status === 409 || response.status === 429) return reply(response.status)
      if (response.status !== 202) return reply(502)
      const result = await response.json()
      return reply(isRecord(result) && result.ok === true ? 202 : 502)
    } catch {
      return reply(502)
    }
  }
}
