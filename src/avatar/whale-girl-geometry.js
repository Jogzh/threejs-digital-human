import {
  BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Euler, Float32BufferAttribute,
  Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const tau = 2 * Math.PI
export const mix = (a, b, t) => a + (b - a) * t
export const limit = x => Math.max(0, Math.min(1, x))
export const colorMix = (a, b, t) => new Color(a).lerp(new Color(b), limit(t))

export function group(parent, name, x = 0, y = 0, z = 0) {
  const node = new Group()
  node.name = name
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

// A rectangular mesh with consistently oriented triangles, UVs and optional painted vertex colours.
export function surface(columns, rows, point, paint) {
  const positions = [], colors = [], uv = [], indices = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns, v = j / rows
      positions.push(...point(u, v))
      uv.push(u, v)
      if (paint) {
        const c = new Color(paint(u, v))
        colors.push(c.r, c.g, c.b)
      }
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i, b = a + columns + 1
        indices.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  const geom = new BufferGeometry()
  geom.setIndex(indices)
  geom.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  if (paint) geom.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geom.computeVertexNormals()
  return geom
}

function tint(geometry, hex) {
  const color = new Color(hex)
  const count = geometry.attributes.position.count
  const rgb = new Float32Array(count * 3)
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = color.r
    rgb[i + 1] = color.g
    rgb[i + 2] = color.b
  }
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3))
}

// Each rigid joint is one draw call, including its trim, stitching and small ornaments.
export function modelParts(material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.74, side: DoubleSide })) {
  const parts = new Map()
  function add(parent, geometry, color) {
    if (!geometry.attributes.color) tint(geometry, color)
    if (!parts.has(parent)) parts.set(parent, [])
    parts.get(parent).push(geometry)
  }
  function bead(parent, position, scale, color, rotation = [0, 0, 0]) {
    const tiny = Math.max(...scale) < 0.038
    const geom = new SphereGeometry(1, tiny ? 10 : 16, tiny ? 7 : 12)
    geom.applyMatrix4(new Matrix4().compose(new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(...scale)))
    add(parent, geom, color)
  }
  function finish() {
    for (const [parent, geometries] of parts) {
      const mesh = new Mesh(mergeGeometries(geometries), material)
      mesh.name = `${parent.name}Surface`
      parent.add(mesh)
      for (const geometry of geometries) geometry.dispose()
    }
    parts.clear()
  }
  return { add, bead, finish }
}

// Elliptic sections swept along a curve. Each knot is [x, y, z, half width, half depth].
export function sweep(knots, { front = [0, 0, 1], slices = 12, paint } = {}) {
  const center = new CatmullRomCurve3(knots.map(([x, y, z]) => new Vector3(x, y, z)))
  const normal = new Vector3(...front).normalize()
  const rows = Math.max(10, (knots.length - 1) * 6)
  const frames = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows
    const tangent = center.getTangent(t)
    const width = new Vector3().crossVectors(normal, tangent).normalize()
    const depth = new Vector3().crossVectors(tangent, width).normalize()
    const idx = Math.min(knots.length - 2, Math.floor(t * (knots.length - 1)))
    const f = t * (knots.length - 1) - idx
    return {
      point: center.getPoint(t), width: width.multiplyScalar(mix(knots[idx][3], knots[idx + 1][3], f)),
      depth: depth.multiplyScalar(mix(knots[idx][4], knots[idx + 1][4], f)),
    }
  })
  return surface(slices, rows, (u, v) => {
    const { point, width, depth } = frames[Math.round(v * rows)]
    return point.clone().addScaledVector(width, Math.cos(tau * u)).addScaledVector(depth, Math.sin(tau * u)).toArray()
  }, paint)
}

// A flared garment or piping around the body. Rows run from its lower edge to upper edge.
export function turned(profile, pleats = 0, count = 12, columns = 100, paint) {
  return surface(columns, profile.length - 1, (u, v) => {
    const [y, rx, rz, amplitude = 1, offset = 0] = profile[Math.round(v * (profile.length - 1))]
    const theta = tau * u
    const fold = Math.cos(theta * count + 0.26 * Math.sin(2 * theta))
    return [Math.sin(theta) * (rx + pleats * amplitude * fold), y + offset * fold,
      Math.cos(theta) * (rz + pleats * amplitude * fold)]
  }, paint)
}

// Two softly folded ribbon loops and a pinched central knot.
export function bow(kit, parent, x, y, z, size, cloth, shade, knot = cloth) {
  for (const side of [-1, 1]) {
    const loops = surface(12, 9, (u, v) => {
      const reach = 0.08 + 0.91 * u - 0.10 * (2 * v - 1) ** 2 * u
      const height = (2 * v - 1) * (0.14 + 0.38 * Math.sin(u * 1.74)) + 0.10 * u
      const fold = 0.05 + 0.15 * Math.sin(u * Math.PI) + 0.07 * Math.cos(2 * Math.PI * v) * (1 - u)
      return [x + side * size * reach, y + size * height, z + size * fold]
    }, (u, v) => colorMix(shade, cloth, 0.3 + 0.64 * u + 0.13 * Math.cos(v * tau)))
    kit.add(parent, loops)
  }
  kit.bead(parent, [x, y, z + size * 0.13], [size * 0.18, size * 0.20, size * 0.12], knot)
}
