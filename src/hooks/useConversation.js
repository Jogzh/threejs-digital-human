import { useEffect, useRef, useState } from 'react'

export const inputLimit = 2000
const contextTurns = 12

export function useConversation({ onSend, onReply }) {
  const [turns, setTurns] = useState([])
  const [pendingId, setPendingId] = useState(null)
  const request = useRef(null)
  const nextId = useRef(0)

  useEffect(() => () => {
    request.current?.abort()
    request.current = null
  }, [])

  function updateTurn(id, patch) {
    setTurns(current => current.map(turn => turn.id === id ? { ...turn, ...patch } : turn))
  }

  async function send(text, retryId = null) {
    const prompt = text.trim()
    if (!prompt || prompt.length > inputLimit || request.current) return

    const controller = new AbortController()
    const id = retryId ?? ++nextId.current
    request.current = controller
    onSend(prompt)
    setPendingId(id)
    if (retryId === null) {
      setTurns(current => [...current, { id, prompt, sentAt: Date.now() }])
    } else {
      updateTurn(id, { error: null })
    }

    const messages = turns.filter(turn => turn.answer).slice(-contextTurns).flatMap(turn => [
      { role: 'user', content: turn.prompt },
      { role: 'assistant', content: turn.answer },
    ])
    messages.push({ role: 'user', content: prompt })

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
        signal: controller.signal,
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error?.message || '暂时无法获取回复，请重试。')
      if (typeof data.content !== 'string' || !data.content.trim()) throw new Error('模型回复为空，请重试。')
      if (request.current !== controller || controller.signal.aborted) return
      updateTurn(id, { answer: data.content, receivedAt: Date.now() })
      onReply(id, data.content)
    } catch (error) {
      if (request.current !== controller) return
      const message = error instanceof TypeError || error instanceof SyntaxError ? '未能连接到对话服务，请重试。' : error.message
      updateTurn(id, { error: controller.signal.aborted ? '本次回复已取消。' : message })
    } finally {
      if (request.current === controller) {
        request.current = null
        setPendingId(null)
      }
    }
  }

  function reset() {
    request.current?.abort()
    request.current = null
    setPendingId(null)
    setTurns([])
  }

  return { turns, pendingId, send, reset, cancel: () => request.current?.abort() }
}
