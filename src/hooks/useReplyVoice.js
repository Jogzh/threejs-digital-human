import { useEffect, useRef, useState } from 'react'
import { canSpeak, prepareServerVoice, speakText } from '../lib/speech'

const sentenceEnd = /[。！？!?；;…\n]+[”’」』）》】"]*|\.(?=\s)/u
const clauseEnd = /[，,：:、]/u
const speakable = /[\p{Letter}\p{Number}]/u
const firstClauseMin = 16
const firstSentenceLimit = 48

function speechBoundary(text, first) {
  const sentence = sentenceEnd.exec(text)
  const end = sentence ? sentence.index + sentence[0].length : 0
  if (first && text.length >= firstSentenceLimit && (!end || end > firstSentenceLimit)) {
    const clause = text.slice(firstClauseMin - 1, firstSentenceLimit).search(clauseEnd)
    if (clause >= 0) return firstClauseMin + clause
  }
  return end
}

function takeSegment(queue) {
  if (queue.pending.length || queue.done) return Promise.resolve(queue.pending.shift())
  return new Promise(resolve => { queue.waiting = resolve })
}

function enqueue(queue, segment) {
  const text = segment.trim()
  if (!speakable.test(text)) return
  queue.hasSegment = true
  if (queue.waiting) {
    queue.waiting(text)
    queue.waiting = null
  } else {
    queue.pending.push(text)
  }
}

function closeQueue(queue) {
  queue.done = true
  queue.waiting?.()
  queue.waiting = null
}

function abortPlayback(playback) {
  playback.controller.abort()
  if (playback.queue) closeQueue(playback.queue)
}

async function prepareNext(playback) {
  const { queue, useServerVoice, controller: { signal } } = playback
  const text = await takeSegment(queue)
  if (!text || signal.aborted) return null
  const clip = useServerVoice ? await prepareServerVoice(text, signal, playback.characterId).catch(() => null) : null
  return { text, clip }
}

export function useReplyVoice(voiceProvider, characterId = 'luma') {
  const current = useRef(null)
  const facePlayback = useRef(null)
  const auto = useRef(true)
  const [automatic, setAutomatic] = useState(true)
  const [active, setActive] = useState(null)
  const [error, setError] = useState('')
  const useServerVoice = voiceProvider === 'edge' || voiceProvider === 'piper'
  const supported = canSpeak(useServerVoice, characterId)

  useEffect(() => () => {
    if (current.current) abortPlayback(current.current)
    current.current = null
  }, [])

  function stop() {
    if (current.current) abortPlayback(current.current)
    current.current = null
    facePlayback.current = null
    setActive(null)
    setError('')
  }

  function start(id, queue = null) {
    stop()
    const playback = {
      id, queue, useServerVoice: useServerVoice && typeof Audio !== 'undefined',
      engine: voiceProvider, characterId, controller: new AbortController(),
    }
    current.current = playback
    setActive({ id, playing: false })
    return playback
  }

  async function speak(playback, text, preparedClip) {
    try {
      return await speakText(text, {
        useServerVoice: playback.useServerVoice,
        engine: playback.engine,
        characterId: playback.characterId,
        signal: playback.controller.signal,
        preparedClip,
        onStart: (engine, facialAnimation) => {
          if (current.current !== playback) return
          facePlayback.current = facialAnimation
          setActive({ id: playback.id, playing: true, engine, sync: facialAnimation?.sync })
        },
      })
    } finally {
      if (current.current === playback) facePlayback.current = null
    }
  }

  async function run(playback, play) {
    try {
      await play()
    } catch (cause) {
      if (!playback.controller.signal.aborted) setError(cause.message || '语音播放失败，请点击朗读重试。')
    } finally {
      abortPlayback(playback)
      if (current.current === playback) {
        current.current = null
        setActive(null)
      }
    }
  }

  function play(id, text, preparedClip) {
    if (current.current?.id === id) return stop()
    if (!supported && !(preparedClip && typeof Audio !== 'undefined')) return
    const playback = start(id)
    void run(playback, () => speak(playback, text, preparedClip))
  }

  function beginReply(id) {
    if (!auto.current || !supported) return
    const playback = start(id, { pending: [], buffer: '', done: false, hasSegment: false, waiting: null })
    void run(playback, async () => {
      const { signal } = playback.controller
      let next = prepareNext(playback)
      while (!signal.aborted) {
        const segment = await next
        if (!segment || signal.aborted) return
        // Keep one segment in preparation while this segment plays.
        next = prepareNext(playback)
        if (!await speak(playback, segment.text, segment.clip)) return
        if (current.current === playback) setActive({ id, playing: false })
      }
    })
  }

  function appendReply(id, delta) {
    const playback = current.current
    const queue = playback?.queue
    if (!queue || playback.id !== id) return
    queue.buffer += delta
    let end = speechBoundary(queue.buffer, !queue.hasSegment)
    while (end) {
      enqueue(queue, queue.buffer.slice(0, end))
      queue.buffer = queue.buffer.slice(end)
      end = speechBoundary(queue.buffer, !queue.hasSegment)
    }
  }

  function finishReply(id) {
    const playback = current.current
    const queue = playback?.queue
    if (!queue || playback.id !== id) return
    enqueue(queue, queue.buffer)
    closeQueue(queue)
  }

  function cancelReply(id) {
    if (current.current?.id === id && current.current.queue) stop()
  }

  function toggleAuto() {
    auto.current = !auto.current
    setAutomatic(auto.current)
    if (!auto.current) stop()
  }

  return { active, facePlayback, automatic, supported, error, stop, play, beginReply, appendReply, finishReply, cancelReply, toggleAuto }
}
