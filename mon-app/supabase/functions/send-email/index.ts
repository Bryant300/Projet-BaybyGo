import { createSendEmailHandler } from './handler.ts'

export default {
  fetch: createSendEmailHandler({ env: (name) => Deno.env.get(name) }),
}
