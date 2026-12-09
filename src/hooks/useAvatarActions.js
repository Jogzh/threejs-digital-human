import { useEffect, useState } from 'react'

export function useAvatarActions() {
  const [ready, setReady] = useState(false)
  const [playback, setPlayback] = useState(null)

  useEffect(() => {
    if (!playback) return
    const remaining = playback.startedAt + playback.action.duration * 1000 - performance.now()
    const timer = window.setTimeout(() => {
      setPlayback(current => current === playback ? null : current)
    }, Math.max(0, remaining))
    return () => window.clearTimeout(timer)
  }, [playback])

  function play(action) {
    if (ready && action) setPlayback({ action, startedAt: performance.now() })
  }

  return { ready, setReady, playback: ready ? playback : null, play }
}
