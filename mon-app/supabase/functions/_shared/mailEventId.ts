import type { MailTemplate } from './emailTemplates.ts'

// Espace de noms COM06. Le conserver pour préserver les identifiants déjà calculés.
const namespace = Uint8Array.of(
  0xc8,
  0x7d,
  0x15,
  0x0d,
  0xde,
  0x4c,
  0x4a,
  0x8e,
  0xa2,
  0x6a,
  0xe9,
  0x06,
  0x01,
  0x43,
  0x9d,
  0x6f,
)
const encoder = new TextEncoder()

export function isMailEventKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,159}$/.test(value)
}

export async function deriveMailEventId(template: Exclude<MailTemplate['template'], 'test'>, eventKey: string) {
  const name = encoder.encode(template + ':' + eventKey)
  const bytes = new Uint8Array(namespace.length + name.length)
  bytes.set(namespace)
  bytes.set(name, namespace.length)

  // UUID v5. SHA-1 fait partie du format d’identifiant, sans usage d’authentification.
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes))
  hash[6] = (hash[6] & 0x0f) | 0x50
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = Array.from(hash.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
