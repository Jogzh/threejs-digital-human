import { useFrame, useGraph, useLoader } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import { MathUtils } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelUrl from '../assets/luma-upper-body.glb?url'

export default function LumaPortrait({ talking, thinking, reducedMotion, onReady }) {
  const { scene } = useLoader(GLTFLoader, modelUrl)
  const portrait = useMemo(() => scene.clone(true), [scene])
  const { nodes } = useGraph(portrait)

  useLayoutEffect(() => { onReady(true) }, [onReady])

  useFrame(({ clock }, delta) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const glance = thinking && !reducedMotion
    const blinkPhase = (time + 1.3) % 4.9
    const blink = reducedMotion ? 0 : MathUtils.smoothstep(1 - Math.abs(blinkPhase - 4.6) / 0.13, 0, 1)
    const ease = reducedMotion ? 1 : 1 - Math.exp(-6 * delta)
    const head = nodes.Head.rotation
    head.x = MathUtils.lerp(head.x, glance ? -0.045 : talking ? 0.014 * Math.sin(time * 3.4) : 0, ease)
    head.y = MathUtils.lerp(head.y, glance ? 0.09 : 0.014 * Math.sin(time * 0.7), ease)
    head.z = MathUtils.lerp(head.z, glance ? -0.03 : 0.007 * Math.sin(time * 0.55), ease)
    portrait.position.y = 0.009 * Math.sin(time * 1.6)

    for (const eye of [nodes.EyeLeft, nodes.EyeRight]) {
      const { Blink, Look } = eye.morphTargetDictionary
      eye.morphTargetInfluences[Blink] = blink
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
