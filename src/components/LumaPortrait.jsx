import { useFrame, useGraph, useLoader, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import { Group, MathUtils } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { sampleAction } from '../avatar/actions'
import { mouthShapes, sampleFaceTrack } from '../avatar/lip-sync'
import { rigNeck } from '../avatar/neck-rig'
import modelUrl from '../assets/luma-upper-body.glb?url'

const armJoints = ['ShoulderLeft', 'ShoulderRight', 'ElbowLeft', 'ElbowRight', 'WristLeft', 'WristRight']
const handSides = ['Left', 'Right']

export default function LumaPortrait({ talking, thinking, playback, facePlayback, reducedMotion, onReady }) {
  const { scene } = useLoader(GLTFLoader, modelUrl)
  const portrait = useMemo(() => {
    const instance = clone(scene)
    const body = instance.getObjectByName('Body')
    const avatar = body.parent
    const torsoPivot = new Group()
    torsoPivot.name = 'TorsoPivot'
    torsoPivot.position.y = -1.94  // Waistband in the model's rest pose.
    avatar.add(torsoPivot)
    torsoPivot.attach(body)
    avatar.attach(instance.getObjectByName('TrousersLeft'))
    avatar.attach(instance.getObjectByName('TrousersRight'))
    rigNeck(instance)
    return instance
  }, [scene])
  const { nodes } = useGraph(portrait)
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
      nodes.Neck.skeleton.dispose()
      nodes.Neck.geometry.dispose()
    }
  }, [onReady, nodes])

  // Reduced-motion mode renders on demand, including the still pose and its reset.
  useLayoutEffect(() => { invalidate() }, [playback, reducedMotion, invalidate])

  useFrame(({ clock }, delta) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const glance = thinking && !reducedMotion
    const pose = sampleAction(playback, performance.now(), reducedMotion)
    const blinkPhase = (time + 1.3) % 4.9
    const blink = reducedMotion ? 0 : MathUtils.smoothstep(1 - Math.abs(blinkPhase - 4.6) / 0.13, 0, 1)
    const ease = reducedMotion ? 1 : 1 - Math.exp(-6 * delta)
    const gestureEase = reducedMotion ? 1 : 1 - Math.exp(-18 * delta)
    const pitch = glance ? -0.045 : talking ? 0.014 * Math.sin(time * 3.4) : 0
    const yaw = glance ? 0.09 : 0.014 * Math.sin(time * 0.7)
    const roll = glance ? -0.03 : 0.007 * Math.sin(time * 0.55)
    const torso = nodes.TorsoPivot.rotation
    torso.z = MathUtils.lerp(torso.z, pose.torsoRoll ?? 0, ease)
    const headEase = playback ? gestureEase : ease
    const neck = nodes.NeckJoint.rotation
    neck.x = MathUtils.lerp(neck.x, pose.neckPitch ?? 0, headEase)
    neck.y = MathUtils.lerp(neck.y, pose.neckYaw ?? 0, headEase)
    neck.z = MathUtils.lerp(neck.z, pose.neckRoll ?? 0, headEase)
    const head = nodes.Head.rotation
    head.x = MathUtils.lerp(head.x, pitch + (pose.headPitch ?? 0), headEase)
    head.y = MathUtils.lerp(head.y, yaw + (pose.headYaw ?? 0), headEase)
    head.z = MathUtils.lerp(head.z, roll + (pose.headRoll ?? 0), headEase)
    portrait.position.y = MathUtils.lerp(portrait.position.y, 0.009 * Math.sin(time * 1.6) + (pose.lift ?? 0), gestureEase)

    for (const name of armJoints) {
      const joint = nodes[name].rotation
      const target = pose[name]
      const swing = typeof target === 'number' ? target : target?.z ?? 0
      // Twist in the joint's local frame before swinging the arm.
      joint.set(
        MathUtils.lerp(joint.x, target?.x ?? 0, gestureEase),
        MathUtils.lerp(joint.y, target?.y ?? 0, gestureEase),
        MathUtils.lerp(joint.z, swing, gestureEase),
        'ZXY',
      )
    }
    for (const side of handSides) {
      const hand = nodes[`Hand${side}`]
      const palm = hand.morphTargetDictionary.OpenPalm
      const amount = pose[`openPalm${side}`] ?? 0
      hand.morphTargetInfluences[palm] = MathUtils.lerp(hand.morphTargetInfluences[palm], amount, gestureEase)
    }

    for (const eye of [nodes.EyeLeft, nodes.EyeRight]) {
      const { Blink, Look } = eye.morphTargetDictionary
      const wink = eye === nodes.EyeRight ? pose.blinkRight ?? 0 : 0
      eye.morphTargetInfluences[Blink] = Math.max(blink, wink)
      eye.morphTargetInfluences[Look] = MathUtils.lerp(eye.morphTargetInfluences[Look], glance ? 1 - blink : 0, ease)
    }

    const aligned = !reducedMotion && facePlayback.current
    const opening = talking && !aligned && !reducedMotion ? Math.abs(Math.sin(time * 9.6) * Math.cos(time * 2.1)) : 0
    if (aligned) sampleFaceTrack(aligned.track, aligned.audio.currentTime, faceWeights)
    else faceWeights.fill(0)

    const face = mouthMeshes[0]
    const speak = aligned || reducedMotion ? 0 : MathUtils.damp(face.weights[face.speak], opening, 22, delta)
    for (const { weights, speak: index, shapes } of mouthMeshes) {
      weights[index] = speak
      for (let channel = 0; channel < shapes.length; channel++) weights[shapes[channel]] = faceWeights[channel]
    }
  })

  return <primitive object={portrait} dispose={null} />
}
