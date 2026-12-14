import { ArrowDownUp, Eye, Hand, MoveHorizontal, PartyPopper } from 'lucide-react'

// Arm channels use local joint angles in radians. A number rotates around Z.
const neutralPose = {}
const turn = 2 * Math.PI

function ease(t) {
  const p = Math.max(0, Math.min(1, t))
  return p * p * (3 - 2 * p)
}

export function naturalBlink(time) {
  const cycle = time % 12.5
  const blink = peak => ease(1 - Math.abs(cycle - peak) / (cycle < peak ? 0.087 : 0.15))
  return Math.max(blink(3.24), blink(7.57), blink(10.66))
}

// Sample the same beats at different times for the eyes, chin, chest and arms.
// Each pair is [fraction of the gesture, amount at that turning point].
function beats(points) {
  return progress => {
    for (let i = 1; i < points.length; i++) {
      const [end, to] = points[i]
      if (progress > end) continue
      const [start, from] = points[i - 1]
      return from + (to - from) * ease((progress - start) / (end - start))
    }
    return points.at(-1)[1]
  }
}

const raiseAndHold = beats([[0, 0], [0.23, 1], [0.72, 1], [1, 0]])
const nod = beats([[0, 0], [0.095, -0.22], [0.26, 1], [0.45, -0.18], [0.61, 0.63], [0.81, -0.06], [0.91, 0]])
const shake = beats([[0.045, 0], [0.19, 0.91], [0.39, -1], [0.58, 0.72], [0.75, -0.38], [0.91, 0]])
const jump = beats([[0, 0], [0.11, -0.33], [0.31, 1], [0.50, -0.27], [0.68, 0.72], [0.85, -0.21], [1, 0]])
const wink = beats([[0.07, 0], [0.31, 1], [0.55, 1], [0.82, 0]])

