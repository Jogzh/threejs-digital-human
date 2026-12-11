import { findSpeechOnset, sampleSpeechActivity, sampleSpeechEnvelope } from '../lib/speech-envelope.js'

export const mouthShapes = [
  'JawOpen', 'MouthClose', 'MouthFunnel', 'MouthPucker', 'MouthStretch',
  'MouthSmile', 'UpperLipRaise', 'LowerLipDrop', 'LipBite',
]

const rest = mouthShapes.map(() => 0)
const pose = weights => mouthShapes.map(name => weights[name] ?? 0)
const closureChannel = mouthShapes.indexOf('MouthClose')
const closed = pose({ MouthClose: 1 })
const release = pose({ JawOpen: 0.13, UpperLipRaise: 0.08, LowerLipDrop: 0.08 })
const consonant = pose({ JawOpen: 0.16, MouthStretch: 0.06 })
const audioMouth = pose({ JawOpen: 0.59, LowerLipDrop: 0.14 })
const stopRelease = Symbol('stop release')
const phones = new Map([
  ['b p m', closed],
  ['f v', pose({ JawOpen: 0.16, LipBite: 0.88, MouthStretch: 0.13 })],
  ['a ɑ ɐ æ', pose({ JawOpen: 0.87, MouthFunnel: 0.12, UpperLipRaise: 0.18, LowerLipDrop: 0.26 })],
  ['ɛ e ê ɜː', pose({ JawOpen: 0.44, MouthStretch: 0.45, UpperLipRaise: 0.22 })],
  ['i ɪ', pose({ JawOpen: 0.2, MouthStretch: 0.78, UpperLipRaise: 0.23 })],
  ['ɨ ɿ ʅ ɯ', pose({ JawOpen: 0.22, MouthStretch: 0.14 })],
  ['ɤ ə ʌ ɚ ɝ əɹ', pose({ JawOpen: 0.34, MouthStretch: 0.09, LowerLipDrop: 0.16 })],
  ['o ɔ ɒ', pose({ JawOpen: 0.44, MouthFunnel: 0.95, MouthPucker: 0.14 })],
  ['u ʊ w', pose({ JawOpen: 0.18, MouthFunnel: 0.26, MouthPucker: 0.91 })],
  ['y ʏ ɥ', pose({ JawOpen: 0.16, MouthFunnel: 0.42, MouthPucker: 0.75 })],
  ['s z ɕ tɕ ʑ', pose({ JawOpen: 0.11, MouthStretch: 0.38, UpperLipRaise: 0.2 })],
  ['ʂ ʃ ʐ ʒ ɹ r ɻ', pose({ JawOpen: 0.17, MouthFunnel: 0.31 })],
  ['n ŋ l', pose({ JawOpen: 0.24, MouthStretch: 0.09 })],
  ['^ $ sil , ， 。 ! ！ ? ？', rest],
].flatMap(([group, weights]) => group.split(' ').map(phone => [phone, weights])))

function mix(from, to, amount) {
  return from.map((value, index) => value + (to[index] - value) * amount)
}

function phonePoses(segments) {
  const poses = []
  let nextSound = rest
  // Stress marks receive time in Piper. Use the following vowel as the target
  // for the transition even when a marked syllable starts with an aspiration.
  const following = segments.map(() => rest)
  for (let index = segments.length - 1; index >= 0; index--) {
    following[index] = nextSound
    const phone = segments[index].phone
    if (phones.has(phone)) nextSound = phones.get(phone)
  }

  for (const [index, { phone, start, end }] of segments.entries()) {
    const previous = poses.at(-1) ?? rest
    let weights = phones.get(phone)
    if (phone === stopRelease || phone === 'ˈ' || phone === 'ˌ' || phone === 'h' || phone === 'ʰ') {
      weights = mix(previous === closed ? release : previous, following[index], 0.48)
    } else if (phone === 'j') {
      weights = mix(phones.get('i'), following[index], 0.65)
    } else if (phone === 'i' && segments[index + 1]?.phone === '.') {
      // eSpeak writes the apical vowels in shi/zi/si as i followed by a dot.
      weights = phones.get('ɨ')
    } else if (/^[1-5ɜːˑ.˥˦˧˨˩-]$/u.test(phone)) {
      weights = previous
    } else if (phone === ' ') {
      weights = end - start >= 0.075 ? rest : mix(previous === closed ? release : previous, rest, 0.52)
    }
    poses.push(weights ?? consonant)
  }
  return poses
}

