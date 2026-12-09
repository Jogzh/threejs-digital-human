let activePlayback

const playbackBlocked = '浏览器已阻止自动播放，点「朗读」即可重试。'

function hasBrowserVoice() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance)
}

export function canSpeak(useServerVoice = true) {
  return (useServerVoice && typeof Audio !== 'undefined') || hasBrowserVoice()
}

export async function prepareServerVoice(text, signal) {
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'audio/*' },
    body: JSON.stringify({ text }),
    signal,
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) {
    throw new Error('服务端语音服务暂时不可用。')
  }
  const audioBlob = await response.blob()
  if (signal.aborted) return null
  if (!audioBlob.size) throw new Error('服务端未返回语音。')
  return audioBlob
}

async function playAudioBlob(audioBlob, signal, onStart, engine) {
  if (signal.aborted) return false
  const audio = new Audio()
  const url = URL.createObjectURL(audioBlob)
  let onAbort
  try {
    audio.src = url
    return await new Promise((resolve, reject) => {
      onAbort = () => {
        audio.pause()
        resolve(false)
      }
      signal.addEventListener('abort', onAbort, { once: true })
      audio.onplaying = () => onStart(engine)
      audio.onended = () => resolve(true)
      audio.onerror = () => reject(new Error('音频播放失败，请点「朗读」重试。'))
      audio.play().catch(reject)
    })
  } finally {
    signal.removeEventListener('abort', onAbort)
    audio.onplaying = audio.onended = audio.onerror = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    URL.revokeObjectURL(url)
  }
}

async function playBrowserVoice(text, signal, onStart) {
  const synthesis = window.speechSynthesis
  const voices = synthesis.getVoices()
  const voice = voices.find(({ lang }) => /^(zh|cmn)[-_](cn|hans)/i.test(lang))
    ?? voices.find(({ lang }) => /^(zh|cmn)($|[-_])/i.test(lang))

  // Short utterances also work on devices that truncate long system speech.
  const chunks = text.match(/[^。！？!?；;\n]{1,120}[。！？!?；;\n]?|[。！？!?；;]+/gu) ?? []
  for (const chunk of chunks) {
    if (signal.aborted) return false
    const utterance = new window.SpeechSynthesisUtterance(chunk)
    utterance.lang = 'zh-CN'
    if (voice) utterance.voice = voice
    let onAbort
    try {
      const completed = await new Promise((resolve, reject) => {
        onAbort = () => {
          resolve(false)
          synthesis.cancel()
        }
        signal.addEventListener('abort', onAbort, { once: true })
        utterance.onstart = () => onStart('browser')
        utterance.onend = () => resolve(true)
        utterance.onerror = ({ error }) => {
          if (error === 'interrupted' || error === 'canceled') resolve(false)
          else reject(new Error(error === 'not-allowed' ? playbackBlocked : '系统语音无法朗读，请检查中文语音或启用服务端语音。'))
        }
        synthesis.speak(utterance)
      })
      if (!completed) return false
    } finally {
      signal.removeEventListener('abort', onAbort)
      utterance.onstart = utterance.onend = utterance.onerror = null
    }
  }
  return true
}

/** Resolves true on completion and false on cancellation. onStart fires once when audio starts. */
export async function speakText(text, { useServerVoice = true, engine = 'server', signal, onStart, preparedAudio } = {}) {
  const value = text?.trim()
  if (!value || signal?.aborted) return false
  activePlayback?.abort()
  const playback = new AbortController()
  activePlayback = playback
  const cancel = () => playback.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  let started = false
  const markStarted = (voiceEngine) => {
    if (!playback.signal.aborted && !started) {
      started = true
      onStart?.(voiceEngine)
    }
  }
  try {
    if (useServerVoice && typeof Audio !== 'undefined') {
      try {
        // A null preparation result sends the segment to browser speech without retrying synthesis.
        const audio = preparedAudio === undefined ? await prepareServerVoice(value, playback.signal) : preparedAudio
        if (playback.signal.aborted) return false
        if (!audio) throw new Error('服务端语音服务暂时不可用。')
        return await playAudioBlob(audio, playback.signal, markStarted, engine)
      } catch (error) {
        if (playback.signal.aborted) return false
        if (error.name === 'NotAllowedError') throw new Error(playbackBlocked)
        if (started || !hasBrowserVoice()) throw new Error('语音播放失败，请检查服务端语音后点「朗读」重试。')
      }
    }
    if (!hasBrowserVoice()) throw new Error('当前浏览器缺少系统朗读功能，请启用服务端语音。')
    return await playBrowserVoice(value, playback.signal, markStarted)
  } finally {
    signal?.removeEventListener('abort', cancel)
    if (activePlayback === playback) activePlayback = undefined
  }
}
