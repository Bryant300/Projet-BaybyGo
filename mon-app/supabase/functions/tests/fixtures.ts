export const now = Date.parse('2030-01-02T10:00:00Z')
export const eventId = 'c3d4e5f6-a7b8-4c3d-8e4f-5a6b7c8d9e0f'
export const token = 'a'.repeat(64)
export const recipient = 'test@example.invalid'

export const values: Record<string, string> = {
  MAILER_CALLER_TOKEN: token,
  MAILER_MODE: 'test',
  MAILER_TEST_EVENT_ID: eventId,
  MAILER_TEST_EXPIRES_AT: '2030-01-02T10:09:00Z',
  MAILER_TEST_RECIPIENTS: recipient,
  BREVO_API_KEY: 'mock',
  BREVO_SENDER_EMAIL: 'sender@example.invalid',
  BREVO_SENDER_NAME: 'Baby GO',
}
