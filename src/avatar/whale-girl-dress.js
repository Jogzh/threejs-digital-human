import { DoubleSide, Mesh, MeshBasicMaterial } from 'three'
import { illustration } from './whale-girl-face.js'
import { bow, colorMix, group, limit, mix, surface, sweep, tau, turned } from './whale-girl-geometry.js'

const ink = '#19172e', navy = '#292d53', satin = '#464c79', folded = '#20203d'
const ivory = '#fffaf7', ivoryShade = '#d7cde0', gold = '#edc28a', skin = '#ffece3'
const blouse = [[1.26, 0.299, 0.243], [1.35, 0.286, 0.237], [1.53, 0.331, 0.243],
  [1.69, 0.365, 0.232], [1.78, 0.325, 0.216], [1.85, 0.178, 0.155]]

function blouseDepth(x, y) {
  const i = Math.max(1, blouse.findIndex(row => row[0] >= y))
  const hi = blouse[i], lo = blouse[i - 1]
  const t = limit((y - lo[0]) / (hi[0] - lo[0]))
  const rx = mix(lo[1], hi[1], t), rz = mix(lo[2], hi[2], t)
  return rz * Math.sqrt(limit(1 - (x / rx) ** 2))
}

// The side seams sit higher than the front hem. The apron follows the smooth
// envelope of the underlying skirt, bridging the small valleys between pleats.
const skirtRadius = t => 0.299 + (0.651 - 0.169 * t) * t
const skirtLength = sin => 0.74 - 0.118 * sin * sin
const skirtDepth = t => 0.245 + (0.404 - 0.087 * t) * t
function fabricDepth(x, y) {
  let sin = 0, t = 0
  for (let i = 0; i < 3; i++) {
    t = limit((1.328 - y) / skirtLength(sin))
    sin = x / skirtRadius(t)
  }
  return skirtDepth(t) * Math.sqrt(limit(1 - sin * sin))
}

function embroideredSkirt(body) {
  const texture = illustration(2048, 384, ctx => {
    ctx.fillStyle = '#30345c'
    ctx.fillRect(0, 0, 2048, 384)
    ctx.fillStyle = '#27284a'
    ctx.fillRect(0, 350, 2048, 34)
    ctx.fillStyle = ink
    ctx.fillRect(0, 378, 2048, 6)
    ctx.fillStyle = gold
    ctx.fillRect(0, 347, 2048, 4)
    ctx.fillRect(0, 354, 2048, 1)
    ctx.strokeStyle = gold
    ctx.lineWidth = 2.7
    ctx.lineCap = 'round'
    const tendril = new Path2D('M 12 337 C 31 329 26 310 43 312 C 56 314 48 328 42 320 M 25 325 Q 44 341 59 324 T 92 320 Q 100 329 92 332 Q 84 332 87 325 M 74 316 Q 66 294 58 307 M 98 325 Q 115 314 128 319')
    const leaves = new Path2D('M 54 328 Q 40 324 43 334 Q 51 336 54 328 M 69 309 Q 65 289 78 296 Q 78 305 69 309 M 105 321 Q 110 302 120 308 Q 118 317 105 321')
    for (let i = 0; i <= 8; i++) {
      ctx.save()
      ctx.translate(256 * i, 0)
      for (const sign of [-1, 1]) {
        ctx.save()
        ctx.scale(sign, 1)
        ctx.stroke(tendril)
        ctx.fill(leaves)
        ctx.fill(new Path2D('M 0 341 Q -27 319 -9 315 Q -2 313 0 322 Z'))
        ctx.restore()
      }
      ctx.restore()
    }
  })
  const skirt = surface(192, 16, (u, v) => {
    const angle = tau * (u - 0.5), sin = Math.sin(angle), t = 1 - v
    const fold = Math.cos(angle * 16) * t
    return [sin * (skirtRadius(t) + 0.015 * fold), 1.328 - skirtLength(sin) * t - 0.006 * fold,
      Math.cos(angle) * (skirtDepth(t) + 0.021 * fold)]
  }, (u, v) => {
    const fold = Math.cos(tau * 16 * u)
    return colorMix('#a7a6bd', '#ffffff', 0.68 + (0.30 * fold - 0.38 * limit(-fold) ** 5) * (1 - v))
  })
  const mesh = new Mesh(skirt, new MeshBasicMaterial({ map: texture, vertexColors: true, side: DoubleSide }))
  mesh.name = 'EmbroideredSkirt'
  body.add(mesh)
}

