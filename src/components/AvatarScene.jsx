import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MathUtils, PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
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

function Studio({ yaw, talking, thinking, reducedMotion, onContextLost }) {
  const turntable = useRef(null)
  const { camera, gl, scene, size, invalidate } = useThree()
  useLayoutEffect(() => {
    // A small local studio environment gives the eyes and headband softbox reflections.
    const room = new RoomEnvironment()
    const baker = new PMREMGenerator(gl)
    const reflection = baker.fromScene(room, 0.045)
    scene.environment = reflection.texture
    scene.environmentIntensity = 0.25
    room.dispose()
    baker.dispose()
    return () => {
      scene.environment = null
      reflection.dispose()
    }
  }, [gl, scene])
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const height = Math.max(3.16, 2.45 / Math.max(0.35, aspect))
    camera.zoom = size.height / height
    camera.position.set(0, 0, 7)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size.width, size.height, invalidate])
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
      <hemisphereLight color="#fff8f3" groundColor="#d3b6bb" intensity={1.2} />
      <directionalLight position={[-2.7, 4.1, 6.5]} color="#fff2e5" intensity={1.92} castShadow
        shadow-mapSize-width={512} shadow-mapSize-height={512} shadow-blurSamples={8}
        shadow-camera-left={-1.9} shadow-camera-right={1.9} shadow-camera-top={2}
        shadow-camera-bottom={-2} shadow-camera-near={0.5} shadow-camera-far={14}
        shadow-bias={-0.00045} shadow-normalBias={0.012} shadow-radius={7} />
      <directionalLight position={[3.6, 1.1, 3.8]} intensity={0.65} color="#f0eaff" />
      <directionalLight position={[2.15, 2.5, -2.4]} intensity={2.4} color="#f5ddff" />
      <group ref={turntable} position={[0, -0.08, 0]}>
        <LumaPortrait talking={talking} thinking={thinking} reducedMotion={reducedMotion} />
      </group>
    </>
  )
}

export default function AvatarScene({ talking = false, thinking = false }) {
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
      role={available ? 'group' : 'img'} aria-label={available ? 'Luma 的 3D 肖像，可拖动或用左右方向键旋转' : 'Luma 的静态肖像，深色卷发，戴着紫色耳机'}
      tabIndex={available ? 0 : undefined} onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onLostPointerCapture={() => { drag.current = null }} onKeyDown={keyboardTurn}>
      {available ? (
        <PortraitBoundary onFailure={() => setAvailable(false)}>
          <Canvas className="avatar-render" aria-hidden="true" orthographic
            camera={{ position: [0, 0, 7], near: 0.1, far: 20 }} dpr={[1, 1.7]} shadows="variance"
            gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
            frameloop={reducedMotion || !visible ? 'demand' : 'always'}
            onCreated={(state) => { invalidate.current = state.invalidate }}>
            <Studio yaw={yaw} thinking={thinking} talking={talking} reducedMotion={reducedMotion} onContextLost={() => setAvailable(false)} />
          </Canvas>
        </PortraitBoundary>
      ) : (
        <div aria-hidden="true" className="avatar-poster" style={{ backgroundImage: `url(${portraitFallback})` }}>
          <span className="avatar-static-indicator">静态肖像</span>
        </div>
      )}
    </div>
  )
}
