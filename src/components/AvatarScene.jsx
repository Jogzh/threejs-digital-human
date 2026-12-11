import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MathUtils } from 'three'
import LumaPortrait from './LumaPortrait'
import '../avatar.css'
import portraitFallback from '../assets/luma-portrait.webp'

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

function Studio({ yaw, talking, thinking, playback, closeUp, facePlayback, reducedMotion, onReady, onContextLost }) {
  const turntable = useRef(null)
  const { camera, gl, size, invalidate } = useThree()
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    // Luma's outstretched hands span up to 5.53 units during a gesture.
    const width = closeUp ? 2.25 : 5.8
    const height = Math.max(closeUp ? 2.52 : 4.93, width / Math.max(0.01, aspect))
    const centerY = closeUp ? 1.01 : height / 2 - 2.56
    camera.zoom = size.height / height
    camera.position.set(0, centerY, 7)
    camera.lookAt(0, centerY, 0)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size.width, size.height, closeUp, invalidate])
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
      <hemisphereLight color="#fffdfb" groundColor="#f5eff1" intensity={2.82} />
      <directionalLight position={[-3, 4.5, 6]} intensity={0.54} color="#fffaf5" />
      <directionalLight position={[3, 2, -3]} intensity={0.48} color="#efeaff" />
      <group ref={turntable}>
        <Suspense fallback={null}>
          <LumaPortrait talking={talking} thinking={thinking} playback={playback}
            facePlayback={facePlayback} reducedMotion={reducedMotion} onReady={onReady} />
        </Suspense>
      </group>
    </>
  )
}

export default function AvatarScene({ talking = false, thinking = false, playback, closeUp, facePlayback, ready, onReady }) {
  const [available, setAvailable] = useState(supportsWebGL)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible, setVisible] = useState(true)
  const viewport = useRef(null)
  const drag = useRef(null)
  const yaw = useRef(0)
  const invalidate = useRef(null)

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
    yaw.current = MathUtils.clamp(angle, -0.55, 0.55)
    invalidate.current?.()
  }
  function startDrag(event) {
    if (!available || !event.isPrimary || event.button !== 0) return
    drag.current = { x: event.clientX, angle: yaw.current }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function moveDrag(event) {
    if (drag.current && event.isPrimary) turn(drag.current.angle + (event.clientX - drag.current.x) * 0.0045)
  }
  function keyboardTurn(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return
    event.preventDefault()
    turn(event.key === 'Home' ? 0 : yaw.current + (event.key === 'ArrowRight' ? 0.16 : -0.16))
  }

  return (
    <div className="avatar-viewport" ref={viewport} data-static={!available || undefined}
      role={available ? 'group' : 'img'} aria-label={available
        ? `Luma 的 3D ${closeUp ? '面部近景' : '半身像'}，可拖动或用左右方向键旋转`
        : 'Luma 的半身像，黑色侧分短发，穿带有淡紫色星球图案的奶白色连帽衫'}
      tabIndex={available ? 0 : undefined} onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onLostPointerCapture={() => { drag.current = null }} onKeyDown={keyboardTurn}>
      {(!available || !ready) && (
        <div aria-hidden="true" className="avatar-poster" style={{ backgroundImage: `url(${portraitFallback})` }}>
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
            <Studio yaw={yaw} thinking={thinking} talking={talking} playback={playback} closeUp={closeUp}
              facePlayback={facePlayback} reducedMotion={reducedMotion} onReady={onReady} onContextLost={() => setAvailable(false)} />
          </Canvas>
        </PortraitBoundary>
      )}
    </div>
  )
}
