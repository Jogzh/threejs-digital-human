import { useFrame, useGraph, useLoader, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import { Group, MathUtils, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { naturalBlink, sampleAction } from '../avatar/actions'
import { mouthShapes, sampleAudioMouth } from '../avatar/lip-sync'
import { rigNeck, rigTorso } from '../avatar/neck-rig'
import modelUrl from '../assets/luma-upper-body.glb?url'

const sides = ['Left', 'Right']
const smileChannel = mouthShapes.indexOf('MouthSmile')
const jawChannel = mouthShapes.indexOf('JawOpen')

function splitGaze(eye) {
  // Luma's authored Look target moves both irises diagonally. Preserve its
  // falloff around the lashes but allow the two directions to move independently.
  eye.geometry = eye.geometry.clone()
  const targets = eye.geometry.morphAttributes.position
  const horizontal = targets[eye.morphTargetDictionary.Look]
  const vertical = horizontal.clone()
  for (let i = 0; i < horizontal.count; i++) {
    vertical.setXYZ(i, 0, horizontal.getY(i), 0)
    horizontal.setY(i, 0)
  }
  eye.morphTargetDictionary.LookUp = targets.length
  targets.push(vertical)
  eye.morphTargetInfluences.push(0)
}

function preparePortrait(scene) {
  const instance = clone(scene)
  rigTorso(instance)
  rigNeck(instance)
  const fringe = new Group()
  fringe.name = 'FringePivot'
  fringe.position.set(0, 1.58, 0.12)
  instance.getObjectByName('Head').add(fringe)
  fringe.attach(instance.getObjectByName('SweptFringe'))
  for (const side of sides) {
    splitGaze(instance.getObjectByName(`Eye${side}`))
    const cord = new Group()
    cord.name = `CordPivot${side}`
    cord.position.set(side === 'Left' ? -0.153 : 0.137, -0.24, 0.42)
    instance.getObjectByName('Body').add(cord)
    cord.attach(instance.getObjectByName(`Drawstring${side}`))
    cord.attach(instance.getObjectByName(`Aglet${side}`))
  }
  return instance
}

function rotate(joint, x, y, z, ease, order = 'YXZ') {
  const angles = joint.rotation
  angles.set(MathUtils.lerp(angles.x, x, ease), MathUtils.lerp(angles.y, y, ease), MathUtils.lerp(angles.z, z, ease), order)
}

function swing(joint, channel, ease, pitch = 0, roll = 0) {
  const angle = typeof channel === 'number' ? channel : channel?.z ?? 0
  rotate(joint, pitch + (channel?.x ?? 0), channel?.y ?? 0, roll + angle, ease, 'ZXY')
}

export default function LumaPortrait({ talking, thinking, playback, gaze, facePlayback, reducedMotion, onReady }) {
  const { scene } = useLoader(GLTFLoader, modelUrl)
  const portrait = useMemo(() => preparePortrait(scene), [scene])
  const { nodes } = useGraph(portrait)
  const chestHeight = useMemo(() => nodes.ChestPivot.position.y, [nodes])
  const trailingHead = useMemo(() => new Vector3(), [nodes])
  const invalidate = useThree(state => state.invalidate)
  const faceWeights = useMemo(() => new Float32Array(mouthShapes.length), [])
  const mouthMeshes = useMemo(() => [nodes.Face, nodes.InnerMouth].map(mesh => ({
    weights: mesh.morphTargetInfluences,
    speak: mesh.morphTargetDictionary.Speak,
    shapes: mouthShapes.map(name => mesh.morphTargetDictionary[name]),
  })), [nodes])

  useLayoutEffect(() => {
    onReady(true)
    return () => {
      onReady(false)
      nodes.SleeveLeft.skeleton.dispose()
      nodes.SleeveRight.skeleton.dispose()
      for (const mesh of [nodes.Neck, nodes.Hoodie, nodes.KangarooPocket]) {
        mesh.skeleton.dispose()
        mesh.geometry.dispose()
      }
      nodes.EyeLeft.geometry.dispose()
      nodes.EyeRight.geometry.dispose()
    }
  }, [onReady, nodes])

  // Reduced-motion mode renders on demand, including the still pose and its reset.
  useLayoutEffect(() => { invalidate() }, [playback, reducedMotion, invalidate])

  useFrame(({ clock }, delta) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const pose = sampleAction(playback, performance.now(), reducedMotion)
    const glance = thinking && !reducedMotion
    const speaking = talking && !reducedMotion
    const face = !reducedMotion && facePlayback.current
    const opening = speaking && !face ? 0.65 * Math.abs(Math.sin(time * 9.6) * Math.cos(time * 2.1)) : 0
    if (face) sampleAudioMouth(face, faceWeights)
    else faceWeights.fill(0)

    const slow = reducedMotion ? 1 : 1 - Math.exp(-10 * delta)
    const follow = reducedMotion ? 1 : 1 - Math.exp(-17 * delta)
    const lead = reducedMotion ? 1 : 1 - Math.exp(-29 * delta)
    const breath = 0.78 * Math.sin(time * 1.59) + 0.22 * Math.sin(time * 2.32)
    const sway = Math.sin(time * 0.74)
    const emphasis = speaking ? 0.5 * Math.sin(time * 3.1) + (face ? faceWeights[jawChannel] : opening) : 0
    const pitch = (pose.torsoPitch ?? 0) + (glance ? -0.019 : 0.022 * emphasis) - 0.009 * breath
    const yaw = (pose.torsoYaw ?? 0) + (glance ? 0.041 : 0.017 * sway)
    const roll = (pose.torsoRoll ?? 0) + (glance ? -0.016 : 0.009 * Math.sin(time * 1.03))

    // The rib cage leads a smaller rotation at the waistband. Only the upper
    // body rises with each breath, leaving the trouser seam in place.
    rotate(nodes.TorsoPivot, 0.37 * pitch, 0.25 * yaw, 0.36 * roll, slow)
    rotate(nodes.ChestPivot, 0.63 * pitch, 0.75 * yaw, 0.64 * roll, follow)
    nodes.ChestPivot.position.y = chestHeight + 0.02 * breath
    portrait.position.x = MathUtils.lerp(portrait.position.x, (pose.shiftX ?? 0) + 0.013 * sway, follow)
    portrait.position.y = MathUtils.lerp(portrait.position.y, (pose.lift ?? 0) + (pose.settle ?? 0), follow)
    rotate(nodes.NeckJoint, (pose.neckPitch ?? 0) + 0.012 * emphasis,
      (pose.neckYaw ?? 0) + 0.011 * sway, (pose.neckRoll ?? 0) - 0.005 * breath, follow)
    rotate(nodes.Head,
      (pose.headPitch ?? 0) - 0.06 * gaze.y + (glance ? -0.073 : 0.038 * emphasis + 0.008 * breath),
      (pose.headYaw ?? 0) + 0.12 * gaze.x + (glance ? 0.115 : 0.021 * Math.sin(time * 0.92)),
      (pose.headRoll ?? 0) + (glance ? -0.063 : 0.013 * Math.sin(time * 0.58)), playback ? lead : slow)

    const head = nodes.Head.rotation
    trailingHead.lerp(head, slow)
    nodes.FringePivot.rotation.set(
      0.18 * (trailingHead.x - head.x), 0.12 * (trailingHead.y - head.y), 0.2 * (trailingHead.z - head.z),
    )

    const blink = pose.blink ?? (pose.blinkRight === undefined ? naturalBlink(time) : 0)
    const gazeX = MathUtils.clamp((pose.gazeX ?? 0) + 0.82 * gaze.x + (glance ? 0.93 : -0.16 * sway), -1, 1)
    const gazeY = MathUtils.clamp((pose.gazeY ?? 0) + 0.82 * gaze.y + (glance ? 0.9 : 0.075 * breath), -1, 1)
    for (const side of sides) {
      const sign = side === 'Left' ? -1 : 1
      const hand = nodes[`Hand${side}`]
      const palm = hand.morphTargetDictionary.OpenPalm
      const amount = pose[`openPalm${side}`] ?? 0
      hand.morphTargetInfluences[palm] = MathUtils.lerp(hand.morphTargetInfluences[palm], amount, follow)

      // Relaxed arms hang under gravity while the chest turns. Raised hands
      // follow the authored wave, with the sleeves carried by the shoulder bones.
      const relaxed = 1 - amount
      const counterPitch = (-0.67 * pitch - sign * 0.28 * yaw) * relaxed
      const counterRoll = (-0.58 * roll + sign * 0.014 * breath) * relaxed
      swing(nodes[`Shoulder${side}`], pose[`Shoulder${side}`], follow, counterPitch, counterRoll)
      swing(nodes[`Elbow${side}`], pose[`Elbow${side}`], follow, -0.018 * breath * relaxed)
      swing(nodes[`Wrist${side}`], pose[`Wrist${side}`], follow, 0, -0.19 * counterRoll)
      rotate(nodes[`CordPivot${side}`], -0.73 * Math.max(0, pitch), 0, -0.81 * roll - 0.2 * yaw, slow)

      const eye = nodes[`Eye${side}`]
      const { Blink, Look, LookUp } = eye.morphTargetDictionary
      const weights = eye.morphTargetInfluences
      weights[Blink] = Math.max(blink, pose[`blink${side}`] ?? 0)
      const visible = 1 - weights[Blink]
      weights[Look] = MathUtils.lerp(weights[Look], gazeX * visible, lead)
      weights[LookUp] = MathUtils.lerp(weights[LookUp], gazeY * visible, lead)
    }

    const mouth = mouthMeshes[0]
    if (!face && !speaking) {
      const smileWeight = mouth.weights[mouth.shapes[smileChannel]]
      faceWeights[smileChannel] = MathUtils.lerp(smileWeight, pose.smile ?? 0, follow)
      faceWeights[jawChannel] = 0.45 * (pose.joy ?? 0)
    }
    const speak = face || reducedMotion ? 0 : MathUtils.damp(mouth.weights[mouth.speak], opening, 22, delta)
    for (const { weights, speak: index, shapes } of mouthMeshes) {
      weights[index] = speak
      for (let channel = 0; channel < shapes.length; channel++) weights[shapes[channel]] = faceWeights[channel]
    }
  })

  return <primitive object={portrait} dispose={null} />
}
