export const mouthShapes = [
  'JawOpen', 'MouthClose', 'MouthFunnel', 'MouthPucker', 'MouthStretch',
  'MouthSmile', 'UpperLipRaise', 'LowerLipDrop', 'LipBite',
]

const rest = mouthShapes.map(() => 0)
const pose = weights => mouthShapes.map(name => weights[name] ?? 0)
const closed = pose({ MouthClose: 1 })
const release = pose({ JawOpen: 0.19, UpperLipRaise: 0.1, LowerLipDrop: 0.1 })
const consonant = pose({ JawOpen: 0.18, MouthStretch: 0.08 })
const stopRelease = Symbol('stop release')
const phones = new Map([
  ['b p m', closed],
  ['f v', pose({ JawOpen: 0.15, LipBite: 0.8, MouthStretch: 0.12 })],
  ['a ɑ ɐ æ', pose({ JawOpen: 0.92, UpperLipRaise: 0.26, LowerLipDrop: 0.14 })],
  ['ɛ e ɜː', pose({ JawOpen: 0.53, MouthStretch: 0.48, MouthSmile: 0.18, UpperLipRaise: 0.25 })],
  ['i ɪ j', pose({ JawOpen: 0.26, MouthStretch: 0.82, MouthSmile: 0.24, UpperLipRaise: 0.31 })],
  ['ɨ ɿ ʅ ɯ ɤ ə ʌ ɚ ɝ əɹ', pose({ JawOpen: 0.39, MouthStretch: 0.14, LowerLipDrop: 0.21 })],
  ['o ɔ ɒ', pose({ JawOpen: 0.54, MouthFunnel: 0.94, MouthPucker: 0.14 })],
  ['u ʊ w y ʏ ɥ', pose({ JawOpen: 0.19, MouthFunnel: 0.18, MouthPucker: 0.94 })],
  ['s z ɕ tɕ ʑ', pose({ JawOpen: 0.13, MouthStretch: 0.46, UpperLipRaise: 0.29 })],
  ['ʂ ʃ ʐ ʒ ɹ r ɻ', pose({ JawOpen: 0.21, MouthFunnel: 0.33 })],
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
    } else if (/^[1-5ɜːˑ.˥˦˧˨˩-]$/u.test(phone)) {
      weights = previous
    } else if (phone === ' ') {
      weights = end - start >= 0.11 ? rest : mix(previous === closed ? release : previous, rest, 0.3)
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
