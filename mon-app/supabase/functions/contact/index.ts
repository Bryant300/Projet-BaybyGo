import { createContactHandler } from './handler.ts'

export default {
  fetch: createContactHandler((name) => Deno.env.get(name)),
}
