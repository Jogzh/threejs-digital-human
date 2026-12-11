import { Mesh, MeshStandardMaterial } from 'three'
import { illustration } from './whale-girl-face.js'
import { bow, colorMix, group, limit, mix, surface, sweep, tau, turned } from './whale-girl-geometry.js'

const navy = '#2e304e', satin = '#444764', folded = '#242740'
const ivory = '#fff8f1', ivoryShade = '#ded4de', gold = '#d8b783', skin = '#fae7df'
const hem = [[0.563, 0.785, 0.492, 1, 0.014], [0.596, 0.808, 0.501, 1, 0.014],
  [0.68, 0.776, 0.480, 0.95, 0.012], [0.85, 0.693, 0.412, 0.72], [1.03, 0.563, 0.335, 0.40],
  [1.17, 0.435, 0.285, 0.20], [1.28, 0.357, 0.267, 0.06]]
const blouse = [[1.20, 0.379, 0.275], [1.34, 0.359, 0.261], [1.53, 0.394, 0.267],
  [1.69, 0.416, 0.257], [1.78, 0.354, 0.227], [1.85, 0.185, 0.169]]

function fabricDepth(x, y, profile = hem) {
  const i = profile.findIndex(row => row[0] >= y)
  const index = i < 0 ? profile.length - 1 : i
  const hi = profile[index], lo = profile[Math.max(0, index - 1)]
  const t = limit((y - lo[0]) / (hi[0] - lo[0] || 1))
  const rx = mix(lo[1], hi[1], t), rz = mix(lo[2], hi[2], t)
  const theta = Math.asin(Math.min(0.985, Math.abs(x) / rx))
  return (rz + 0.023 * mix(lo[3] ?? 0, hi[3] ?? 0, t) * Math.cos(13 * theta)) * Math.cos(theta)
}

function whaleApplique(parent) {
  const texture = illustration(256, 180, ctx => {
    const fill = (color, path) => {
      ctx.fillStyle = color
      ctx.fill(new Path2D(path))
    }
    const body = new Path2D('M 26 100 C 32 60 71 52 105 60 C 139 63 145 83 160 85 C 168 83 174 71 177 61 C 177 51 179 42 187 36 C 199 48 196 59 194 65 Q 211 54 227 61 C 217 83 199 86 185 84 C 172 114 154 138 117 144 C 69 155 27 140 26 111 Z')
    ctx.fillStyle = '#6995bf'
    ctx.fill(body)
    ctx.strokeStyle = '#436489'
    ctx.lineWidth = 4
    ctx.stroke(body)
    fill('#97b7d0', 'M 31 116 Q 70 142 124 131 Q 153 122 166 109 Q 150 145 107 146 Q 52 150 31 122 Z')
    fill('#496c99', 'M 103 111 Q 110 131 130 132 Q 131 116 121 111 Q 114 106 103 111 Z')
    fill('#354e72', 'M 63 92 a 5 5 0 1 0 .1 0 Z')
    fill('#c6e3ea', 'M 77 58 Q 75 36 60 31 Q 64 21 74 28 Q 83 33 82 52 Q 83 28 96 24 Q 108 24 105 36 Q 96 34 85 55 Z')
    for (const [x, y, r] of [[209, 37, 3], [47, 48, 3], [52, 40, 2]]) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, tau)
      ctx.fillStyle = '#83adcc'
      ctx.fill()
    }
  })
  const mesh = new Mesh(surface(18, 12, (u, v) => {
    const x = (u - 0.5) * 0.51, y = 0.973 + (v - 0.5) * 0.343
    return [x, y, fabricDepth(x, y) + 0.063]
  }), new MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 1 }))
  mesh.name = 'EmbroideredWhale'
  parent.add(mesh)
}

function apron(kit, body) {
  const point = (angle, scale, depth) => {
    const h = Math.sin(angle)
    const y = 1.014 + scale * (h > 0 ? 0.221 : 0.269) * Math.sign(h) * Math.abs(h) ** 0.72
    const dx = Math.cos(angle)
    const x = Math.sign(dx) * Math.abs(dx) ** 0.76 * (h > 0 ? 0.36 - 0.015 * h : 0.37) * scale
    return [x, y, fabricDepth(x, y) + depth]
  }
  kit.add(body, surface(128, 5, (u, v) => {
    const scallop = 0.5 + 0.5 * Math.cos(24 * tau * u)
    return point(tau * u, mix(0.975, 1.10 + 0.095 * scallop, v), 0.034 - v * 0.004 + 0.009 * scallop)
  }, (u, v) => colorMix(ivoryShade, ivory, 0.20 + 0.41 * v + 0.34 * (1 + Math.cos(24 * tau * u)) / 2)))
  kit.add(body, surface(80, 12, (u, v) => point(u * tau, v, 0.051), (u, v) => colorMix('#ede1dc', '#fff7e9', 1 - 0.7 * v * v)))
  kit.add(body, surface(80, 1, (u, v) => point(u * tau, 0.944 + 0.014 * v, 0.054)), '#d9c9c4')
  whaleApplique(body)
}

