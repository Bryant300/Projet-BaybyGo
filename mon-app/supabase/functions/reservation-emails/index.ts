import { createReservationEmailsHandler } from './handler.ts'

export default {
  fetch: createReservationEmailsHandler({ env: (name) => Deno.env.get(name) }),
}
