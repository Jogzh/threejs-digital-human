import { useEffect, useRef, useState } from 'react'
import { sampleAction } from '../avatar/actions'

export function useAvatarActions() {
  const [ready, setReady] = useState(false)
  const [playback, setPlayback] = useState(null)
  const queued = useRef(null)

  useEffect(() => {
    if (ready && queued.current) {
      setPlayback({ action: queued.current, startedAt: performance.now() })
      queued.current = null
    }
  }, [ready])

  useEffect(() => {
    if (!playback) return
    const remaining = playback.startedAt + playback.action.duration * 1000 - performance.now()
    const timer = window.setTimeout(() => {
      setPlayback(current => current === playback ? null : current)
    }, Math.max(0, remaining))
    return () => window.clearTimeout(timer)
  }, [playback])

  function play(action) {
    if (!action) return
    if (!ready) {
      queued.current = action
      return
    }
    const startedAt = performance.now()
    setPlayback(previous => ({ action, startedAt, from: previous && sampleAction(previous, startedAt, false) }))
  }

  return { ready, setReady, playback: ready ? playback : null, play }
}