export function createFaceTrack(phonemes) {
  if (!Array.isArray(phonemes) || !phonemes.length) return null
  let start = 0
  const segments = []
  for (const entry of phonemes) {
    if (!Array.isArray(entry)) return null
    const [end, phone, burst] = entry
    if (!Number.isFinite(end) || end <= start || typeof phone !== 'string') return null
    const previous = segments.at(-1)
    if (previous && phones.get(phone) === closed) {
      // Anticipate labial closure, particularly when the model's stop is very short.
      start -= Math.min(0.024, (previous.end - previous.start) * 0.5)
      previous.end = start
    }
    if ((phone === 'p' || phone === 'b') && Number.isFinite(burst) && burst > start && burst < end) {
      segments.push({ start, end: burst, phone })
      segments.push({ start: burst, end, phone: stopRelease })
    } else {
      segments.push({ start, end, phone })
    }
    start = end
  }
  const poses = phonePoses(segments)
  const times = [0]
  const weights = [...rest]
  for (const [index, { start, end, phone }] of segments.entries()) {
    const duration = end - start
    const current = poses[index]
    const entryTime = current === closed ? 0.007 : phone === stopRelease ? 0.01 : 0.022
    const entering = Math.min(duration * 0.36, entryTime)
    const leaving = Math.min(duration * 0.36, current === closed ? 0.006 : poses[index + 1] === closed ? 0.04 : 0.022)
    times.push(start + entering, end - leaving)
    weights.push(...current, ...current)
  }
  times.push(start)
  weights.push(...rest)
  return { times, weights: new Float32Array(weights) }
}

export function createWordFaceTrack(words, envelope) {
  if (!Array.isArray(words) || !words.length) return null
  const phonemes = []
  let cursor = 0
  for (const word of words) {
    const { start, end, phones: pronunciation } = word ?? {}
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end <= cursor) continue
    if (!Array.isArray(pronunciation) || pronunciation.some(entry => !Array.isArray(entry) ||
      typeof entry[0] !== 'string' || !Number.isFinite(entry[1]) || entry[1] <= 0)) return null
    let first = Math.max(start, cursor)
    if (envelope && (!cursor || first - cursor >= 0.1)) {
      // Edge's first word after a pause can include a quiet lead-in.
      const onset = findSpeechOnset(envelope, first, end - 0.035)
      const firstPhone = pronunciation[0]?.[0]
      const lead = firstPhone === 'p' || firstPhone === 'm' ? 0.037 : 0.018
      first = Math.max(first, onset - lead)
    }
    if (first > cursor) phonemes.push([first, first - cursor >= 0.075 ? 'sil' : ' '])

    const total = pronunciation.reduce((sum, [, weight]) => sum + weight, 0)
    let elapsed = 0
    for (const [index, [phone, weight]] of pronunciation.entries()) {
      elapsed += weight
      const boundary = index === pronunciation.length - 1 ? end : first + (end - first) * elapsed / total
      phonemes.push([boundary, phone])
    }
    if (!pronunciation.length) phonemes.push([end, 'sil'])
    cursor = end
  }
  return createFaceTrack(phonemes)
}

export function sampleAudioMouth({ audio, track, envelope }, out) {
  const time = audio.currentTime
  if (track) {
    sampleFaceTrack(track, time, out)
    if (!envelope) return
    const activity = sampleSpeechActivity(envelope, time)
    for (let channel = 0; channel < out.length; channel++) {
      if (channel !== closureChannel) out[channel] *= activity
    }
  } else {
    const opening = sampleSpeechEnvelope(envelope, time)
    for (let channel = 0; channel < out.length; channel++) out[channel] = audioMouth[channel] * opening
  }
}

export function sampleFaceTrack(track, time, out) {
  const { times, weights } = track
  let low = 0
  let high = times.length - 1
  while (high - low > 1) {
    const mid = (low + high) >>> 1
    if (times[mid] <= time) low = mid
    else high = mid
  }
  const fraction = Math.max(0, Math.min(1, (time - times[low]) / (times[high] - times[low])))
  const blend = fraction * fraction * (3 - 2 * fraction)
  for (let channel = 0; channel < out.length; channel++) {
    const from = weights[low * out.length + channel]
    const to = weights[high * out.length + channel]
    out[channel] = from + (to - from) * blend
  }
}
