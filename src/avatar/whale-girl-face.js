import {
  BackSide, CanvasTexture, DataTexture, DoubleSide, LinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, RedFormat, SRGBColorSpace, Vector2, Vector3,
} from 'three'
import { colorMix, limit, mix, surface, tau } from './whale-girl-geometry.js'

// Front elevation of the character sheet, in image pixels. Each cheek section shares
// a height with the profile drawing, which supplies the front and back depths.
const unit = 235
const faceX = px => (px - 388) / unit
const faceY = py => (420 - py) / unit
// [height on sheet, half width on sheet, foremost z, rearmost z]
const sections = [
  [236, 0, 0, 0], [246, 53, 0.28, -0.27], [270, 103, 0.42, -0.41],
  [300, 135, 0.50, -0.51], [340, 154, 0.54, -0.55], [380, 160, 0.572, -0.582],
  [408, 160, 0.585, -0.58], [442, 158, 0.586, -0.58], [462, 155, 0.58, -0.56],
  [480, 151, 0.570, -0.54], [497, 146, 0.558, -0.52], [505, 143, 0.55, -0.49],
  [514, 140, 0.572, -0.463], [522, 136, 0.599, -0.426], [529, 132, 0.603, -0.39],
  [536, 125, 0.595, -0.35], [543, 116, 0.578, -0.30], [549, 104, 0.550, -0.27],
  [554, 92, 0.526, -0.23], [559, 77, 0.49, -0.18], [563, 62, 0.456, -0.12],
  [566, 48, 0.414, -0.07], [568, 35, 0.37, -0.03], [569, 23, 0.332, 0.02], [570, 0, 0.21, 0.21],
]

function smoothstep(low, high, value) {
  const t = limit((value - low) / (high - low))
  return t * t * (3 - 2 * t)
}

function sectionDepth(x, py, radius, front, back, anterior = true) {
  const fraction = radius > 0 ? Math.min(1, Math.abs(x) / radius) : 1
  const arch = (1 - fraction ** 2.3) ** (1 / 2.3)
  const cheek = mix((front + back) / 2, front, arch)
  if (!anterior) return front + back - cheek
  // A separate orbital plane, measured in profile, keeps the lower iris behind
  // the cheek and leaves room between the pupil and the little nose silhouette.
  const orbit = 0.566 - 0.68 * (Math.hypot(x, 0.041) - 0.041) - 0.00013 * (py - 486)
  const socket = smoothstep(0.035, 0.16, Math.abs(x)) * smoothstep(388, 446, py) * (1 - smoothstep(527, 556, py))
  return mix(cheek, Math.min(cheek, orbit), socket)
}

export function depth(x, y) {
  const py = 420 - y * unit
  const i = py >= sections.at(-1)[0] ? sections.length - 1 : Math.max(1, sections.findIndex(row => row[0] >= py))
  const a = sections[i - 1], b = sections[i]
  const t = limit((py - a[0]) / (b[0] - a[0]))
  return sectionDepth(x, py, mix(a[1], b[1], t) / unit, mix(a[2], b[2], t), mix(a[3], b[3], t))
}

