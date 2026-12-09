export async function* readSse(body, onBytes) {
  if (!body) return
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let skipLineFeed = false
  let event = ''
  let data = []

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return
      onBytes?.(value.byteLength)
      const text = decoder.decode(value, { stream: true })
      if (!text) continue
      buffer += skipLineFeed && text.startsWith('\n') ? text.slice(1) : text
      skipLineFeed = text.endsWith('\r')

      let start = 0
      for (const newline of buffer.matchAll(/\r\n|[\r\n]/g)) {
        const line = buffer.slice(start, newline.index)
        start = newline.index + newline[0].length
        if (line === '') {
          if (data.length) yield { event, data: data.join('\n') }
          event = ''
          data = []
        } else if (line.startsWith('data:')) {
          data.push(line.slice(5).replace(/^ /, ''))
        } else if (line.startsWith('event:')) {
          event = line.slice(6).replace(/^ /, '')
        }
      }
      buffer = buffer.slice(start)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
