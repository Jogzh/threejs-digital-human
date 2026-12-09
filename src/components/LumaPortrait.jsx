import { useFrame, useGraph, useLoader, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import { MathUtils } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { sampleAction } from '../avatar/actions'
import modelUrl from '../assets/luma-upper-body.glb?url'

const armJoints = ['ShoulderLeft', 'ShoulderRight', 'ElbowLeft', 'ElbowRight', 'WristLeft', 'WristRight']
const handSides = ['Left', 'Right']

export default function LumaPortrait({ talking, thinking, playback, reducedMotion, onReady }) {
  const { scene } = useLoader(GLTFLoader, modelUrl)
  const portrait = useMemo(() => clone(scene), [scene])
  const { nodes } = useGraph(portrait)
  const invalidate = useThree(state => state.invalidate)

  useLayoutEffect(() => {
    onReady(true)
    return () => {
      onReady(false)
      nodes.SleeveLeft.skeleton.dispose()
      nodes.SleeveRight.skeleton.dispose()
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
    const head = nodes.Head.rotation
    const headEase = playback ? gestureEase : ease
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

    const opening = talking && !reducedMotion ? Math.abs(Math.sin(time * 9.6) * Math.cos(time * 2.1)) : 0
    const lips = nodes.Face.morphTargetInfluences
    const speak = nodes.Face.morphTargetDictionary.Speak
    lips[speak] = reducedMotion ? 0 : MathUtils.damp(lips[speak], opening, 22, delta)
    nodes.InnerMouth.morphTargetInfluences[nodes.InnerMouth.morphTargetDictionary.Speak] = lips[speak]
  })

  return <primitive object={portrait} dispose={null} />
}
