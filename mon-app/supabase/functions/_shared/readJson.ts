export async function readJson(request: Request, maxBodyBytes: number) {
  const reader = request.body?.getReader()
  if (!reader) return { status: 400 } as const

  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBodyBytes) return { status: 413 } as const
      text += decoder.decode(value, { stream: true })
    }

    return { status: 200, value: JSON.parse(text + decoder.decode()) as unknown } as const
  } catch {
    return { status: 400 } as const
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
