import { createFaceTrack, createWordFaceTrack } from '../avatar/lip-sync'
import { readSpeechEnvelope } from './speech-envelope'

let activePlayback

const playbackBlocked = '浏览器已阻止自动播放，点「朗读」即可重试。'

function hasBrowserVoice() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance)
}

export function canSpeak(useServerVoice = true, characterId = 'luma') {
  return (useServerVoice && typeof Audio !== 'undefined') || (characterId !== 'whale' && hasBrowserVoice())
}

export async function prepareServerVoice(text, signal, characterId = 'luma') {
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, audio/*' },
    body: JSON.stringify({ text, preciseFace: true, characterId }),
    signal,
  })
  const type = response.headers.get('content-type') ?? ''
  if (!response.ok) throw new Error('服务端语音服务暂时不可用。')
  if (type.startsWith('application/json')) {
    const { wav, phonemes, mp3, words } = await response.json()
    if (signal.aborted) return null
    const bytes = Uint8Array.from(atob(wav ?? mp3), character => character.charCodeAt(0))
    const audio = new Blob([bytes], { type: wav ? 'audio/wav' : 'audio/mpeg' })
    const envelope = await readSpeechEnvelope(audio, signal)
    if (signal.aborted) return null
    const phonemeTrack = createFaceTrack(phonemes)
    const track = phonemeTrack ?? createWordFaceTrack(words, envelope)
    const sync = phonemeTrack ? 'phoneme' : track ? 'word' : 'audio'
    return { audio, track, envelope, engine: wav ? 'piper' : 'edge', sync }
  }
  if (type.startsWith('audio/')) {
    const audio = await response.blob()
    if (signal.aborted) return null
    if (audio.size) {
      const envelope = await readSpeechEnvelope(audio, signal)
      return signal.aborted ? null : { audio, envelope, sync: 'audio' }
    }
  }
  throw new Error('服务端语音服务暂时不可用。')
}

async function playClip(clip, signal, onStart, engine) {
  if (signal.aborted) return false
  const audio = new Audio()
  const objectUrl = typeof clip.audio === 'string' ? null : URL.createObjectURL(clip.audio)
  const track = clip.track ?? createFaceTrack(clip.phonemes) ?? createWordFaceTrack(clip.words)
  const face = track || clip.envelope ? { audio, track, envelope: clip.envelope, sync: clip.sync ?? (clip.words ? 'word' : 'phoneme') } : null
  if (face && typeof clip.audio === 'string') {
    // Keep the bundled preview playable immediately on the click that starts it.
    void readSpeechEnvelope(clip.audio, signal).then(envelope => {
      if (!envelope || signal.aborted) return
      face.envelope = envelope
      if (clip.words) face.track = createWordFaceTrack(clip.words, envelope)
    })
  }
  let onAbort
  try {
    audio.src = objectUrl ?? clip.audio
    return await new Promise((resolve, reject) => {
      onAbort = () => {
        audio.pause()
        resolve(false)
      }
      signal.addEventListener('abort', onAbort, { once: true })
      audio.onplaying = () => onStart(clip.engine ?? engine, face)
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
    if (objectUrl) URL.revokeObjectURL(objectUrl)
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
export async function speakText(text, { useServerVoice = true, engine = 'server', characterId = 'luma', signal, onStart, preparedClip } = {}) {
  const value = text?.trim()
  if (!value || signal?.aborted) return false
  activePlayback?.abort()
  const playback = new AbortController()
  activePlayback = playback
  const cancel = () => playback.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  let started = false
  const markStarted = (voiceEngine, facePlayback = null) => {
    if (!playback.signal.aborted && !started) {
      started = true
      onStart?.(voiceEngine, facePlayback)
    }
  }
  try {
    if ((preparedClip || useServerVoice) && typeof Audio !== 'undefined') {
      try {
        // A null result means prefetch already attempted this segment.
        const clip = preparedClip === undefined ? await prepareServerVoice(value, playback.signal, characterId) : preparedClip
        if (playback.signal.aborted) return false
        if (!clip) throw new Error('服务端语音服务暂时不可用。')
        return await playClip(clip, playback.signal, markStarted, engine)
      } catch (error) {
        if (playback.signal.aborted) return false
        if (error.name === 'NotAllowedError') throw new Error(playbackBlocked)
        if (characterId === 'whale') throw new Error('晓伊语音暂时无法播放，请稍后重试。')
        if (started || !hasBrowserVoice()) throw new Error('语音播放失败，请检查服务端语音后点「朗读」重试。')
      }
    }
    if (characterId === 'whale') throw new Error('当前浏览器无法播放晓伊语音。')
    if (!hasBrowserVoice()) throw new Error('当前浏览器缺少系统朗读功能，请启用服务端语音。')
    return await playBrowserVoice(value, playback.signal, markStarted)
  } finally {
    signal?.removeEventListener('abort', cancel)
    if (activePlayback === playback) activePlayback = undefined
  }
}