export function costume(kit, body) {
  kit.add(body, turned([[0.46, 0.733, 0.47, 1, 0.016], [0.48, 0.761, 0.487, 1, 0.018],
    [0.514, 0.779, 0.497, 1, 0.017], [0.55, 0.783, 0.493, 0.9, 0.012], [0.61, 0.747, 0.455, 0.62]], 0.024, 23, 184,
    (u, v) => colorMix('#c1b2c2', ivory, 0.55 + 0.19 * Math.cos(u * tau * 23) + 0.17 * Math.sin(Math.PI * v))))
  kit.add(body, turned([[0.51, 0, 0, 0], [0.46, 0.733, 0.47, 1, 0.016]], 0.024, 23, 184), ivoryShade)
  kit.add(body, turned(hem, 0.024, 13, 130,
    (u, v) => colorMix('#252841', '#41425e', 0.50 + 0.28 * Math.cos(13 * tau * u) * (1 - v))))
  kit.add(body, turned([[0.59, 0.809, 0.505, 1, 0.014], [0.616, 0.807, 0.505, 1, 0.014]], 0.024, 13), satin)
  kit.add(body, turned([[0.623, 0.805, 0.504, 1, 0.014], [0.633, 0.800, 0.499, 1, 0.014]], 0.024, 13), gold)
  for (let i = 0; i < 28; i++) {
    const theta = tau * (i + 0.5) / 28
    const fold = 0.024 * Math.cos(theta * 13 + 0.26 * Math.sin(2 * theta))
    const x = (0.79 + fold) * Math.sin(theta), z = (0.49 + fold) * Math.cos(theta)
    const y = 0.675 + 0.020 * Math.cos(theta * 14)
    kit.bead(body, [x, y, z], [0.012, i % 2 ? 0.013 : 0.021, 0.012], gold, [0, theta, -0.32])
  }
  kit.add(body, turned(blouse), navy)
  kit.bead(body, [0, 1.899, 0], [0.119, 0.17, 0.119], '#ecd0c9')
  kit.add(body, turned([[1.212, 0.413, 0.294], [1.238, 0.404, 0.288], [1.307, 0.374, 0.278]]), ivory)
  for (const sign of [-1, 1]) {
    // Frilled apron straps cross over the shoulders and meet the sash at the back.
    for (const front of [-1, 1]) {
      kit.add(body, surface(10, 48, (u, v) => {
        const pleat = 0.5 - 0.5 * Math.cos(8 * tau * v)
        const x = sign * (0.159 + 0.12 * v + (u - 0.5) * 0.078 + 0.034 * u * pleat)
        const y = 1.264 + 0.532 * v
        const z = front * (fabricDepth(x, y, blouse) + 0.018 + 0.011 * u * pleat)
        return [x, y, z]
      }, (u, v) => colorMix('#c1b2c7', ivory, 0.71 + u * 0.23 * Math.cos(v * tau * 8))))
    }
    kit.bead(body, [sign * 0.124, 1.75, 0.204], [0.132, 0.043, 0.06], ivory, [0, 0, sign * 0.29])
    kit.add(body, surface(6, 8, (u, v) => {
      const x = sign * (0.026 + 0.075 * v + (u - 0.5) * mix(0.052, 0.080, v))
      const y = 1.686 - 0.146 * v + 0.030 * v ** 5 * (1 - Math.abs(2 * u - 1))
      return [x, y, fabricDepth(x, y, blouse) + 0.019]
    }, (u) => colorMix(folded, satin, 0.25 + u * 0.50)))
  }
  bow(kit, body, 0, 1.685, 0.278, 0.182, '#424b78', folded)
  kit.bead(body, [0, 1.685, 0.310], [0.042, 0.052, 0.014], gold)
  kit.bead(body, [0, 1.685, 0.319], [0.028, 0.036, 0.012], '#427ba9')
  kit.bead(body, [-0.007, 1.696, 0.329], [0.009, 0.011, 0.003], '#c8e7ec')
  for (const y of [1.585, 1.49, 1.397]) kit.bead(body, [0, y, 0.271], [0.021, 0.021, 0.012], gold)
  apron(kit, body)
  // The rear bow faces outward even when the viewer turns the model all the way around.
  const sash = group(body, 'SashBow', 0, 1.251, -0.27)
  sash.rotation.y = Math.PI
  bow(kit, sash, 0, 0, 0, 0.31, ivory, '#d9cfd6')
}

