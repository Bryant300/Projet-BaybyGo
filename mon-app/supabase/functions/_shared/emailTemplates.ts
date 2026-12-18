const fields = {
  test: [],
  contact: ['name', 'email', 'subject', 'message'],
  'reservation-confirmed': ['reference', 'pickupLabel', 'returnLabel'],
  'reservation-cancelled': ['reference'],
  'return-reminder': ['reference', 'returnLabel'],
  'pickup-reminder': ['reference', 'pickupLabel'],
  'extension-approved': ['reference', 'returnLabel'],
  'extension-rejected': ['reference'],
  'payment-confirmed': ['reference', 'amountLabel'],
} as const

type TemplateName = keyof typeof fields

export type MailTemplate = {
  [Name in TemplateName]: { template: Name; params: Record<(typeof fields)[Name][number], string> }
}[TemplateName]

export interface EmailContent {
  subject: string
  html: string
  text: string
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseTemplate(template: unknown, params: unknown): MailTemplate | null {
  if (typeof template !== 'string' || !Object.hasOwn(fields, template) || !isRecord(params)) return null

  const expected = fields[template as TemplateName]
  if (Object.keys(params).length !== expected.length) return null

  const values: Record<string, string> = {}
  for (const field of expected) {
    const value = params[field]
    const multiline = template === 'contact' && field === 'message'
    const limit = template !== 'contact' ? 120 : multiline ? 1000 : field === 'email' ? 254 : 100
    if (
      !Object.hasOwn(params, field) || typeof value !== 'string' ||
      value.length > limit || !value.trim() || /[\p{Cc}]/u.test(multiline ? value.replace(/[\r\n\t]/g, '') : value)
    ) return null
    values[field] = value.trim()
  }
  return { template, params: values } as MailTemplate
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function content({ template, params }: MailTemplate): { subject: string; paragraphs: string[] } {
  switch (template) {
    case 'contact':
      return {
        subject: 'Nouveau message du formulaire Baby GO',
        paragraphs: [`De : ${params.name} (${params.email})`, `Sujet : ${params.subject}`, params.message],
      }
    case 'test':
      return {
        subject: 'Test du mailer Baby GO',
        paragraphs: ['Ceci est un message de test du service de messagerie Baby GO.'],
      }
    case 'reservation-confirmed':
      return {
        subject: 'Votre réservation est confirmée',
        paragraphs: [
          `Réservation ${params.reference}.`,
          `Retrait : ${params.pickupLabel}`,
          `Retour : ${params.returnLabel}`,
        ],
      }
    case 'reservation-cancelled':
      return {
        subject: 'Votre réservation est annulée',
        paragraphs: [`La réservation ${params.reference} a été annulée.`],
      }
    case 'return-reminder':
      return {
        subject: 'Rappel de retour de votre matériel',
        paragraphs: [`Réservation ${params.reference}.`, `Retour prévu : ${params.returnLabel}`],
      }
    case 'pickup-reminder':
      return {
        subject: 'Rappel de retrait de votre matériel',
        paragraphs: [
          `Réservation ${params.reference}.`,
          `Retrait prévu : ${params.pickupLabel}`,
          'Présentez votre numéro de réservation à l’agence. Les consignes de retrait sont disponibles dans votre espace Baby GO.',
        ],
      }
    case 'extension-approved':
      return {
        subject: 'Votre prolongation est acceptée',
        paragraphs: [
          `L’agence a accepté la prolongation de la réservation ${params.reference}.`,
          `Nouveau retour prévu : ${params.returnLabel}`,
          'Le détail et le montant éventuel sont disponibles dans votre espace Baby GO.',
        ],
      }
    case 'extension-rejected':
      return {
        subject: 'Votre demande de prolongation',
        paragraphs: [
          `L’agence n’a pas pu accepter la prolongation de la réservation ${params.reference}.`,
          'Le retour reste prévu à la date initiale. Le motif est indiqué dans votre espace Baby GO.',
        ],
      }
    case 'payment-confirmed':
      return {
        subject: 'Votre paiement est confirmé',
        paragraphs: [`Référence ${params.reference}.`, `Montant payé : ${params.amountLabel}`],
      }
  }
}

export function renderEmail(template: MailTemplate): EmailContent {
  const { subject, paragraphs } = content(template)
  const body = paragraphs.map((paragraph) =>
    `<p style="margin:0 0 16px;line-height:1.55;">${escapeHtml(paragraph).replace(/\r?\n/g, '<br>')}</p>`
  ).join('')

  return {
    subject,
    text: [subject, ...paragraphs, 'Baby GO'].join('\n\n'),
    html: `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#FAF8F5;color:#404945;font-family:Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF8F5;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;">
        <tr><td style="padding:20px 24px;background:#154539;color:#FFFFFF;font-size:20px;font-weight:bold;">Baby GO</td></tr>
        <tr><td style="padding:24px;color:#404945;">
          <h1 style="margin:0 0 16px;color:#154539;font-size:24px;">${escapeHtml(subject)}</h1>
          ${body}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`,
  }
}