export const avatarActions = [
  {
    id: 'greet', label: '打招呼', icon: Hand, duration: 2.6,
    phrases: ['你好', '您好', '嗨', 'hello', 'hi', '打个招呼', '挥手', '挥挥手'],
    pose(progress) {
      const raised = raiseAndHold(progress)
      const phase = Math.max(0, Math.min(1, (progress - 0.23) / 0.49))
      const wave = Math.sin(phase * turn * 2) * Math.sin(phase * Math.PI)
      return {
        ShoulderRight: { x: -0.28 * raised, y: -0.14 * raised, z: 0.84 * raised + 0.045 * wave },
        ShoulderLeft: { x: 0.04 * raised, z: -0.07 * raised },
        ElbowRight: (1.99 + 0.12 * wave) * raised,
        WristRight: { y: 1.28 * raised, z: (0.05 + 0.31 * wave) * raised },
        openPalmRight: raised,
        shiftX: -0.05 * raised, torsoYaw: -0.074 * raised, torsoRoll: 0.036 * raised + 0.018 * wave,
        neckYaw: 0.05 * raised, headRoll: 0.064 * raised, headPitch: 0.026 * wave,
        smile: raised, gazeX: 0.18 * raised,
      }
    },
  },
  {
    id: 'nod', label: '点头', icon: ArrowDownUp, duration: 1.54, stillAt: 0.28,
    phrases: ['点点头', '点个头', '点一下头'],
    pose(progress) {
      const chin = nod(progress)
      const chest = nod(progress - 0.052)
      const swing = nod(progress - 0.089)
      return {
        headPitch: 0.172 * chin, neckPitch: 0.101 * nod(progress - 0.022),
        torsoPitch: 0.115 * chest, settle: -0.043 * chest, torsoRoll: -0.012 * chest,
        ShoulderLeft: { x: -0.107 * swing, z: -0.036 * swing },
        ShoulderRight: { x: -0.088 * swing, z: 0.04 * swing },
        gazeY: 0.51 * chin, blink: 0.52 * Math.max(0, nod(progress + 0.027)) ** 4,
        smile: 0.57 * raiseAndHold(progress),
      }
    },
  },
  {
    id: 'shake', label: '摇头', icon: MoveHorizontal, duration: 1.68, stillAt: 0.405,
    phrases: ['摇摇头', '摇个头', '摇一下头'],
    pose(progress) {
      const turnHead = shake(progress)
      const chest = shake(progress - 0.057)
      const swing = shake(progress - 0.088)
      return {
        headYaw: 0.273 * turnHead, neckYaw: 0.096 * shake(progress - 0.025),
        headRoll: 0.044 * turnHead, headPitch: 0.038 * (raiseAndHold(progress) - turnHead ** 2),
        torsoYaw: 0.105 * chest, torsoRoll: -0.042 * chest, shiftX: 0.061 * swing,
        settle: -0.018 * chest ** 2, gazeX: 0.45 * shake(progress + 0.043) - 0.68 * turnHead,
        ShoulderLeft: { x: 0.094 * swing, z: -0.051 * swing },
        ShoulderRight: { x: -0.094 * swing, z: -0.051 * swing },
        ElbowLeft: { x: 0.05 * swing }, ElbowRight: { x: -0.05 * swing },
      }
    },
  },
  {
    id: 'cheer', label: '欢呼', icon: PartyPopper, duration: 2.1, stillAt: 0.32,
    phrases: ['欢呼一下', '庆祝一下'],
    pose(progress) {
      const raised = raiseAndHold(progress)
      const bounce = jump(progress)
      const palm = 0.9 * raised
      const reach = (1.54 + 0.17 * bounce) * raised
      return {
        ShoulderLeft: -reach, ShoulderRight: reach + 0.072 * raised,
        ElbowLeft: -0.87 * raised, ElbowRight: 0.87 * raised,
        WristLeft: { y: -1.22 * raised }, WristRight: { y: 1.22 * raised },
        openPalmLeft: palm, openPalmRight: palm,
        lift: 0.126 * Math.max(0, bounce), settle: 0.14 * Math.min(0, bounce),
        torsoPitch: -0.067 * bounce, neckPitch: -0.04 * bounce, headPitch: -0.055 * raised,
        torsoRoll: 0.025 * Math.sin(turn * progress) * raised, smile: raised,
        joy: raised * (0.53 + 0.47 * bounce), blink: raised * ease((bounce - 0.11) / 0.51),
      }
    },
  },
  {
    id: 'wink', label: '眨眨眼', icon: Eye, duration: 0.95,
    phrases: ['眨眼', '眨个眼'],
    pose(progress) {
      const closed = wink(progress)
      const lean = wink(progress - 0.074)
      return {
        blinkRight: closed, headRoll: -0.116 * closed, neckPitch: 0.035 * closed,
        torsoRoll: -0.044 * lean, torsoPitch: 0.052 * lean, shiftX: 0.04 * lean,
        ShoulderRight: 0.106 * lean, smile: raiseAndHold(progress),
      }
    },
  },
]

export function matchAvatarAction(text, characterId = 'luma') {
  const address = characterId === 'whale'
    ? /^请?(?:鲸鱼娘|蓝色大肥鱼)|(?:鲸鱼娘|蓝色大肥鱼)$/gu
    : /^请?luma|luma$/gu
  const phrase = text.toLowerCase().replace(/[\s，,。.!！?？、]/gu, '')
    .replace(address, '').replace(/^(?:请你?|你?可以|你?能(?:不能)?)/u, '').replace(/[吧呀啊吗]$/u, '')
  return avatarActions.find(action => action.label === phrase || action.phrases.includes(phrase))
}

export function sampleAction(playback, now, reducedMotion) {
  if (!playback) return neutralPose
  const { action, startedAt, from } = playback
  const elapsed = now - startedAt
  const progress = elapsed / (action.duration * 1000)
  if (progress < 0 || progress >= 1) return neutralPose
  if (reducedMotion) return action.pose(action.stillAt ?? 0.5)
  const pose = action.pose(progress)
  // Capture only the interrupted pose, so rapid repeats don't retain a chain of actions.
  if (!from || elapsed >= 180) return pose
  const weight = ease(elapsed / 180)
  const blend = (a = 0, b = 0) => a + (b - a) * weight
  const angles = value => typeof value === 'number' ? { z: value } : value ?? {}
  for (const key of Object.keys({ ...from, ...pose })) {
    if (typeof from[key] === 'object' || typeof pose[key] === 'object') {
      const a = angles(from[key]), b = angles(pose[key])
      pose[key] = { x: blend(a.x, b.x), y: blend(a.y, b.y), z: blend(a.z, b.z) }
    } else pose[key] = blend(from[key], pose[key])
  }
  return pose
}
