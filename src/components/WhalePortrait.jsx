import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { sampleAction } from '../avatar/actions'
import { mouthShapes, sampleAudioMouth } from '../avatar/lip-sync'
import { createWhaleGirl } from '../avatar/whale-girl'

export default function WhalePortrait({ talking, thinking, playback, facePlayback, reducedMotion, onReady }) {
  const mount = useRef(null)
  const model = useRef(null)
  const weights = useMemo(() => new Float32Array(mouthShapes.length), [])
  const invalidate = useThree(state => state.invalidate)

  useLayoutEffect(() => {
    const parent = mount.current
    const whale = createWhaleGirl()
    parent.add(whale.root)
    model.current = whale
    onReady(true)
    invalidate()
    return () => {
      onReady(false)
      model.current = null
      parent.remove(whale.root)
      whale.dispose()
    }
  }, [onReady, invalidate])

  useLayoutEffect(() => { invalidate() }, [playback, reducedMotion, invalidate])

  useFrame(({ clock }) => {
    const face = !reducedMotion && facePlayback.current
    if (face) sampleAudioMouth(face, weights)
    model.current?.update({
      pose: sampleAction(playback, performance.now(), reducedMotion),
      mouth: face ? weights : null,
      time: clock.elapsedTime, reducedMotion, thinking, talking,
    })
  })

  return <group ref={mount} dispose={null} />
}
