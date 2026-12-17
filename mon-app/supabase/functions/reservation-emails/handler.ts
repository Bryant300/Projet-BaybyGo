// COM01 / COM02 : e-mails métier des réservations, envoyés exclusivement via le mailer COM06.
// - Famille connectée (JWT utilisateur) : confirmation ou annulation de SA réservation.
//   La propriété et le statut sont vérifiés par la base (get_my_reservation), l'adresse par Supabase Auth.
// - Agence connectée (JWT admin) : décision sur une prolongation. Le rôle est vérifié par la base
//   (extension_decision_mail), qui fournit aussi l'adresse de la famille concernée.
// - Planificateur (en-tête x-mailer-token) : rappels de retrait et de retour à moins de 24 h.
// Aucune donnée de l'appelant n'est reprise telle quelle : seuls l'identifiant et le type sont lus.
import { timingSafeEqual } from 'node:crypto'
import { isRecord } from '../_shared/emailTemplates.ts'
import { type Fetcher, isEmail, type ReadEnvironment } from '../_shared/mailer.ts'
import { registryHeaders, registryUrl } from '../_shared/mailRegistry.ts'

interface HandlerOptions {
  env: ReadEnvironment
  fetcher?: Fetcher
}

type FamilyKind = 'confirmed' | 'cancelled'
type ReminderKind = 'pickup' | 'return'

const utf8 = new TextEncoder()
const tokenFormat = /^[a-f0-9]{64}$/
const uuidFormat = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const maxBodyBytes = 1_024
const dateLabel = new Intl.DateTimeFormat('fr-BE', {
  timeZone: 'Europe/Brussels',
  dateStyle: 'full',
  timeStyle: 'short',
})

// Appel depuis le navigateur : authentification par en-tête Bearer, aucun cookie.
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: { ...cors, 'cache-control': 'no-store' } })
}

function seconds(value: unknown) {
  return Math.floor(Date.parse(String(value)) / 1000)
}

function label(value: unknown) {
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN
  return Number.isFinite(time) ? dateLabel.format(time) : null
}

function sameToken(expected: string, given: string) {
  return tokenFormat.test(expected) && tokenFormat.test(given) &&
    timingSafeEqual(utf8.encode(expected), utf8.encode(given))
}