function petticoat(kit, body) {
  const pleat = u => 0.5 + 0.5 * Math.cos(22 * tau * u)
  const point = (u, v) => {
    const sin = Math.sin(u * tau), fold = pleat(u)
    const y = 0.462 + 0.118 * sin * sin + 0.215 * v - 0.025 * fold * (1 - v)
    const flare = 0.024 * fold + 0.026 * Math.sin(Math.PI * v) - 0.164 * v
    return [sin * (0.834 + flare), y, Math.cos(u * tau) * (0.599 + flare)]
  }
  kit.add(body, surface(220, 18, point, (u, v) => {
    const fold = pleat(u)
    if (v < 0.04) return ink
    if (v > 0.15 && v < 0.20) return '#d8baa0'
    const seam = 0.55 * (1 - fold) ** 6 + 0.48 * v * v + 0.23 * (1 - fold)
    return colorMix(ivory, '#9184a9', seam)
  }))
  kit.add(body, surface(528, 1, (u, v) => {
    const stitch = 0.233 + 0.074 * Math.abs(Math.sin(66 * Math.PI * u))
    const [x, y, z] = point(u, stitch + 0.024 * v)
    return [x * 1.008, y, z * 1.008]
  }), '#d6bda3')
  // Curl the lace back under the skirt and up towards the waist. The lining
  // stays inside the scalloped hem even from the side or during a bow.
  kit.add(body, surface(220, 5, (u, v) => {
    const [x, y, z] = point(u, 0)
    const radius = 1 - v * v
    return [radius * x, y + 0.48 * v * v + 0.023 * v, radius * z]
  }, (u, v) => colorMix(ivoryShade, '#a295b3', v + 0.26 * (1 - pleat(u)))))
}

function whaleApplique(parent) {
  const texture = illustration(256, 180, ctx => {
    const body = new Path2D('M 25 97 C 35 46 96 42 133 73 C 150 87 158 110 175 98 Q 183 90 173 68 Q 172 57 178 51 Q 194 56 196 75 Q 210 64 230 61 Q 233 87 198 89 Q 188 115 165 126 L 183 141 Q 152 147 137 139 Q 66 162 32 120 Q 23 111 25 97 Z')
    ctx.fillStyle = '#567dc9'
    ctx.fill(body)
    ctx.strokeStyle = '#314078'
    ctx.lineWidth = 3
    ctx.stroke(body)
    ctx.save()
    ctx.clip(body)
    ctx.fillStyle = '#c9e5f3'
    const belly = new Path2D('M 19 79 C 83 75 83 131 148 141 L 93 164 L 12 130 Z')
    ctx.fill(belly)
    ctx.stroke(belly)
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#5276b5'
    for (let i = 0; i < 7; i++) {
      const x = 29 + i * 7
      ctx.stroke(new Path2D(`M ${x} ${80 + i * 2.4} Q ${x + 8} 122 ${x + 54} 149`))
    }
    ctx.fillStyle = '#31559b'
    ctx.fill(new Path2D('M 91 101 Q 111 97 126 122 Q 110 123 91 101'))
    ctx.fillStyle = '#1c3260'
    ctx.beginPath()
    ctx.arc(56, 76, 3.7, 0, tau)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#5995d4'
    ctx.fill(new Path2D('M 94 47 Q 61 44 72 32 Q 82 27 94 47 M 99 41 Q 81 15 98 14 Q 113 15 99 41 M 105 47 Q 120 22 128 34 Q 135 46 105 47'))
  })
  const mesh = new Mesh(surface(20, 14, (u, v) => {
    const x = (u - 0.5) * 0.436, y = 1.043 + (v - 0.5) * 0.307
    return [x, y, fabricDepth(x, y) + 0.061]
  }), new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }))
  mesh.name = 'EmbroideredWhale'
  parent.add(mesh)
}

