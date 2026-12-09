import { useEffect, useRef, useState } from 'react'
import { canSpeak, speakText } from '../lib/speech'

export function useReplyVoice(voiceProvider) {
  const current = useRef(null)
  const auto = useRef(true)
  const [automatic, setAutomatic] = useState(true)
  const [active, setActive] = useState(null)
  const [error, setError] = useState('')
  const useServerVoice = voiceProvider === 'edge' || voiceProvider === 'piper'
  const supported = canSpeak(useServerVoice)

  useEffect(() => () => {
    current.current?.controller.abort()
    current.current = null
  }, [])

  function stop() {
    current.current?.controller.abort()
    current.current = null
    setActive(null)
    setError('')
  }

  async function play(id, text) {
    const togglingOff = current.current?.id === id
    stop()
    if (togglingOff || !supported) return
    const controller = new AbortController()
    current.current = { id, controller }
    setActive({ id, playing: false })
    try {
      await speakText(text, {
        useServerVoice,
        engine: voiceProvider,
        signal: controller.signal,
        onStart: engine => {
          if (!controller.signal.aborted) setActive({ id, playing: true, engine })
        },
      })
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message || '语音播放失败，请点击朗读重试。')
    } finally {
      if (current.current?.controller === controller) {
        current.current = null
        setActive(null)
      }
    }
  }

  function toggleAuto() {
    auto.current = !auto.current
    setAutomatic(auto.current)
    if (!auto.current) stop()
  }

  function readReply(id, text) {
    if (auto.current) void play(id, text)
  }

  return { active, automatic, supported, error, stop, play, readReply, toggleAuto }
}