async function readSmallJson(request: Request): Promise<unknown> {
  const text = await request.text()
  if (utf8.encode(text).byteLength > maxBodyBytes) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function createReservationEmailsHandler({ env, fetcher = fetch }: HandlerOptions) {
  async function sendMail(base: URL, token: string, message: Record<string, unknown>) {
    const response = await fetcher(new URL('/functions/v1/send-email', base), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mailer-token': token },
      body: JSON.stringify(message),
      redirect: 'error',
      signal: AbortSignal.timeout(16_000),
    })
    const result: unknown = await response.json().catch(() => null)
    const code = isRecord(result) && typeof result.code === 'string' ? result.code : null
    // Un doublon signifie que l'e-mail a déjà été traité : ce n'est pas une erreur métier.
    return { ok: response.ok || code === 'duplicate', status: response.status, code }
  }

  async function familyMail(request: Request, base: URL, token: string) {
    const publicKey = env('SUPABASE_ANON_KEY') ?? env('SUPABASE_PUBLISHABLE_KEY')
    const authorization = request.headers.get('authorization') ?? ''
    if (!publicKey) return reply(503, { ok: false, code: 'not_configured' })
    if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)) return reply(401, { ok: false, code: 'unauthorized' })

    const body = await readSmallJson(request)
    const kind = isRecord(body) ? body.kind : null
    if (kind === 'extension') {
      return await extensionMail(isRecord(body) ? body.extensionId : null, authorization, publicKey, base, token)
    }
    const reservationId = isRecord(body) ? body.reservationId : null
    if (typeof reservationId !== 'string' || !uuidFormat.test(reservationId) ||
      (kind !== 'confirmed' && kind !== 'cancelled')) {
      return reply(400, { ok: false, code: 'invalid_request' })
    }

    const userHeaders = { apikey: publicKey, authorization, accept: 'application/json' }
    const userResponse = await fetcher(new URL('/auth/v1/user', base), { headers: userHeaders, redirect: 'error' })
    if (!userResponse.ok) return reply(401, { ok: false, code: 'unauthorized' })
    const user: unknown = await userResponse.json().catch(() => null)
    const email = isRecord(user) ? user.email : null
    if (!isEmail(email)) return reply(422, { ok: false, code: 'email_unavailable' })

    const bookingResponse = await fetcher(new URL('/rest/v1/rpc/get_my_reservation', base), {
      method: 'POST',
      headers: { ...userHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ p_reservation_id: reservationId }),
      redirect: 'error',
    })
    const booking: unknown = bookingResponse.ok ? await bookingResponse.json().catch(() => null) : null
    if (!isRecord(booking) || typeof booking.reference !== 'string') {
      return reply(404, { ok: false, code: 'reservation_not_found' })
    }

    const expected: Record<FamilyKind, string[]> = {
      confirmed: ['pending', 'confirmed'],
      cancelled: ['cancelled'],
    }
    if (!expected[kind as FamilyKind].includes(String(booking.status))) {
      return reply(409, { ok: false, code: 'status_mismatch' })
    }

    const pickupLabel = label(booking.pickup_at)
    const returnLabel = label(booking.return_at)
    const message = kind === 'confirmed'
      ? {
        template: 'reservation-confirmed',
        params: { reference: booking.reference, pickupLabel, returnLabel },
        // Une confirmation par période réservée : une modification de dates en produit une nouvelle.
        eventKey: `reservation-confirmed:${reservationId}:${seconds(booking.pickup_at)}`,
      }
      : {
        template: 'reservation-cancelled',
        params: { reference: booking.reference },
        eventKey: `reservation-cancelled:${reservationId}`,
      }
    if (kind === 'confirmed' && (!pickupLabel || !returnLabel)) {
      return reply(422, { ok: false, code: 'invalid_dates' })
    }

    const sent = await sendMail(base, token, { recipient: email, ...message })
    return reply(sent.ok ? 200 : 502, { ok: sent.ok, code: sent.code })
  }

  async function extensionMail(extensionId: unknown, authorization: string, publicKey: string, base: URL, token: string) {
    if (typeof extensionId !== 'string' || !uuidFormat.test(extensionId)) {
      return reply(400, { ok: false, code: 'invalid_request' })
    }
    const response = await fetcher(new URL('/rest/v1/rpc/extension_decision_mail', base), {
      method: 'POST',
      headers: {
        apikey: publicKey,
        authorization,
        accept: 'application/vnd.pgrst.object+json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_extension_id: extensionId }),
      redirect: 'error',
    })
    if (response.status === 401 || response.status === 403) return reply(403, { ok: false, code: 'forbidden' })
    const decision: unknown = response.ok ? await response.json().catch(() => null) : null
    if (!isRecord(decision) || typeof decision.reference !== 'string' || !isEmail(decision.email) ||
      (decision.status !== 'approved' && decision.status !== 'rejected')) {
      return reply(404, { ok: false, code: 'extension_not_found' })
    }
    const returnLabel = label(decision.new_return_at)
    if (decision.status === 'approved' && !returnLabel) return reply(422, { ok: false, code: 'invalid_dates' })
    const message = decision.status === 'approved'
      ? { template: 'extension-approved', params: { reference: decision.reference, returnLabel } }
      : { template: 'extension-rejected', params: { reference: decision.reference } }
    // Une décision est définitive : un seul e-mail par demande et par issue.
    const eventKey = `extension-${decision.status}:${extensionId}`
    const sent = await sendMail(base, token, { recipient: decision.email, eventKey, ...message })
    return reply(sent.ok ? 200 : 502, { ok: sent.ok, code: sent.code })
  }

  async function reminders(base: URL, token: string) {
    const headers = registryHeaders(env)
    if (!headers) return reply(503, { ok: false, code: 'not_configured' })
    const dueResponse = await fetcher(new URL('/rest/v1/rpc/reservation_reminders_due', base), {
      method: 'POST',
      headers,
      body: '{}',
      redirect: 'error',
    })
    const due: unknown = dueResponse.ok ? await dueResponse.json().catch(() => null) : null
    if (!Array.isArray(due)) return reply(502, { ok: false, code: 'reminders_unavailable' })

    let sent = 0
    let failed = 0
    for (const row of due) {
      if (!isRecord(row) || typeof row.reservation_id !== 'string' || typeof row.reference !== 'string' ||
        !isEmail(row.email) || (row.kind !== 'pickup' && row.kind !== 'return')) {
        failed++
        continue
      }
      const when = label(row.due_at)
      if (!when) {
        failed++
        continue
      }
      const kind = row.kind as ReminderKind
      // La clé inclut l'heure prévue : un report de date déclenche un nouveau rappel, une relance non.
      const eventKey = `${kind}-reminder:${row.reservation_id}:${seconds(row.due_at)}`
      const message = kind === 'pickup'
        ? { template: 'pickup-reminder', params: { reference: row.reference, pickupLabel: when } }
        : { template: 'return-reminder', params: { reference: row.reference, returnLabel: when } }
      const result = await sendMail(base, token, { recipient: row.email, eventKey, ...message })
      if (result.ok) sent++
      else failed++
    }
    return reply(failed ? 207 : 200, { ok: failed === 0, sent, failed })
  }

  return async function handle(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST') {
      return Response.json({ ok: false, code: 'method_not_allowed' }, {
        status: 405,
        headers: { ...cors, allow: 'POST, OPTIONS' },
      })
    }
    const base = registryUrl(env)
    const token = env('MAILER_CALLER_TOKEN') ?? ''
    if (!base || !tokenFormat.test(token)) return reply(503, { ok: false, code: 'not_configured' })

    try {
      const callerToken = request.headers.get('x-mailer-token')
      if (callerToken !== null) {
        if (!sameToken(token, callerToken)) return reply(401, { ok: false, code: 'unauthorized' })
        return await reminders(base, token)
      }
      return await familyMail(request, base, token)
    } catch {
      return reply(502, { ok: false, code: 'unexpected_error' })
    }
  }
}