function apron(kit, body) {
  const point = (angle, scale, depth) => {
    const h = Math.sin(angle), dx = Math.cos(angle)
    const y = 1.086 + scale * Math.sign(h) * Math.abs(h) ** (h > 0 ? 0.39 : 0.78) * 0.221
    const x = Math.sign(dx) * Math.abs(dx) ** 0.76 * (0.313 - 0.022 * h) * scale
    return [x, y, fabricDepth(x, y) + depth]
  }
  const petal = u => 0.5 + 0.5 * Math.cos(20 * tau * u)
  kit.add(body, surface(200, 9, (u, v) => {
    const scallop = petal(u)
    const flare = 1 + (0.174 + 0.074 * scallop) * limit(1.8 - 2 * Math.sin(tau * u))
    return point(tau * u, mix(0.966, flare, v), 0.031 + 0.014 * scallop - 0.01 * v)
  }, (u, v) => {
    if (v > 0.96) return '#675472'
    const crease = (1 - petal(u)) ** 4
    return colorMix(ivory, '#a090b1', 0.58 * crease + 0.27 * (1 - v))
  }))
  kit.add(body, surface(96, 16, (u, v) => point(u * tau, v, 0.051), (u, v) => {
    if (v > 0.99) return '#bbaabb'
    const gather = Math.max(0, Math.sin(u * tau)) * v ** 4 * Math.max(0, Math.cos(10 * tau * u)) ** 6
    return colorMix('#fff8f6', '#c6b7ca', 0.15 * v * v + 0.56 * gather)
  }))
  kit.add(body, surface(96, 1, (u, v) => point(u * tau, 0.900 + 0.016 * v, 0.054)), '#d8bd9f')
  whaleApplique(body)
}

function skirtBow(kit, body, side) {
  const x = side * 0.44, y = 0.79
  const ribbon = group(body, side < 0 ? 'SkirtBowLeft' : 'SkirtBowRight', x, y, fabricDepth(x, y) + 0.018)
  ribbon.rotation.set(-0.37, side * 0.46, side * 0.11, 'YXZ')
  kit.bead(ribbon, [0, 0, 0.004], [0.039, 0.041, 0.051], navy)
  for (const sign of [-1, 1]) {
    kit.add(ribbon, surface(10, 12, (u, v) => [sign * (0.018 + 0.057 * v + 0.053 * (u - 0.5)),
      -0.18 * v + 0.019 * u * v, 0.012 + 0.017 * Math.sin(v * Math.PI)], (u, v) => {
      if (u < 0.09 || u > 0.91 || v > 0.98) return ink
      if (v > 0.86) return gold
      return colorMix(navy, satin, Math.sin(u * Math.PI))
    }))
  }
  bow(kit, ribbon, 0, 0, 0.026, 0.112, ink, ink)
  bow(kit, ribbon, 0, 0, 0.034, 0.094, gold, '#a26140', ink)
  kit.bead(ribbon, [0, 0, 0.063], [0.014, 0.014, 0.009], gold)
}

function bodice(kit, body) {
  kit.add(body, turned(blouse), navy)
  kit.bead(body, [0, 1.899, 0], [0.119, 0.17, 0.119], '#ecd0c9')
  kit.add(body, turned([[1.279, 0.342, 0.319], [1.296, 0.336, 0.316], [1.354, 0.304, 0.266],
    [1.362, 0.297, 0.260]], 0, 12, 72, (u, v) => v === 0 ? '#b9aaba' : ivory))
  kit.add(body, surface(32, 10, (u, v) => {
    const x = (u - 0.5) * (0.377 + 0.055 * v), y = 1.473 + 0.319 * v
    return [x, y, blouseDepth(x, y) + 0.012]
  }, u => Math.abs(Math.abs(u - 0.5) - 0.09375) < 0.01 ? '#65576e' : ivory))
  for (const y of [1.39, 1.444]) {
    for (const x of [-0.093, 0, 0.093]) {
      kit.bead(body, [x, y, blouseDepth(x, y) + 0.004], [0.011, 0.015, 0.010], ivory)
    }
  }
  for (const y of [1.505, 1.608]) kit.bead(body, [0, y, blouseDepth(0, y) + 0.016], [0.014, 0.014, 0.008], navy)
  for (const sign of [-1, 1]) {
    for (const front of [-1, 1]) {
      kit.add(body, surface(16, 54, (u, v) => {
        const pleat = 0.5 - 0.5 * Math.cos(6 * tau * v)
        const x = sign * (0.17 + 0.045 * v + 0.106 * u + 0.027 * u * pleat)
        const y = 1.345 + 0.437 * v
        const z = front * (blouseDepth(x, y) + 0.021 + 0.03 * u * pleat)
        return [x, y, z]
      }, (u, v) => {
        if (u === 0 || u === 1) return '#63566d'
        if (u < 0.44) return ivory
        const crease = 0.5 + 0.5 * Math.cos(6 * tau * v)
        return colorMix(ivory, '#9482a4', 0.52 * crease ** 3 + 0.18 * (1 - u))
      }))
    }
    kit.add(body, surface(10, 10, (u, v) => {
      const x = sign * (0.026 + 0.077 * v + (u - 0.5) * mix(0.052, 0.084, v))
      const y = 1.695 - 0.168 * v + 0.028 * v ** 5 * (1 - Math.abs(2 * u - 1))
      return [x, y, blouseDepth(x, y) + 0.033]
    }, (u, v) => u === 0 || u === 1 || v === 1 ? ink : colorMix(folded, satin, u)))
  }
  bow(kit, body, 0, 1.687, 0.265, 0.219, ink, ink)
  bow(kit, body, 0, 1.687, 0.279, 0.203, '#424b78', folded)
  kit.bead(body, [0, 1.687, 0.318], [0.055, 0.058, 0.018], ink)
  kit.bead(body, [0, 1.687, 0.329], [0.044, 0.046, 0.013], gold)
  kit.bead(body, [0, 1.687, 0.338], [0.031, 0.033, 0.010], '#4689b6')
  kit.bead(body, [0.010, 1.699, 0.347], [0.009, 0.010, 0.003], '#e7fcff')
}

