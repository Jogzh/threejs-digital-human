const frameSeconds = 0.01
const sampleRate = 16000

export async function readSpeechEnvelope(audio, signal) {
  if (typeof OfflineAudioContext === 'undefined' || signal.aborted) return null
  // Large clips can still play without decoding a second copy into memory.
  try {
    const blob = typeof audio === 'string' ? await (await fetch(audio, { signal })).blob() : audio
    if (blob.size > 4 * 1024 * 1024 || signal.aborted) return null
    const context = new OfflineAudioContext(1, 1, sampleRate)
    const decoded = await context.decodeAudioData(await blob.arrayBuffer())
    if (signal.aborted) return null
    const samples = decoded.getChannelData(0)
    const frameSize = Math.round(decoded.sampleRate * frameSeconds)
    const levels = new Float32Array(Math.ceil(samples.length / frameSize))
    let peak = 0
    for (let frame = 0; frame < levels.length; frame++) {
      const first = frame * frameSize
      const end = Math.min(first + frameSize, samples.length)
      let energy = 0
      for (let index = first; index < end; index++) energy += samples[index] ** 2
      levels[frame] = Math.sqrt(energy / (end - first))
      peak = Math.max(peak, levels[frame])
    }
    return { levels, peak, threshold: Math.max(0.003, peak * 0.018) }
  } catch {
    return null
  }
}

export function findSpeechOnset({ levels, threshold }, start, end) {
  const first = Math.floor(start / frameSeconds)
  const last = Math.min(levels.length - 1, Math.floor(end / frameSeconds))
  for (let frame = first; frame <= last; frame++) {
    if (levels[frame] >= threshold) return Math.max(start, frame * frameSeconds)
  }
  return start
}

function levelAt({ levels }, time) {
  const frame = Math.max(0, time / frameSeconds - 0.5)
  const left = Math.floor(frame)
  const fraction = frame - left
  return (levels[left] ?? 0) * (1 - fraction) + (levels[left + 1] ?? 0) * fraction
}

export function sampleSpeechEnvelope(envelope, time) {
  const { peak, threshold } = envelope
  return Math.sqrt(Math.max(0, Math.min(1, (levelAt(envelope, time) - threshold) / Math.max(0.015, peak * 0.54))))
}

export function sampleSpeechActivity(envelope, time) {
  const { threshold } = envelope
  // Look past brief quiet consonants so only sustained gaps relax the mouth.
  let strongest = 0
  for (let offset = -3; offset <= 3; offset++) strongest = Math.max(strongest, levelAt(envelope, time + offset * frameSeconds))
  return Math.max(0, Math.min(1, (strongest - threshold) / threshold))
}
