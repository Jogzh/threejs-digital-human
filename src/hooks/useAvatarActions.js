import { useEffect, useRef, useState } from 'react'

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
    if (ready) setPlayback({ action, startedAt: performance.now() })
    else queued.current = action
  }

  return { ready, setReady, playback: ready ? playback : null, play }
}