export function costume(kit, body, skirt = body) {
  petticoat(kit, skirt)
  embroideredSkirt(skirt)
  for (const side of [-1, 1]) skirtBow(kit, skirt, side)
  bodice(kit, body)
  apron(kit, skirt)
  const sash = group(body, 'SashBow', 0, 1.319, -0.29)
  sash.rotation.y = Math.PI
  bow(kit, sash, 0, 0, 0, 0.31, ivory, '#d9cfd6')
}

export function arm(kit, body, sign) {
  const side = sign > 0 ? 'Right' : 'Left'
  const shoulder = group(body, `Shoulder${side}`, sign * 0.36, 1.735, 0)
  const elbow = group(shoulder, `Elbow${side}`, 0, -0.29, 0)
  const wrist = group(elbow, `Wrist${side}`, 0, -0.27, 0)
  kit.add(shoulder, turned([[-0.311, 0.104, 0.107], [-0.25, 0.121, 0.114], [-0.204, 0.109, 0.115],
    [-0.162, 0.145, 0.155], [-0.083, 0.154, 0.156], [0.026, 0.116, 0.121], [0.066, 0.049, 0.044]], 0.005, 7, 42,
    (u, v) => colorMix(folded, '#393f70', 0.51 + 0.19 * Math.cos(u * tau * 7) + 0.24 * v)))
  kit.bead(elbow, [0, 0, 0], [0.113, 0.112, 0.109], navy)
  kit.add(elbow, turned([[-0.217, 0.128, 0.132], [-0.151, 0.125, 0.12],
    [-0.018, 0.113, 0.11], [0.013, 0.104, 0.106]], 0.004, 7, 42), navy)
  // A fluted white undersleeve just peeks out below the navy and gold cuff.
  kit.add(elbow, turned([[-0.265, 0.114, 0.115, 1, -0.013], [-0.248, 0.124, 0.122, 1, -0.011],
    [-0.194, 0.107, 0.115, 0]], 0.012, 9, 72,
    u => colorMix(ivoryShade, ivory, 0.52 + 0.46 * Math.cos(u * tau * 9))))
  kit.add(elbow, turned([[-0.267, 0.047, 0.047, 0], [-0.265, 0.114, 0.115, 1, -0.013]], 0.012, 9, 72), ivoryShade)
  kit.add(elbow, turned([[-0.224, 0.136, 0.139], [-0.217, 0.142, 0.145], [-0.151, 0.134, 0.137],
    [-0.141, 0.134, 0.137], [-0.134, 0.129, 0.132]], 0, 12, 40,
    (u, v) => [ink, '#3c406e', '#424773', gold, ink][Math.round(v * 4)]))
  for (let i = 0; i < 6; i++) {
    const angle = i * tau / 6
    kit.bead(elbow, [0.14 * Math.sin(angle), -0.178, 0.143 * Math.cos(angle)], [0.009, 0.009, 0.007], '#ffe6b9')
  }
  kit.bead(wrist, [0, -0.039, 0.008], [0.089, 0.085, 0.066], skin)
  const fingers = group(wrist, `Fingers${side}`, 0, -0.064, 0.024)
  for (let i = 0; i < 4; i++) {
    const spread = sign * (i - 1.5)
    kit.bead(fingers, [spread * 0.041, -0.044 + 0.007 * Math.abs(i - 1.4), 0.012],
      [0.025, 0.067 - 0.011 * Math.abs(i - 1.4), 0.030], skin, [0, 0, spread * 0.115])
  }
  kit.bead(wrist, [-sign * 0.072, -0.064, 0.046], [0.038, 0.055, 0.039], skin, [-0.2, 0, -sign * 0.39])
  return { side, sign, shoulder, elbow, wrist, fingers }
}