export function arm(kit, body, sign) {
  const side = sign > 0 ? 'Right' : 'Left'
  const shoulder = group(body, `Shoulder${side}`, sign * 0.381, 1.736, 0)
  const elbow = group(shoulder, `Elbow${side}`, 0, -0.314, 0)
  const wrist = group(elbow, `Wrist${side}`, 0, -0.30, 0)
  kit.add(shoulder, turned([[-0.34, 0.101, 0.108], [-0.25, 0.121, 0.112], [-0.186, 0.133, 0.129],
    [-0.15, 0.167, 0.157], [-0.034, 0.173, 0.162], [0.055, 0.109, 0.11], [0.067, 0.043, 0.044]], 0.007, 7, 48), navy)
  kit.add(shoulder, turned([[-0.169, 0.149, 0.142], [-0.151, 0.165, 0.158]], 0.004, 7, 40), satin)
  kit.bead(elbow, [0, 0, 0], [0.111, 0.113, 0.109], navy)
  kit.add(elbow, turned([[-0.232, 0.121, 0.121], [-0.045, 0.116, 0.112],
    [0.017, 0.104, 0.106]], 0.005, 7, 40), navy)
  kit.add(elbow, turned([[-0.307, 0.126, 0.126, 1, 0.008], [-0.277, 0.134, 0.134, 0.8, 0.004],
    [-0.225, 0.126, 0.126, 0]], 0.010, 10, 64,
    (u, v) => colorMix('#cbbfd3', ivory, 0.73 + 0.20 * Math.cos(u * tau * 10))))
  kit.add(elbow, turned([[-0.309, 0.054, 0.054, 0], [-0.307, 0.126, 0.126, 1, 0.008]], 0.01, 10, 64), ivoryShade)
  kit.add(elbow, turned([[-0.225, 0.124, 0.126], [-0.211, 0.124, 0.126]], 0.002, 7, 40), gold)
  kit.bead(wrist, [0, -0.042, 0.008], [0.090, 0.096, 0.069], skin)
  const fingers = group(wrist, `Fingers${side}`, 0, -0.064, 0.024)
  for (let i = 0; i < 4; i++) {
    const spread = sign * (i - 1.5)
    kit.bead(fingers, [spread * 0.043, -0.044 + 0.007 * Math.abs(i - 1.4), 0],
      [0.023, 0.063 - 0.011 * Math.abs(i - 1.4), 0.027], skin, [0, 0, spread * 0.095])
  }
  kit.bead(wrist, [-sign * 0.073, -0.061, 0.043], [0.042, 0.060, 0.043], skin, [-0.2, 0, -sign * 0.33])
  return { side, sign, shoulder, elbow, wrist, fingers }
}

export function shoes(kit, body) {
  for (const sign of [-1, 1]) {
    const foot = group(body, sign < 0 ? 'ShoeLeft' : 'ShoeRight', sign * 0.209, 0, 0)
    foot.rotation.y = sign * 0.10
    kit.add(foot, turned([[0.154, 0.115, 0.12], [0.316, 0.134, 0.126], [0.58, 0.14, 0.136]], 0, 12, 36), '#f1dfdf')
    kit.add(foot, turned([[0.274, 0.137, 0.134, 1, 0.012], [0.317, 0.132, 0.127, 0.3]], 0.009, 10, 48), ivory)
    kit.bead(foot, [0, 0.081, 0.057], [0.17, 0.080, 0.227], folded)
    kit.bead(foot, [0, 0.114, 0.096], [0.163, 0.099, 0.201], '#484967')
    kit.bead(foot, [0, 0.17, 0.027], [0.123, 0.085, 0.131], '#f1dfdf')
    kit.add(foot, sweep([[-0.13, 0.13, 0.055, 0.032, 0.017], [-0.077, 0.216, 0.103, 0.028, 0.018],
      [0.064, 0.221, 0.110, 0.029, 0.017], [0.14, 0.13, 0.049, 0.028, 0.014]]), '#393b5c')
    kit.bead(foot, [sign * 0.115, 0.181, 0.098], [0.022, 0.023, 0.015], gold)
  }
}

export function whaleTail(kit, body) {
  const tail = group(body, 'WhaleTail', 0.025, 1.12, -0.24)
  tail.scale.setScalar(0.86)
  const paint = (u, v) => colorMix('#405a91', '#85acd5', 0.15 + 0.56 * Math.max(0, -Math.cos(tau * u)) + 0.14 * v)
  kit.add(tail, sweep([[0, 0.17, 0.16, 0.096, 0.105], [0.012, 0.005, -0.045, 0.172, 0.168], [0.08, -0.31, -0.26, 0.184, 0.163],
    [0.28, -0.55, -0.27, 0.155, 0.136], [0.55, -0.639, -0.06, 0.119, 0.111],
    [0.76, -0.647, 0.31, 0.076, 0.078], [0.90, -0.585, 0.50, 0.048, 0.060]], { paint }))
  const lobes = [
    [[0.794, -0.631, 0.375, 0.060, 0.060], [0.90, -0.520, 0.526, 0.116, 0.077],
      [0.952, -0.370, 0.635, 0.105, 0.051], [1.047, -0.275, 0.690, 0.060, 0.031], [1.116, -0.251, 0.668, 0.001, 0.001]],
    [[0.794, -0.631, 0.375, 0.058, 0.064], [0.981, -0.620, 0.565, 0.102, 0.082],
      [1.166, -0.617, 0.660, 0.125, 0.062], [1.307, -0.578, 0.730, 0.069, 0.034], [1.392, -0.520, 0.746, 0.001, 0.001]],
  ]
  for (const lobe of lobes) kit.add(tail, sweep(lobe, { slices: 20, paint }))
  return tail
}