function createSkin(head) {
  const last = sections.length - 1
  function point(u, v) {
    const index = (1 - v) * last
    const i = Math.min(Math.floor(index), last - 1)
    const t = index - i, a = sections[i], b = sections[i + 1]
    const py = mix(a[0], b[0], t), width = mix(a[1], b[1], t)
    const front = mix(a[2], b[2], t), back = mix(a[3], b[3], t)
    const theta = u * tau
    const x = Math.sin(theta) * width / unit
    return [x, faceY(py), sectionDepth(x, py, width / unit, front, back, Math.cos(theta) >= 0)]
  }
  const geometry = surface(112, last * 3, point, (u, v) => {
    const [x, y] = point(u, v)
    const temple = smoothstep(0.28, 0.59, Math.abs(x))
    const fringe = smoothstep(-0.27, 0.02, y)
    return colorMix('#fff4ed', '#eca99f', 0.16 * temple + 0.25 * fringe)
  })
  const skinPaint = new MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const blush = { value: 0 }
  // Put the inside edge of the jaw stroke on the visible skin. A collar directly
  // behind the chin can cover the rear half of an inverted-hull outline.
  skinPaint.onBeforeCompile = shader => {
    shader.uniforms.blush = blush
    shader.vertexShader = 'uniform float blush;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec2 cheek = (vec2(abs(position.x), position.y) - vec2(.388, -.485)) / vec2(.145, .083);
      float warmth = exp(-dot(cheek, cheek)) * smoothstep(.0, .26, position.z);
      vColor.rgb = mix(vColor.rgb, vec3(.97, .35, .30), warmth * (.36 + .4 * blush));
      vec3 eyeRay = isOrthographic ? vec3(0., 0., 1.) : normalize(-mvPosition.xyz);
      float facing = dot(normalize(normalMatrix * normal), eyeRay);
      float chin = smoothstep(.50, .58, -position.y) * (1. - smoothstep(.125, .197, facing));
      vColor.rgb = mix(vColor.rgb, vec3(.030, .014, .023), chin);
    `)
  }
  const skin = new Mesh(geometry, skinPaint)
  skin.name = 'Face'
  head.add(skin)
  const outline = new Mesh(geometry, new MeshBasicMaterial({ color: '#30202a', side: BackSide, toneMapped: false }))
  outline.name = 'JawOutline'
  outline.scale.set(1.012, 1.014, 1.010)
  outline.position.y = -0.002
  head.add(outline)
  return blush
}

function drawing(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'))
  return canvas
}

export function illustration(width, height, draw) {
  const texture = new CanvasTexture(drawing(width, height, draw))
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  return texture
}

function fill(ctx, paint, path) {
  ctx.fillStyle = paint
  ctx.fill(new Path2D(path))
}

function oval(ctx, x, y, rx, ry, paint, rotation = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rotation, 0, tau)
  ctx.fillStyle = paint
  ctx.fill()
}

// The iris has a flattened base and a dark rim that breaks at the two lower glints.
const irisShape = 'M430 466 Q455 460 477 468 C483 473 485 483 484 495 Q483 511 477 519 Q473 526 467 526 L446 525.5 Q436 525 431 516 Q425 507 425.5 490 Q425 475 430 466Z'
const irisInner = 'M431 469 Q454 464 476 470 Q483 478 482.2 493.5 Q481.8 509 475.4 518 Q472 523.5 466 524 L447 523.8 Q438 523 433 515 Q427.4 505 427.4 491 Q427 478 431 469Z'
const eyeBox = { x: 407, y: 397, width: 108, height: 136, scale: 3 }

function paintIris(ctx, side) {
  ctx.save()
  ctx.translate(455, 0)
  ctx.scale(side < 0 ? 0.93 : 1, 1)
  ctx.translate(-455, 0)
  fill(ctx, '#121528', irisShape)
  ctx.save()
  ctx.clip(new Path2D(irisInner))
  const blue = ctx.createLinearGradient(0, 468, 0, 523)
  blue.addColorStop(0, '#484d94')
  blue.addColorStop(0.24, '#39498b')
  blue.addColorStop(0.31, '#2b4082')
  blue.addColorStop(0.72, '#233976')
  blue.addColorStop(1, '#508bc8')
  ctx.fillStyle = blue
  ctx.fillRect(423, 462, 65, 68)
  ctx.save()
  ctx.filter = 'blur(1.2px)'
  oval(ctx, 455, 518.5, 30.8, 22.9, '#437cbd')
  oval(ctx, 454.8, 519.5, 25.0, 22.0, '#5896d5', -0.20 * side)
  oval(ctx, 454.8, 522.0, 19.4, 16.5, '#83bff0', 0.22 * side)
  const glint = ctx.createRadialGradient(454.2, 521.7, 2.3, 454.2, 521.7, 15)
  glint.addColorStop(0, '#eee3d3')
  glint.addColorStop(0.32, '#e9e3d8')
  glint.addColorStop(0.68, '#bddef4')
  glint.addColorStop(1, '#99cdf5')
  oval(ctx, 454.2, 521.7, 15, 13.6, glint)
  ctx.restore()
  oval(ctx, 455, 494.7, 4.6, 7.45, '#10255d')
  oval(ctx, 455.2, 494.0, 3.5, 6.4, '#0b1b51')
  oval(ctx, 454.9, 477.4, 4.45, 4.75, '#effeff', -0.22)
  oval(ctx, 455 + side * 13.5, 479.1, 2.15, 2.4, '#c5ddff', -0.25)
  ctx.restore()
  oval(ctx, 427.6, 507.3, 1.15, 1.8, '#f9f9ff', 0.26 * side)
  oval(ctx, 477.8, 513.4, 0.8, 1.1, '#d7edff')
  ctx.restore()
}

// Right eye in the front elevation. The third coordinate on each point is the
// height of that same stroke on the resting, closed lid from the idle animation.
function lashes(ctx, blink, side, smile) {
  const line = new Path2D()
  const p = (x, openY, shutY) => {
    const arch = 1 - ((x - 460) / 43) ** 2
    return [x, mix(openY, shutY - smile * (17 * arch + 2), blink)]
  }
  line.moveTo(...p(417, 477.0, 503))
  line.quadraticCurveTo(...p(419, 472, 502.4), ...p(423, 469, 502))
  line.lineTo(...p(419.5, 470.2, 500.8))
  line.quadraticCurveTo(...p(424, 464.2, 500.4), ...p(430.9, 461.4, 500.5))
  line.lineTo(...p(425.3, 463.3, 499.3))
  line.quadraticCurveTo(...p(430.1, 459.2, 499.3), ...p(433.4, 458.3, 499.6))
  line.lineTo(...p(432.0, 453.4, 499.2))
  line.quadraticCurveTo(...p(434.0, 457.5, 499.8), ...p(437, 457.4, 500))
  line.bezierCurveTo(...p(448, 454.2, 500.6), ...p(457, 454.4, 501), ...p(469, 457.3, 499.2))
  line.quadraticCurveTo(...p(476.5, 459.2, 499.0), ...p(480.2, 453.9, 496.3))
  line.lineTo(...p(479.2, 460.6, 498.7))
  line.quadraticCurveTo(...p(484.5, 460.8, 498), ...p(488.2, 465.7, 496.7))
  line.quadraticCurveTo(...p(492.3, 468.1, 495.3), ...p(495.2, 465.7, 493.3))
  line.lineTo(...p(493.4, 470.6, 495.7))
  const outer = side < 0 ? 513 : 504
  line.quadraticCurveTo(...p(outer - 3, 476.8, 495.6), ...p(outer, 478.6, 492.3))
  line.quadraticCurveTo(...p(outer - 6, 480.0, 497.1), ...p(497.5, 487.5, 500.0))
  line.quadraticCurveTo(...p(493.6, 498.4, 501.6), ...p(491.0, 501.8, 502.1))
  line.bezierCurveTo(...p(493.0, 491.3, 500.5), ...p(493.7, 482.9, 500.7), ...p(485.0, 477.3, 502.9))
  line.bezierCurveTo(...p(466, 465.9, 508.2), ...p(438.8, 466.3, 508.2), ...p(417, 477.0, 503))
  const ink = ctx.createLinearGradient(415, 0, 504, 0)
  ink.addColorStop(0, '#471f24')
  ink.addColorStop(0.18, '#1a0f13')
  ink.addColorStop(0.58, '#0e0b10')
  ink.addColorStop(0.84, '#1b1016')
  ink.addColorStop(1, '#4b2025')
  ctx.fillStyle = ink
  ctx.fill(line)
}

function createEye(parent, side) {
  const { x, y, width, height, scale } = eyeBox
  const iris = drawing(width * scale, height * scale, ctx => {
    ctx.scale(scale, scale)
    ctx.translate(-x, -y)
    paintIris(ctx, side)
  })
  const map = illustration(iris.width, iris.height, () => {})
  const ctx = map.image.getContext('2d')
  ctx.scale(scale, scale)
  ctx.translate(-x, -y)
  const sclera = new Path2D('M417 477 Q448 459 481 469 Q496 473 496 484 Q492 502 478 517 Q469 527 451 526 Q434 525 428 516 Q419 504 418 491Z')
  const white = ctx.createLinearGradient(0, 467, 0, 518)
  white.addColorStop(0, '#c8b9c8')
  white.addColorStop(0.54, '#fffefd')
  white.addColorStop(1, '#fff8f2')
  const geometry = surface(32, 28, (u, v) => {
    const px = side > 0 ? x + u * width : 776 - (x + (1 - u) * width)
    const py = y + (1 - v) * height
    const fx = faceX(px), fy = faceY(py)
    return [fx, fy, depth(fx, fy) + 0.0045]
  })
  if (side < 0) {
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
  }
  const eye = new Mesh(geometry, new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
  eye.name = side > 0 ? 'EyeRight' : 'EyeLeft'
  parent.add(eye)
  let lastBlink, lastX, lastY, lastSmile
  return (value, gazeX, gazeY, expression) => {
    // Keep the highlights on the iris. Only upload a new texture when a painted
    // feature has moved by at least one texel on the original illustration.
    const blink = Math.round(limit(value) * 40) / 40
    const dx = Math.round(side * gazeX * 6 * scale) / scale
    const dy = Math.round(-gazeY * 4 * scale) / scale
    const smile = blink > 0 ? Math.round(expression * 20) / 20 : 0
    if (lastBlink === blink && lastX === dx && lastY === dy && lastSmile === smile) return
    lastBlink = blink
    lastX = dx
    lastY = dy
    lastSmile = smile
    ctx.clearRect(x, y, width, height)
    if (blink < 1) {
      // The upper lid descends over a stationary pupil. The lower lid travels a
      // shorter distance to meet it, leaving just the inked lash on full closure.
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(411, mix(475.7, 501, blink))
      ctx.bezierCurveTo(439, mix(455, 505 - 24 * smile, blink), 478, mix(457.7, 506 - 24 * smile, blink), 507, mix(480, 496.4, blink))
      ctx.lineTo(507, mix(531, 497, blink))
      ctx.quadraticCurveTo(457, mix(538, 510 - 38 * smile, blink), 411, mix(529, 501.2, blink))
      ctx.closePath()
      ctx.clip()
      ctx.clip(sclera)
      ctx.fillStyle = white
      ctx.fillRect(x, y, width, height)
      ctx.drawImage(iris, x + dx, y + dy, width, height)
      ctx.restore()
    }
    ctx.save()
    ctx.translate(0, blink * 8.5)
    ctx.globalAlpha = 1 - blink * 0.74
    fill(ctx, '#caa0a0', 'M418.5 455 Q432.4 445.3 449.7 450.9 Q433.4 448.5 418.5 455Z')
    ctx.restore()
    fill(ctx, '#30253a', 'M416 408.5 Q427 401.5 442 406 Q461 409.5 470.3 417.8 Q455 411.0 442 409.4 Q427.1 406.2 416 410.4Z')
    lashes(ctx, blink, side, smile)
    map.needsUpdate = true
  }
}

function createMouth(parent) {
  const centerX = faceX(384.4), centerY = faceY(544.4)
  const centerZ = depth(centerX, centerY)
  function lip(u, v, jaw, round, stretch, smile = 0) {
    const q = u * 2 - 1
    const curve = Math.max(0, 1 - q * q)
    const px = 384.4 + q * (4.4 + 20.4 * jaw - 2.9 * round + 11.4 * stretch + 11.6 * smile)
    const baseline = 545.25 - 1.65 * curve - 7.0 * jaw - 1.7 * stretch * q * q + smile * (3.6 - 9.5 * q * q)
    const upper = baseline - (0.97 + 5.8 * jaw + 2.7 * round + stretch + 0.67 * smile) * curve ** 0.40
    const lower = baseline + (0.75 + 24.0 * jaw + 2.8 * round + 1.7 * stretch) * curve ** 0.71
    const x = faceX(px), y = faceY(mix(lower, upper, v))
    return [x, y, depth(x, y) + 0.007]
  }
  const meshShape = (weights, paint) => surface(32, 20, (u, v) => lip(u, v, ...weights), paint)
  const closedInk = '#695852'
  const geometry = meshShape([0, 0, 0], () => closedInk)
  geometry.morphAttributes.position = []
  geometry.morphAttributes.color = []
  for (const weights of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0, 1]]) {
    const target = meshShape(weights, (u, v) => {
      const tongue = limit((0.59 - 0.47 * (2 * u - 1) ** 2 - v) * 13)
      const inside = colorMix('#a66a71', '#eda19c', tongue)
      const edge = limit(Math.min(u, 1 - u) * 32) * limit(Math.min(v, 1 - v) * 12)
      return colorMix(closedInk, colorMix('#754d50', inside, edge), weights[0] + 0.46 * weights[1] + 0.43 * weights[2])
    })
    geometry.morphAttributes.position.push(target.attributes.position)
    geometry.morphAttributes.color.push(target.attributes.color)
    target.dispose()
  }
  const mouth = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false }))
  mouth.name = 'Mouth'
  parent.add(mouth)

  // The profile drawing places the lip farther onto the visible cheek. Project
  // every deformed lip vertex back onto the measured skin, including mid-vowel.
  const extent = { left: -0.46, bottom: -0.66, width: 0.92, height: 0.25 }
  const columns = 112, rows = 64, samples = new Uint8Array(columns * rows)
  for (let j = 0; j < rows; j++) {
    const y = extent.bottom + (j + 0.5) * extent.height / rows
    for (let i = 0; i < columns; i++) {
      const x = extent.left + (i + 0.5) * extent.width / columns
      samples[j * columns + i] = Math.round(255 * limit(depth(x, y)))
    }
  }
  const skinDepth = new DataTexture(samples, columns, rows, RedFormat)
  skinDepth.minFilter = skinDepth.magFilter = LinearFilter
  skinDepth.needsUpdate = true
  const offset = new Vector2(), azimuth = new Vector2(0, 1)
  mouth.material.onBeforeCompile = shader => {
    shader.uniforms.lipOffset = { value: offset }
    shader.uniforms.lipAzimuth = { value: azimuth }
    shader.uniforms.skinDepth = { value: skinDepth }
    shader.vertexShader = `
      uniform vec2 lipOffset;
      uniform vec2 lipAzimuth;
      uniform sampler2D skinDepth;
      float lipDepth(vec2 point) {
        vec2 uv = (point - vec2(${extent.left}, ${extent.bottom})) / vec2(${extent.width}, ${extent.height});
        return texture2D(skinDepth, uv).r;
      }
      ${shader.vertexShader}`
    shader.vertexShader = shader.vertexShader.replace('#include <morphtarget_vertex>', `
      #include <morphtarget_vertex>
      vec2 center = vec2(${centerX}, ${centerY}) + lipOffset;
      float turn = abs(lipOffset.y) / .016;
      transformed.y += lipOffset.y;
      if (turn > .001) {
        // Reproject the illustrated aperture along the viewing ray. Its two
        // corners stay on the cheek even as the jaw recedes below the nose.
        vec2 screenRight = vec2(lipAzimuth.y, -lipAzimuth.x);
        float midZ = lipDepth(center) + .64 * (transformed.y - center.y);
        float target = dot(vec2(center.x, midZ), screenRight)
          + (transformed.x - float(${centerX})) * mix(1., .50, turn);
        float low = lipAzimuth.x > 0. ? mix(-.20, .018, turn) : -.45;
        float high = lipAzimuth.x > 0. ? .45 : mix(.20, -.018, turn);
        for (int i = 0; i < 9; i++) {
          float x = (low + high) * .5;
          float projection = dot(vec2(x, lipDepth(vec2(x, transformed.y))), screenRight);
          if (projection < target) low = x; else high = x;
        }
        transformed.x = mix(transformed.x + lipOffset.x, (low + high) * .5, smoothstep(0., .16, turn));
      }
      transformed.z = lipDepth(transformed.xy) + .007;
    `)
  }
  mouth.material.addEventListener('dispose', () => skinDepth.dispose())
  const view = new Vector3(), local = new Matrix4()
  const anchor = new Vector3(centerX, centerY, centerZ)
  mouth.onBeforeRender = (_renderer, _scene, camera) => {
    if (camera.isOrthographicCamera) {
      camera.getWorldDirection(view).negate().transformDirection(local.copy(parent.matrixWorld).invert())
    } else {
      parent.worldToLocal(camera.getWorldPosition(view)).sub(anchor).normalize()
    }
    const turn = smoothstep(0.52, 1, Math.abs(view.x)) ** 1.5
    offset.set(0.235 * Math.sign(view.x) * turn, -0.016 * turn)
    azimuth.set(view.x, Math.max(0, view.z)).normalize()
  }
  return (weights, fallback, smile) => {
    const closure = 1 - (weights?.[1] ?? 0)
    mouth.morphTargetInfluences[0] = weights ? limit(weights[0] + weights[7] * 0.48 + weights[6] * 0.18) * closure : fallback
    mouth.morphTargetInfluences[1] = weights ? limit(weights[2] + weights[3]) * closure : 0
    mouth.morphTargetInfluences[2] = weights ? limit(weights[4] + weights[5] * 0.42 + weights[8] * 0.28) * closure : 0
    mouth.morphTargetInfluences[3] = smile * (1 - 0.56 * fallback)
  }
}

export function face(kit, head) {
  const blush = createSkin(head)
  for (const side of [-1, 1]) {
    kit.bead(head, [side * 0.728, -0.394, -0.045], [0.096, 0.113, 0.114], '#ffede1')
    kit.bead(head, [side * 0.807, -0.392, -0.038], [0.024, 0.069, 0.066], '#eeaba2')
    kit.bead(head, [side * 0.812, -0.423, -0.020], [0.025, 0.042, 0.041], '#ffd9c9')
  }
  return { blush, eyes: [-1, 1].map(side => createEye(head, side)), mouth: createMouth(head) }
}
