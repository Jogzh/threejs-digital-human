import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, MathUtils, Vector3 } from 'three'

const tau = Math.PI * 2
const skin = new Color('#f4b99c')
const blush = new Color('#ef8189')
const cheeks = new Color()

// Sample a continuous surface in horizontal rings, stitching the seam at the back.
function surface(around, along, sample, wrap = true) {
  const vertices = []
  const colors = []
  const triangles = []
  const stride = wrap ? around : around + 1
  for (let row = 0; row <= along; row++) {
    for (let col = 0; col < stride; col++) {
      const { x, y, z, color } = sample(col / around, row / along)
      vertices.push(x, y, z)
      if (color) colors.push(color.r, color.g, color.b)
      if (row === along || col === around) continue
      const a = row * stride + col
      const b = row * stride + (col + 1) % stride
      triangles.push(a, b, a + stride, b, b + stride, a + stride)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  if (colors.length) geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return geometry
}

function radiusAt(y) {
  const verticalRadius = y < 0 ? 0.73 : 0.89
  const ring = Math.sqrt(Math.max(0.000001, 1 - (y / verticalRadius) ** 2))
  const jaw = 0.84 + 0.16 * MathUtils.smoothstep(y, -0.8, 0)
  return [0.79 * ring * jaw, 0.646 * ring]
}

function softSpot(x, y, width, height) {
  return Math.exp(-((x / width) ** 2 + (y / height) ** 2))
}

function faceDepth(x, y, front, depth) {
  const nose = 0.127 * softSpot(x, y + 0.11, 0.134, 0.105)
  const bridge = 0.058 * softSpot(x, y - 0.004, 0.079, 0.22)
  const cheek = 0.04 * softSpot(Math.abs(x) - 0.38, y + 0.14, 0.18, 0.19)
  const socket = 0.034 * softSpot(Math.abs(x) - 0.28, y - 0.065, 0.18, 0.13)
  return depth * front + Math.max(front, 0) * (nose + bridge + cheek - socket)
}

export function faceZ(x, y) {
  const [width, depth] = radiusAt(y)
  const front = Math.sqrt(Math.max(0, 1 - (x / width) ** 2))
  return faceDepth(x, y, front, depth)
}

export function faceSurface() {
  return surface(96, 72, (u, v) => {
    const latitude = -Math.cos(Math.PI * v)
    const y = (latitude < 0 ? 0.73 : 0.89) * latitude
    const [width, depth] = radiusAt(y)
    const x = width * Math.sin(tau * u)
    const front = Math.cos(tau * u)
    const blushAmount = 0.94 * softSpot(Math.abs(x) - 0.44, y + 0.13, 0.21, 0.17)
    const noseColor = 0.47 * softSpot(x, y + 0.108, 0.12, 0.1)
    cheeks.copy(skin).lerp(blush, Math.max(0, front) * (blushAmount + noseColor))
    return { x, y, z: faceDepth(x, y, front, depth), color: cheeks }
  })
}

export function hairCap() {
  return surface(64, 30, (u, v) => {
    const angle = tau * u
    const front = Math.cos(angle)
    const hairline = 2.04 - 1.1 * MathUtils.smoothstep(front, -0.14, 0.93)
    const lat = (1 - v) * hairline
    return {
      x: 0.833 * Math.sin(angle) * Math.sin(lat),
      y: 0.07 + 0.963 * Math.cos(lat),
      z: -0.06 + 0.723 * front * Math.sin(lat),
    }
  })
}

// A tapered, elliptical clay strand for curls, lashes, brows and stitched seams.
export function sculptedStroke(points, width, depth, taper = 0.6) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
  const center = new Vector3()
  const tangent = new Vector3()
  const side = new Vector3()
  const normal = new Vector3()
  const vertex = new Vector3()
  return surface(12, Math.max(12, points.length * 6), (u, v) => {
    curve.getPoint(v, center)
    curve.getTangent(v, tangent)
    side.set(tangent.y, -tangent.x, 0).normalize()
    normal.crossVectors(side, tangent).normalize()
    const radius = 0.015 + 0.985 * Math.sin(Math.PI * v) ** taper
    return vertex.copy(center)
      .addScaledVector(side, width * radius * Math.cos(tau * u))
      .addScaledVector(normal, -depth * radius * Math.sin(tau * u))
  })
}

export function sweaterSurface() {
  // x and z describe the horizontal and front-to-back radii of each ring.
  const rings = [[0.87, -2.3, 0.41], [0.99, -1.93, 0.45], [1.02, -1.57, 0.47],
    [1.01, -1.32, 0.465], [0.87, -1.08, 0.44], [0.58, -0.94, 0.37], [0.29, -0.83, 0.26]]
  const profile = new CatmullRomCurve3(rings.map((p) => new Vector3(...p)))
  return surface(64, 36, (u, v) => {
    const ring = profile.getPoint(v)
    return { x: ring.x * Math.sin(tau * u), y: ring.y, z: -0.035 + ring.z * Math.cos(tau * u) }
  })
}

export function mouthSurface() {
  const mouthShade = new Color('#72382f')
  const tongue = new Color('#cc716d')
  const white = new Color('#fff0df')
  const lipColor = new Color()
  function lips(u, v, open) {
    const edge = 2 * u - 1
    const x = 0.205 * edge * (1 - 0.12 * open)
    const arch = Math.max(0, 1 - edge * edge)
    const smile = -0.367 + 0.06 * edge * edge
    const upper = smile + (0.009 + open * 0.025) * arch
    const lower = smile - (0.032 + open * 0.076) * arch
    const y = MathUtils.lerp(lower, upper, v)
    lipColor.copy(mouthShade).lerp(tongue, (1 - MathUtils.smoothstep(v, 0.12, 0.42)) * arch)
    lipColor.lerp(white, MathUtils.smoothstep(v, 0.76, 0.92) * arch)
    return { x, y, z: faceZ(x, y) + 0.009, color: lipColor }
  }
  const geometry = surface(32, 12, (u, v) => lips(u, v, 0), false)
  const open = []
  for (let row = 0; row <= 12; row++) {
    for (let col = 0; col <= 32; col++) {
      const { x, y, z } = lips(col / 32, row / 12, 1)
      open.push(x, y, z)
    }
  }
  geometry.morphAttributes.position = [new Float32BufferAttribute(open, 3)]
  return geometry
}

export function hoodCollar() {
  return surface(64, 32, (u, v) => {
    const around = tau * u
    const cross = tau * v
    const front = Math.cos(around)
    const roll = Math.cos(cross)
    return {
      x: Math.sin(around) * (0.446 + 0.145 * roll),
      y: -0.839 - 0.128 * front + (0.108 - 0.033 * front) * Math.sin(cross),
      z: -0.04 + front * (0.324 + 0.103 * roll),
    }
  })
}
