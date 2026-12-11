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

function Studio({ character, yaw, talking, thinking, playback, closeUp, facePlayback, reducedMotion, onReady, onContextLost }) {
  const turntable = useRef(null)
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
    invalidate()
  }, [camera, size.width, size.height, frame, invalidate])
  useEffect(() => {
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', onContextLost)
    return () => canvas.removeEventListener('webglcontextlost', onContextLost)
  }, [gl, onContextLost])
  useFrame((_, delta) => {
    turntable.current.rotation.y = reducedMotion ? yaw.current : MathUtils.damp(turntable.current.rotation.y, yaw.current, 15, delta)
  })
  return (
    <>
      <hemisphereLight color="#fffdfb" groundColor={whale ? '#e9e0e4' : '#f5eff1'} intensity={whale ? 1.75 : 2.82} />
      <directionalLight position={[-3, 4.5, 6]} intensity={whale ? 1.55 : 0.54} color="#fffaf5" />
      <directionalLight position={[3, 2, -3]} intensity={whale ? 0.9 : 0.48} color="#efeaff" />
      <group ref={turntable} rotation-y={character.restYaw ?? 0}>
        <Suspense fallback={null}>
          <Portrait talking={talking} thinking={thinking} playback={playback}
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
    yaw.current = whale ? angle : MathUtils.clamp(angle, -0.55, 0.55)
    invalidate.current?.()
  }
  function startDrag(event) {
    if (!available || !event.isPrimary || event.button !== 0) return
    drag.current = { x: event.clientX, angle: yaw.current }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function moveDrag(event) {
    if (drag.current && event.isPrimary) turn(drag.current.angle + (event.clientX - drag.current.x) * (whale ? 0.012 : 0.0045))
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
      tabIndex={available ? 0 : undefined} onPointerDown={startDrag} onPointerMove={moveDrag}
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
            gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
            frameloop={reducedMotion || !visible ? 'demand' : 'always'}
            onCreated={(state) => { invalidate.current = state.invalidate }}>
            <Studio character={character} yaw={yaw} thinking={thinking} talking={talking} playback={playback} closeUp={closeUp}
              facePlayback={facePlayback} reducedMotion={reducedMotion} onReady={onReady} onContextLost={() => setAvailable(false)} />
          </Canvas>
        </PortraitBoundary>
      )}
    </div>
  )
}
