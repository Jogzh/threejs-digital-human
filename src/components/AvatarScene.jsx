import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MathUtils } from 'three'
import '../avatar.css'

const LumaPortrait = lazy(() => import('./LumaPortrait'))
const WhalePortrait = lazy(() => import('./WhalePortrait'))

let webGLAvailable
function supportsWebGL() {
  if (webGLAvailable !== undefined) return webGLAvailable
  try {
    const probe = document.createElement('canvas').getContext('webgl2')
    webGLAvailable = Boolean(probe)
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webGLAvailable = false
  }
  return webGLAvailable
}

class PortraitBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? null : this.props.children }
}

function Studio({ character, yaw, pointer, talking, thinking, playback, closeUp, facePlayback, reducedMotion, onReady, onContextLost }) {
  const turntable = useRef(null)
  const gaze = useRef({ x: 0, y: 0 })
  const { camera, gl, size, invalidate } = useThree()
  const whale = character.id === 'whale'
  const Portrait = whale ? WhalePortrait : LumaPortrait
  const frame = closeUp ? character.closeUp : character.framing
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const height = Math.max(frame.height, frame.width / Math.max(0.01, aspect))
    const centerY = frame.centerY ?? height / 2 + frame.bottom
    camera.zoom = size.height / height
    camera.position.set(0, centerY, 7)
    camera.lookAt(0, centerY, 0)
    camera.updateProjectionMatrix()
    if (whale) {
      // Project the shoe contact plane into the same CSS pixels as the canvas.
      gl.domElement.style.setProperty('--floor-y', `${size.height / 2 + centerY * camera.zoom}px`)
      gl.domElement.style.setProperty('--shadow-radius', `${0.86 * camera.zoom}px`)
    }
    invalidate()
  }, [camera, gl, size.width, size.height, frame, whale, invalidate])
  useEffect(() => {
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', onContextLost)
    return () => canvas.removeEventListener('webglcontextlost', onContextLost)
  }, [gl, onContextLost])
  useFrame((_, delta) => {
    const rotation = turntable.current.rotation
    rotation.y = reducedMotion ? yaw.current : MathUtils.damp(rotation.y, yaw.current, 15, delta)
    const tracking = thinking || playback ? 0 : MathUtils.smoothstep(Math.cos(rotation.y), 0.26, 0.94)
    const focus = gaze.current
    focus.x = reducedMotion ? 0 : MathUtils.damp(focus.x, tracking * pointer.current.x, 9, delta)
    focus.y = reducedMotion ? 0 : MathUtils.damp(focus.y, tracking * pointer.current.y, 9, delta)
  }, -1)
  return (
    <>
      <hemisphereLight color="#fffdfb" groundColor={whale ? '#e9e0e4' : '#f5eff1'} intensity={whale ? 1.75 : 2.82} />
      <directionalLight position={[-3, 4.5, 6]} intensity={whale ? 1.55 : 0.54} color="#fffaf5" />
      <directionalLight position={[3, 2, -3]} intensity={whale ? 0.9 : 0.48} color="#efeaff" />
      <group ref={turntable} rotation-y={character.restYaw ?? 0}>
        <Suspense fallback={null}>
          <Portrait talking={talking} thinking={thinking} playback={playback} gaze={gaze.current}
            facePlayback={facePlayback} reducedMotion={reducedMotion} onReady={onReady} />
        </Suspense>
      </group>
    </>
  )
}

export default function AvatarScene({ character, talking = false, thinking = false, playback, closeUp, facePlayback, ready, onReady }) {
  const [available, setAvailable] = useState(supportsWebGL)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible, setVisible] = useState(true)
  const viewport = useRef(null)
  const drag = useRef(null)
  const pointer = useRef({ x: 0, y: 0 })
  const yaw = useRef(character.restYaw ?? 0)
  const invalidate = useRef(null)
  const whale = character.id === 'whale'

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(viewport.current)
    return () => {
      query.removeEventListener('change', update)
      observer.disconnect()
    }
  }, [])

  function turn(angle) {
    clearGaze()
    yaw.current = whale ? angle : MathUtils.clamp(angle, -0.55, 0.55)
    invalidate.current?.()
  }
  function clearGaze() {
    pointer.current.x = 0
    pointer.current.y = 0
  }
  function startDrag(event) {
    if (!available || !event.isPrimary || event.button !== 0) return
    clearGaze()
    drag.current = { x: event.clientX, angle: yaw.current }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function movePointer(event) {
    if (!event.isPrimary) return
    if (drag.current) {
      turn(drag.current.angle + (event.clientX - drag.current.x) * (whale ? 0.012 : 0.0045))
    } else if (available && !reducedMotion && event.pointerType === 'mouse') {
      const rect = event.currentTarget.getBoundingClientRect()
      pointer.current.x = 2 * (event.clientX - rect.left) / rect.width - 1
      pointer.current.y = 1 - 2 * (event.clientY - rect.top) / rect.height
    }
  }
  function keyboardTurn(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return
    event.preventDefault()
    turn(event.key === 'Home' ? character.restYaw ?? 0 : yaw.current + (event.key === 'ArrowRight' ? 0.16 : -0.16))
  }

  return (
    <div className="avatar-viewport" ref={viewport} data-static={!available || undefined} data-close-up={closeUp || undefined}
      role={available ? 'group' : 'img'} aria-label={available
        ? `${character.name}的 3D ${closeUp ? '面部近景' : character.view}，可拖动或用左右方向键旋转`
        : `${character.name}的${character.view}，${character.description}`}
      tabIndex={available ? 0 : undefined} onPointerDown={startDrag} onPointerMove={movePointer} onPointerLeave={clearGaze}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onLostPointerCapture={() => { drag.current = null }} onKeyDown={keyboardTurn}>
      {(!available || !ready) && (
        <div aria-hidden="true" className="avatar-poster" style={{ backgroundImage: `url("${character.poster}")` }}>
          {!available && <span className="avatar-static-indicator">静态肖像</span>}
        </div>
      )}
      {available && (
        <PortraitBoundary onFailure={() => setAvailable(false)}>
          <Canvas className="avatar-render" aria-hidden="true" orthographic flat
            camera={{ position: [0, 0, 7], near: 0.1, far: 20 }} dpr={[1, 3]}
            gl={{ antialias: !whale, alpha: true, powerPreference: 'low-power' }}
            frameloop={reducedMotion || !visible ? 'demand' : 'always'}
            onCreated={(state) => { invalidate.current = state.invalidate }}>
            <Studio character={character} yaw={yaw} pointer={pointer} thinking={thinking} talking={talking} playback={playback} closeUp={closeUp}
              facePlayback={facePlayback} reducedMotion={reducedMotion} onReady={onReady} onContextLost={() => setAvailable(false)} />
          </Canvas>
        </PortraitBoundary>
      )}
    </div>
  )
}
