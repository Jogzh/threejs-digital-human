import { memo, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import { faceSurface, faceZ, hairCap, hoodCollar, mouthSurface, sculptedStroke, sweaterSurface } from './portraitGeometry'

function Oval({ position, scale, rotation, color, roughness = 0.72 }) {
  return (
    <mesh position={position} scale={scale} rotation={rotation} castShadow receiveShadow>
      <sphereGeometry args={[1, 32, 24]} />
      <meshStandardMaterial color={color} roughness={roughness} />
    </mesh>
  )
}

function Stroke({ path, width, depth, color, taper }) {
  const geometry = useMemo(() => sculptedStroke(path, width, depth, taper), [path, width, depth, taper])
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.73} />
    </mesh>
  )
}

const curls = [
  { color: '#3b3038', width: 0.16, depth: 0.13, path: [[0.14, 0.94, 0.12], [-0.26, 0.97, 0.26], [-0.57, 0.79, 0.38], [-0.72, 0.56, 0.32], [-0.76, 0.31, 0.22], [-0.7, 0.09, 0.24]] },
  { color: '#44363b', width: 0.17, depth: 0.135, path: [[0.26, 0.89, 0.21], [0.02, 0.96, 0.34], [-0.33, 0.85, 0.48], [-0.48, 0.7, 0.51], [-0.66, 0.6, 0.39], [-0.71, 0.4, 0.33]] },
  { color: '#3c2f34', width: 0.165, depth: 0.155, path: [[0.32, 0.81, 0.32], [0.14, 0.89, 0.46], [-0.13, 0.78, 0.58], [-0.34, 0.62, 0.62], [-0.52, 0.55, 0.52], [-0.62, 0.42, 0.43]] },
  { color: '#463338', width: 0.14, depth: 0.12, path: [[0.31, 0.82, 0.34], [0.23, 0.77, 0.52], [0.06, 0.64, 0.645], [-0.15, 0.52, 0.68], [-0.34, 0.44, 0.63], [-0.45, 0.48, 0.55]] },
  { color: '#423439', width: 0.19, depth: 0.13, path: [[0.14, 0.89, 0.24], [0.38, 0.92, 0.33], [0.58, 0.77, 0.43], [0.69, 0.59, 0.36], [0.75, 0.39, 0.26], [0.7, 0.16, 0.26]] },
  { color: '#49393d', width: 0.135, depth: 0.12, path: [[0.2, 0.86, 0.37], [0.31, 0.77, 0.51], [0.42, 0.62, 0.58], [0.56, 0.54, 0.52], [0.66, 0.5, 0.39], [0.68, 0.39, 0.35]] },
]

const Hair = memo(function Hair() {
  const cap = useMemo(hairCap, [])
  return (
    <group>
      <mesh geometry={cap} castShadow receiveShadow><meshStandardMaterial color="#342c38" roughness={0.78} /></mesh>
      {curls.map((curl, index) => <Stroke key={index} {...curl} />)}
    </group>
  )
})

function bandPath(width, height) {
  return Array.from({ length: 13 }, (_, i) => {
    const angle = (i / 12 - 0.5) * Math.PI
    return [width * Math.sin(angle), height * Math.cos(angle) + 0.02, -0.068 - 0.07 * Math.cos(angle)]
  })
}

const Headphones = memo(function Headphones() {
  return (
    <group>
      <Stroke path={bandPath(0.899, 1.058)} width={0.071} depth={0.144} taper={0.02} color="#665288" />
      <Stroke path={bandPath(0.943, 1.105)} width={0.063} depth={0.147} taper={0.02} color="#8056c7" />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.826, 0.022, -0.012]} rotation={[0.01, -side * 0.35, side * 0.055]}>
          <Oval position={[side * 0.002, 0, 0]} scale={[0.15, 0.298, 0.245]} color="#574a6f" />
          <Oval position={[side * 0.095, 0.004, 0]} scale={[0.128, 0.298, 0.242]} color="#784cc5" />
          <Oval position={[side * 0.156, 0.008, 0.013]} scale={[0.1, 0.251, 0.206]} color="#a38be5" />
          {[-1, 0, 1].map((i) => (
            <Oval key={i} position={[side * 0.255, 0.013, 0.012 + 0.035 * i]} scale={[0.006, i === 0 ? 0.054 : 0.032, 0.008]} color="#eee5ff" />
          ))}
        </group>
      ))}
    </group>
  )
})

