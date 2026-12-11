import { useEffect, useRef, useState } from 'react'
import { readSse } from '../lib/sse.js'

export const inputLimit = 2000
const contextTurns = 12

function replyError(payload, fallback = '模型服务未返回有效的文字回复，请重试。') {
  const message = payload?.error?.message
  return new Error(typeof message === 'string' && message ? message : fallback)
}

export function useConversation({ characterId = 'luma', onSend, onReplyStart, onReplyChunk, onReplyEnd, onReplyCancel }) {
  const [turns, setTurns] = useState([])
  const [pendingId, setPendingId] = useState(null)
  const request = useRef(null)
  const nextId = useRef(0)

  useEffect(() => () => {
    request.current?.controller.abort()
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
    const operation = { id, controller }
    const { signal } = controller
    request.current = operation
    onSend(prompt)
    setPendingId(id)
    if (retryId === null) {
      setTurns(current => [...current, { id, prompt, sentAt: Date.now() }])
    } else {
      updateTurn(id, { answer: '', error: null, receivedAt: undefined, completed: false })
    }

    const messages = turns.filter(turn => turn.completed && turn.id !== id).slice(-contextTurns).flatMap(turn => [
      { role: 'user', content: turn.prompt },
      { role: 'assistant', content: turn.answer },
    ])
    messages.push({ role: 'user', content: prompt })

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ characterId, messages, stream: true }),
        signal,
      })
      if (!response.ok) {
        throw replyError(await response.json().catch(() => null), '暂时无法获取回复，请重试。')
      }

      let content = ''
      const append = delta => {
        signal.throwIfAborted()
        if (typeof delta !== 'string') return
        const text = content ? delta : delta.trimStart()
        if (!text) return
        if (!content) {
          updateTurn(id, { answer: text, receivedAt: Date.now() })
          onReplyStart?.(id)
        } else {
          updateTurn(id, { answer: content + text })
        }
        content += text
        onReplyChunk?.(id, text)
      }

      if (response.headers.get('content-type')?.toLowerCase().startsWith('text/event-stream')) {
        let completed = false
        for await (const { event, data } of readSse(response.body)) {
          const payload = JSON.parse(data)
          if (event === 'error' || payload?.error) throw replyError(payload)
          if (payload?.done === true) {
            completed = true
            break
          }
          append(payload?.delta)
        }
        if (!completed) throw new Error('对话连接已中断，请重试。')
      } else {
        const data = await response.json()
        if (data?.error) throw replyError(data)
        append(data?.content)
      }

      signal.throwIfAborted()
      if (!content.trim()) throw new Error('模型回复为空，请重试。')
      updateTurn(id, { answer: content.trim(), completed: true })
      onReplyEnd?.(id)
    } catch (error) {
      if (request.current !== operation) return
      onReplyCancel?.(id)
      const message = error instanceof TypeError || error instanceof SyntaxError ? '未能连接到对话服务，请重试。' : error.message
      updateTurn(id, { error: signal.aborted ? '本次回复已取消。' : message })
    } finally {
      if (request.current === operation) {
        request.current = null
        setPendingId(null)
      }
    }
  }

  function reset() {
    request.current?.controller.abort()
    request.current = null
    setPendingId(null)
    setTurns([])
  }

  function cancel() {
    const operation = request.current
    if (operation) {
      operation.controller.abort()
      onReplyCancel?.(operation.id)
    }
  }

  return { turns, pendingId, send, reset, cancel }
}