export function shoes(kit, body) {
  for (const sign of [-1, 1]) {
    const foot = group(body, sign < 0 ? 'ShoeLeft' : 'ShoeRight', sign * 0.207, 0, 0)
    foot.rotation.y = sign * 0.095
    kit.add(foot, turned([[0.113, 0.124, 0.123], [0.17, 0.138, 0.135], [0.26, 0.153, 0.138],
      [0.51, 0.158, 0.148]], 0, 12, 36), skin)
    kit.add(foot, turned([[0.085, 0.14, 0.15], [0.159, 0.143, 0.145], [0.182, 0.145, 0.144],
      [0.193, 0.143, 0.142]], 0, 12, 40, (u, v) => v === 1 ? '#af9eb4' : ivory))
    kit.add(foot, turned([[0.005, 0.132, 0.136], [0.024, 0.15, 0.16], [0.066, 0.151, 0.162],
      [0.121, 0.148, 0.157], [0.133, 0.142, 0.151]], 0, 12, 36, (u, v) => v < 0.25 || v === 1 ? ink : navy))
    kit.bead(foot, [0, 0.041, 0.058], [0.156, 0.041, 0.213], ink)
    kit.bead(foot, [0, 0.081, 0.082], [0.155, 0.066, 0.207], navy)
    kit.bead(foot, [0, 0.122, 0.093], [0.139, 0.064, 0.133], ivory)
    kit.add(foot, sweep([[-0.144, 0.10, 0.065, 0.024, 0.015], [-0.103, 0.137, 0.165, 0.021, 0.014],
      [0, 0.159, 0.193, 0.015, 0.014], [0.103, 0.137, 0.165, 0.021, 0.014], [0.144, 0.10, 0.065, 0.024, 0.015]]), navy)
    kit.bead(foot, [sign * 0.114, 0.126, 0.168], [0.021, 0.023, 0.013], gold)
    kit.bead(foot, [-0.033, 0.09, 0.284], [0.012, 0.009, 0.004], '#cecfe7')
    kit.bead(foot, [0.021, 0.088, 0.287], [0.006, 0.006, 0.003], ivory)
  }
}

export function whaleTail(kit, body) {
  const tail = group(body, 'WhaleTail', 0.025, 1.12, -0.24)
  kit.add(tail, sweep([[0, 0.12, 0.13, 0.115, 0.118], [0.012, 0.005, -0.088, 0.172, 0.168],
    [0.058, -0.334, -0.386, 0.184, 0.163], [0.208, -0.551, -0.441, 0.155, 0.153],
    [0.460, -0.627, -0.351, 0.129, 0.124], [0.624, -0.672, -0.150, 0.104, 0.105],
    [0.700, -0.678, 0.073, 0.079, 0.083], [0.763, -0.60, 0.284, 0.055, 0.06]], { slices: 24, paint: (u, v) => {
      const base = colorMix('#222e60', '#4771b1', 0.26 + 0.56 * v)
      return colorMix(base, '#c1c9e5', 0.82 * limit((-Math.cos(tau * u) - 0.4) * 5) * (1 - v))
    } }))
  const lobes = [
    [[0.711, -0.662, 0.142, 0.045, 0.045], [0.739, -0.555, 0.292, 0.104, 0.072],
      [0.752, -0.435, 0.383, 0.128, 0.072], [0.779, -0.324, 0.418, 0.118, 0.061],
      [0.826, -0.238, 0.445, 0.073, 0.05], [0.899, -0.165, 0.433, 0.003, 0.003]],
    [[0.711, -0.662, 0.142, 0.045, 0.045], [0.796, -0.625, 0.273, 0.094, 0.068],
      [0.868, -0.608, 0.31, 0.118, 0.070], [0.956, -0.603, 0.30, 0.115, 0.065],
      [1.053, -0.569, 0.263, 0.069, 0.041], [1.147, -0.503, 0.174, 0.003, 0.003]],
  ]
  for (const lobe of lobes) {
    kit.add(tail, sweep(lobe, { slices: 32, paint: (u, v) => {
      const edge = Math.abs(Math.cos(tau * u))
      const highlight = Math.sin(Math.PI * v) * (1 - edge ** 2)
      const veins = Math.cos(6 * tau * u) ** 8 * Math.sin(Math.PI * v)
      return colorMix(colorMix('#35447e', '#69a5de', 0.18 + 0.82 * highlight), '#202857', 0.21 * veins + 0.70 * edge ** 12)
    } }))
  }
  return tail
}