function eyeOnFace(x, y, lift = 0.012) {
  return [x, y, faceZ(x, y) + lift]
}

const eyeX = 0.284
const eyeY = 0.08
const EyeDetails = memo(function EyeDetails({ side, gaze }) {
  return (
    <>
      <Oval position={[0, 0, 0]} scale={[0.159, 0.112, 0.067]} color="#fff6eb" roughness={0.4} />
      <group ref={gaze}>
        <Oval position={[-side * 0.005, 0.003, 0.057]} scale={[0.095, 0.099, 0.023]} color="#382d35" roughness={0.4} />
        <Oval position={[-side * 0.005, -0.005, 0.072]} scale={[0.078, 0.079, 0.014]} color="#725047" roughness={0.4} />
        <Oval position={[-side * 0.005, 0.006, 0.082]} scale={[0.05, 0.061, 0.009]} color="#251e29" roughness={0.3} />
        <Oval position={[-0.024, 0.037, 0.091]} scale={[0.021, 0.022, 0.005]} color="#fffbf4" />
        <Oval position={[0.025, -0.026, 0.09]} scale={[0.007, 0.008, 0.003]} color="#e4bd9e" />
      </group>
      <Stroke
        path={[[-0.15 * side, 0.007, 0.022], [-0.103 * side, 0.079, 0.044], [0, 0.108, 0.051], [0.108 * side, 0.084, 0.035], [0.168 * side, 0.029, 0]]}
        width={0.015} depth={0.008} color="#52383b" />
    </>
  )
})

function Eye({ side, thinking, reducedMotion }) {
  const lid = useRef(null)
  const gaze = useRef(null)
  const brow = useRef(null)
  const browPath = useMemo(() => [
    eyeOnFace(side * 0.126, 0.258), eyeOnFace(side * 0.218, 0.309), eyeOnFace(side * 0.316, 0.324),
    eyeOnFace(side * 0.401, 0.303), eyeOnFace(side * 0.457, 0.264),
  ], [side])
  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime
    const blinkTime = (time + 1.8) % 4.8
    const blink = reducedMotion ? 0 : Math.max(0, 1 - Math.abs(blinkTime - 4.44) / 0.115)
    lid.current.scale.y = 1 - 0.96 * MathUtils.smoothstep(blink, 0, 1)
    const lookX = thinking ? 0.031 : 0.007 * Math.sin(time * 0.58)
    const lookY = thinking ? 0.024 : 0.003 * Math.cos(time * 0.44)
    gaze.current.position.x = MathUtils.damp(gaze.current.position.x, reducedMotion ? 0 : lookX, 4, delta)
    gaze.current.position.y = MathUtils.damp(gaze.current.position.y, reducedMotion ? 0 : lookY, 4, delta)
    brow.current.position.y = MathUtils.damp(brow.current.position.y, !reducedMotion && thinking && side === 1 ? 0.035 : 0, 5, delta)
  })
  return (
    <group>
      <group ref={brow}><Stroke path={browPath} width={0.03} depth={0.019} color="#48343b" /></group>
      <group position={eyeOnFace(side * eyeX, eyeY, 0.003)} rotation={[-0.028, side * 0.31, side * 0.045]}>
        <group ref={lid}><EyeDetails side={side} gaze={gaze} /></group>
      </group>
    </group>
  )
}

const Freckles = memo(function Freckles() {
  const dots = [[0.34, -0.113, 0.009], [0.405, -0.124, 0.012], [0.446, -0.088, 0.009], [0.478, -0.127, 0.008]]
  return [-1, 1].map((side) => dots.map(([x, y, size], i) => {
    const shiftedY = y + (side === 1 && i % 2 === 0 ? 0.011 : 0)
    return <Oval key={`${side}-${i}`} position={eyeOnFace(side * x, shiftedY, 0.003)} rotation={[0.08, side * 0.48, 0]} scale={[size, size * 0.79, 0.003]} color="#bc7c6c" />
  }))
})

