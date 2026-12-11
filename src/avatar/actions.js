import { ArrowDownUp, Eye, Hand, MoveHorizontal, PartyPopper } from 'lucide-react'

// Arm channels use local joint angles in radians. A number rotates around Z.
const neutralPose = {}
const turn = 2 * Math.PI

function raiseAndHold(progress) {
  const ramp = Math.min(1, progress / 0.23, (1 - progress) / 0.28)
  return (1 - Math.cos(Math.PI * ramp)) / 2
}

export const avatarActions = [
  {
    id: 'greet', label: '打招呼', icon: Hand, duration: 2.6,
    phrases: ['你好', '您好', '嗨', 'hello', 'hi', '打个招呼', '挥手', '挥挥手'],
    pose(progress) {
      const raised = raiseAndHold(progress)
      const phase = Math.max(0, Math.min(1, (progress - 0.23) / 0.49))
      const wave = Math.sin(phase * turn * 2) * Math.sin(phase * Math.PI)
      return {
        ShoulderRight: { x: -0.28 * raised, y: -0.14 * raised, z: 0.84 * raised },
        ElbowRight: (1.99 + 0.12 * wave) * raised,
        WristRight: { y: 1.28 * raised, z: (0.05 + 0.31 * wave) * raised },
        openPalmRight: raised,
        headRoll: 0.07 * raised,
      }
    },
  },
  {
    id: 'nod', label: '点头', icon: ArrowDownUp, duration: 1.5, stillAt: 0.25,
    phrases: ['点点头', '点个头', '点一下头'],
    pose(progress) {
      const nod = (0.32 - 0.68 * Math.cos(progress * turn * 2)) * raiseAndHold(progress)
      return { neckPitch: 0.18 * nod, headPitch: 0.24 * nod }
    },
  },
  {
    id: 'shake', label: '摇头', icon: MoveHorizontal, duration: 1.6, stillAt: 0.375,
    phrases: ['摇摇头', '摇个头', '摇一下头'],
    pose(progress) {
      const swing = Math.sin(progress * turn * 2) * raiseAndHold(progress)
      return {
        torsoRoll: -0.085 * swing,
        neckYaw: 0.06 * swing, neckRoll: -0.04 * swing,
        headYaw: 0.29 * swing, headRoll: 0.06 * swing,
      }
    },
  },
  {
    id: 'cheer', label: '欢呼', icon: PartyPopper, duration: 2.1,
    phrases: ['欢呼一下', '庆祝一下'],
    pose(progress) {
      const raised = raiseAndHold(progress)
      const bounce = (1 - Math.cos(progress * turn * 2)) / 2
      const palm = 0.9 * raised
      return {
        ShoulderLeft: -1.68 * raised, ShoulderRight: 1.68 * raised,
        ElbowLeft: -0.87 * raised, ElbowRight: 0.87 * raised,
        WristLeft: { y: -1.22 * raised }, WristRight: { y: 1.22 * raised },
        openPalmLeft: palm, openPalmRight: palm,
        lift: (0.04 + 0.09 * bounce) * raised,
        headPitch: -0.08 * raised,
      }
    },
  },
  {
    id: 'wink', label: '眨眨眼', icon: Eye, duration: 0.95,
    phrases: ['眨眼', '眨个眼'],
    pose(progress) {
      const closed = Math.sin(Math.PI * progress) ** 3
      return { blinkRight: closed, headRoll: -0.09 * closed }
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
  const { action, startedAt } = playback
  const progress = (now - startedAt) / (action.duration * 1000)
  if (progress < 0 || progress >= 1) return neutralPose
  return action.pose(reducedMotion ? action.stillAt ?? 0.5 : progress)
}