const Clothes = memo(function Clothes() {
  const sweater = useMemo(sweaterSurface, [])
  const hood = useMemo(hoodCollar, [])
  return (
    <group rotation={[0, -0.085, -0.018]}>
      <mesh geometry={sweater} castShadow receiveShadow><meshStandardMaterial color="#f8eedc" roughness={0.9} /></mesh>
      <mesh geometry={hood} castShadow receiveShadow><meshStandardMaterial color="#b6a0d4" roughness={0.86} /></mesh>
      <Oval position={[0, -0.734, -0.02]} scale={[0.208, 0.352, 0.201]} color="#d3997d" />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Stroke path={[[side * 0.515, -0.858, -0.235], [side * 0.525, -0.848, 0], [side * 0.392, -0.916, 0.218], [side * 0.234, -0.986, 0.315], [side * 0.07, -1.038, 0.353], [-side * 0.048, -1.037, 0.342]]}
            width={0.073} depth={0.079} taper={0.17} color="#d5c3ef" />
          <Oval position={[side * 0.258, -1.027, 0.381]} scale={[0.034, 0.033, 0.011]} color="#9b85af" />
          <Stroke path={[[side * 0.258, -1.029, 0.39], [side * 0.251, -1.132, 0.411], [side * 0.27, -1.282, 0.434], [side * 0.265, -1.358 + side * 0.034, 0.423]]}
            width={0.017} depth={0.015} taper={0.02} color="#faf4e8" />
          <Oval position={[side * 0.265, -1.355 + side * 0.034, 0.427]} scale={[0.019, 0.039, 0.015]} color="#ad92c8" />
          <Stroke path={[[side * 0.495, -0.929, 0.127], [side * 0.684, -1.061, 0.213], [side * 0.824, -1.211, 0.215], [side * 0.961, -1.426, 0.142]]}
            width={0.008} depth={0.008} color="#e1d2c3" />
        </group>
      ))}
      <group position={[0.5, -1.32, 0.368]} rotation={[0.03, 0.27, -0.15]}>
        <Oval position={[0, 0, 0]} scale={[0.112, 0.085, 0.018]} color="#8d70b7" />
        <Oval position={[0, 0.003, 0.013]} scale={[0.1, 0.073, 0.012]} color="#baa2d9" />
        {[0, 1, 2, 3].map((i) => {
          const angle = (Math.PI / 2) * i + 0.4
          return <Oval key={i} position={[0.022 * Math.cos(angle), 0.022 * Math.sin(angle), 0.024]} rotation={[0, 0, angle]} scale={[0.027, 0.016, 0.004]} color="#fff7df" />
        })}
      </group>
    </group>
  )
})

export default function LumaPortrait({ talking, thinking, reducedMotion }) {
  const face = useMemo(faceSurface, [])
  const lips = useMemo(mouthSurface, [])
  const head = useRef(null)
  const body = useRef(null)
  const mouth = useRef(null)
  useFrame(({ clock }, delta) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const nod = talking ? Math.sin(time * 3.1) * 0.018 : 0
    const glance = thinking && !reducedMotion
    body.current.position.y = 0.008 * Math.sin(time * 1.53)
    head.current.rotation.x = MathUtils.damp(head.current.rotation.x, glance ? -0.073 : nod - 0.012, 5, delta)
    head.current.rotation.y = MathUtils.damp(head.current.rotation.y, glance ? 0.13 : -0.175 + 0.02 * Math.sin(time * 0.6), 5, delta)
    head.current.rotation.z = MathUtils.damp(head.current.rotation.z, glance ? -0.048 : 0.014 + 0.008 * Math.sin(time * 0.45), 5, delta)
    const speech = talking && !reducedMotion ? 0.15 + 0.78 * Math.abs(Math.sin(time * 8.7) * Math.cos(time * 2.3)) : 0
    mouth.current.morphTargetInfluences[0] = MathUtils.damp(mouth.current.morphTargetInfluences[0], speech, 20, delta)
  })
  return (
    <group ref={body}>
      <Clothes />
      <group ref={head} position={[0, 0.11, 0]} rotation={[-0.012, -0.175, 0.014]}>
        <mesh geometry={face} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.79} /></mesh>
        <Hair />
        <Headphones />
        <Eye side={-1} thinking={thinking} reducedMotion={reducedMotion} />
        <Eye side={1} thinking={thinking} reducedMotion={reducedMotion} />
        <Freckles />
        <Oval position={[0, -0.132, 0.747]} scale={[0.105, 0.069, 0.089]} color="#eda98e" />
        {[-1, 1].map((side) => (
          <Oval key={side} position={[side * 0.061, -0.16, 0.805]} rotation={[0.55, side * 0.25, side * 0.1]} scale={[0.012, 0.006, 0.006]} color="#c48671" />
        ))}
        <mesh ref={mouth} args={[lips]} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} /></mesh>
      </group>
    </group>
  )
}
