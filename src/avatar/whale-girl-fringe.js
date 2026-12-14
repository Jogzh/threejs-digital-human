import {
  CanvasTexture, DoubleSide, MathUtils, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, SRGBColorSpace, Vector2,
} from 'three'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { colorMix, limit, mix, surface } from './whale-girl-geometry.js'
import { depth as faceDepth } from './whale-girl-face.js'

// Curves share the front drawing's proportion grid. The central fan and the two
// cheek locks have separate cut edges, returns and depths around the temples.
const center = `M 162 214 Q 183 126 261 99 Q 289 89 326 103 Q 384 116 408 213
  L 402 332 C 376 314 343 268 331 233 C 334 286 324 316 303 339
  Q 307 350 314 357 Q 299 358 283 350 Q 281 355 272 358 L 277 347
  Q 258 333 248 315 Q 254 341 267 354 Q 248 348 239 335
  C 225 313 220 280 218 246 C 205 277 184 319 164 337 Z`
const left = `M 256 94 Q 279 95 290 106 Q 264 131 246 152
  C 224 178 219 212 218 247 C 205 282 183 324 165 337
  C 169 367 182 389 197 395 Q 191 401 174 394 Q 177 411 190 422
  C 174 422 152 416 137 403 L 150 417 Q 122 405 114 382 L 110 402
  Q 98 385 96 360 Q 93 337 95 293 C 80 324 72 349 89 357
  Q 83 364 75 356 C 59 347 66 312 76 280 C 94 226 124 173 163 139 Q 207 102 256 94 Z`
const right = `M 287 104 Q 310 91 326 95 C 397 106 449 162 463 240
  C 473 296 483 360 448 411 L 453 387 Q 443 410 417 423 L 427 410
  Q 404 424 376 426 Q 391 413 395 395 Q 381 405 367 400
  C 386 390 397 361 401 332 C 402 267 376 170 321 131 Q 300 119 287 104 Z`
const curlLeft = `M 132 373 C 141 405 162 419 162 451 Q 167 477 143 479
  Q 151 497 178 487 L 169 501 Q 198 490 199 464 C 205 436 189 414 183 393 Z`
const curlRight = `M 402 389 C 392 408 383 431 379 454 Q 375 476 388 489
  L 385 475 Q 388 497 408 496 Q 427 498 434 484 Q 415 491 416 473
  C 417 451 447 438 453 395 Z`

function tint(ctx, colour, path, width = 0) {
  const line = new Path2D(path)
  if (width) {
    ctx.lineWidth = width
    ctx.strokeStyle = colour
    ctx.stroke(line)
  } else {
    ctx.fillStyle = colour
    ctx.fill(line)
  }
}

function paintLocks() {
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 864
  const ctx = canvas.getContext('2d')
  ctx.scale(2, 2)
  ctx.translate(-48, -80)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const gradient = (stops, start, end) => {
    const g = ctx.createLinearGradient(0, start, 0, end)
    for (const [at, colour] of stops) g.addColorStop(at, colour)
    return g
  }
  const base = gradient([[0, '#485b99'], [.27, '#5063a3'], [.61, '#5566a7'], [1, '#52619d']], 95, 418)
  ctx.fillStyle = base
  ctx.fillRect(48, 80, 450, 432)
  const blueEnds = gradient([[0, '#28376b'], [.27, '#465d9d'], [.78, '#638acc'], [1, '#80a6e2']], 395, 495)
  for (const curl of [curlLeft, curlRight]) {
    tint(ctx, blueEnds, curl)
    tint(ctx, '#171d40', curl, 3.0)
  }
  const tip = gradient([[0, '#4c5e9e'], [.49, '#5162a2'], [.70, '#5c6bab'], [.89, '#747cb2'], [1, '#8488bc']], 108, 356)
  tint(ctx, tip, center)
  // Frontal outlines taper into the broad unbroken crown above the face.
  tint(ctx, '#1d2144', `M 218 245 C 222 287 226 321 245 342 Q 253 350 267 354
    Q 255 340 248 315 Q 258 336 277 347 L 272 358 Q 278 358 283 350 Q 298 357 314 357
    Q 307 349 303 339 Q 331 301 331 233`, 2.4)
  tint(ctx, '#46568e', 'M 287 292 Q 292 332 314 357 Q 301 345 295 329 Z')
  tint(ctx, '#3f4b81', 'M 240 268 Q 243 317 267 354 Q 249 332 244 312 Z')
  tint(ctx, base, left)
  tint(ctx, base, right)
  tint(ctx, '#3e4f8e', 'M 173 397 Q 119 377 121 315 Q 113 384 150 417 L 137 403 Q 160 419 190 422 Z')
  tint(ctx, '#3d508d', 'M 396 394 Q 430 382 444 337 Q 445 385 421 407 Q 440 399 452 382 Q 427 415 377 426 Z')
  tint(ctx, '#1c2143', 'M 250 150 C 216 183 221 230 218 247 C 207 275 181 328 165 337 C 170 368 182 390 197 395 Q 188 400 174 394 Q 177 411 190 422 Q 162 420 137 403 L 150 417 Q 119 404 113 381 L 110 402 Q 91 377 95 293 C 83 320 72 347 89 357 Q 81 363 74 353 C 59 341 69 299 78 274', 2.9)
  tint(ctx, '#171e3e', 'M 321 131 C 379 172 405 266 401 332 Q 391 385 367 400 Q 377 406 394 397 Q 390 412 376 426 Q 402 425 426 410 L 417 423 Q 443 412 454 386 L 448 411 Q 475 375 470 317', 2.9)
  tint(ctx, '#273462', 'M 275 129 Q 254 107 230 130 Q 210 149 192 179 Q 231 130 275 129 Z')
  tint(ctx, '#192345', 'M 275 129 Q 257 110 242 122 Q 225 131 210 155 Q 245 116 260 124 Z')
  tint(ctx, '#293764', 'M 300 128 Q 325 107 347 138 Q 360 153 370 171 Q 341 131 300 128 Z')
  tint(ctx, '#1b2349', 'M 300 128 Q 323 110 338 131 Q 347 139 355 151 Q 326 118 316 123 Z')
  tint(ctx, '#39467a', 'M 258 98 Q 280 102 284 116 Q 276 112 271 107 Q 286 112 307 102 Q 286 108 282 103 Z')
  const lines = [
    'M 163 337 Q 152 246 192 179 Q 159 245 163 311 Q 166 280 177 265 Q 166 295 163 337 Z',
    'M 219 250 Q 217 192 247 152 Q 223 192 219 250 Z',
    'M 331 244 Q 333 211 320 178 Q 329 215 331 244 Z',
    'M 401 330 Q 400 242 370 189 Q 398 253 398 302 Q 383 276 370 257 Q 385 296 401 330 Z',
    'M 113 382 Q 103 346 112 298 Q 107 354 117 384 Z',
    'M 174 395 Q 151 381 144 350 Q 150 389 174 395 Z',
    'M 395 395 Q 418 379 426 348 Q 422 375 407 390 Z',
    'M 454 387 Q 463 361 460 323 Q 459 364 449 385 Z',
  ]
  for (const path of lines) tint(ctx, '#38477d', path)
  tint(ctx, '#687bb6', 'M 143 473 Q 164 483 162 452 Q 171 481 143 480 Z')
  tint(ctx, '#80a4dd', 'M 383 456 Q 380 483 396 489 Q 387 487 383 480 Z')
  // Small broken reflections run across the locks at different heights.
  const glints = [[157,177,7,23,.66],[167,187,5,14,.6],[196,198,4,12,.48],[207,204,2,6,.45],
    [238,210,2.4,8,.12],[257,213,9,21,.13],[270,215,7,15,.16],[291,215,5.6,13,.10],[309,210,4.2,7.6,-.12],
    [350,198,4.5,12,-.36],[357,201,5,11,-.44],[398,183,4.1,10,-.48],[410,173,5,20,-.62]]
  for (const [x,y,rx,ry,r] of glints) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, r, 0, Math.PI * 2)
    ctx.fillStyle = '#8293cf'
    ctx.fill()
  }
  // Fine eyebrow shadows show through the two little V-shaped openings in the fringe.
  tint(ctx, '#353853', 'M 188 278 Q 205 268 218 267 L 218 270 Q 203 272 188 278 Z')
  tint(ctx, '#383854', 'M 316 269 Q 326 262 340 267 Q 355 269 371 279 Q 350 269 331 269 Q 322 269 317 271 Z')
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function shellDepth(px, py, middle) {
  const x = (px - 280) / 235
  const y = (280 - py) / 235
  // The side view has a rounded crown, a projecting fringe over the eyes,
  // then a return behind the jaw. The temples continue around both cheeks.
  const ring = Math.sqrt(Math.max(.015, 1 - (Math.max(0, y + .02) / .866) ** 2))
  const crossSection = Math.max(.015, 1 - (x / (.938 * ring)) ** 2)
  const dome = -.042 + .868 * ring * Math.sqrt(crossSection)
  const across = Math.abs((px - 288) / 235)
  const turn = limit((py - 166) / 132)
  const cheek = .070 * Math.exp(-(((py - 394) / 31) ** 2))
  const temple = .720 - .875 * Math.min(across, .55) - .36 * Math.max(0, across - .55)
    + cheek + .089 * MathUtils.smoothstep(py, 418, 488)
  const tipReturn = .070 * MathUtils.smoothstep(py, 280, 357)
  const forelock = .808 - .61 * Math.hypot(across, .055) - tipReturn
  const z = mix(dome, middle ? forelock : temple, turn * turn * (3 - 2 * turn))
  const skin = faceDepth((px - 288) / 235, y)
  return Math.max(skin + .026, z)
}

function meshLock(kit, parent, path, lift, name, material) {
  const middle = path === center
  const curl = path === curlLeft || path === curlRight
  // The cheek curls come forward of the puff sleeves as they fall. Keeping the
  // root tucked under the fringe gives the chin room to dip between them.
  const depth = (x, y) => shellDepth(x, y, middle) + lift + (curl ? .155 * MathUtils.smoothstep(y, 391, 443) : 0)
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  outline.setAttribute('d', path)
  const length = outline.getTotalLength()
  const count = Math.ceil(length / 3.5)
  const border = Array.from({ length: count }, (_, i) => {
    const p = outline.getPointAtLength(length * i / count)
    return new Vector2(p.x, p.y)
  })
  const flat = new ShapeGeometry(new Shape(border))
  const curved = new TessellateModifier(16, 12).modify(flat)
  flat.dispose()
  const position = curved.attributes.position
  const uv = curved.attributes.uv
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i)
    uv.setXY(i, (x - 48) / 450, 1 - (y - 80) / 432)
    position.setXYZ(i, (x - 288) / 235, (280 - y) / 235, depth(x, y))
  }
  curved.computeVertexNormals()
  const mesh = new Mesh(curved, material)
  mesh.name = name
  parent.add(mesh)
  kit.add(parent, surface(count, 3, (u, v) => {
    const { x, y } = border[Math.round(u * count) % count]
    const tip = middle ? 358 : curl ? 497 : 421
    const thickness = (middle ? .048 : .035) * MathUtils.smoothstep(y, 185, 276) * (1 - MathUtils.smoothstep(y, tip - 22, tip))
    return [(x - 288) / 235, (280 - y) / 235, depth(x, y) - thickness * v]
  }, (u, v) => colorMix('#323964', '#485997', v)))
}

function temple(kit, head, side) {
  // Sections from the outer edge of each cheek lock to the hair over the ear.
  // These cross-sections close the band between the front and profile drawings.
  const rings = [[117, 205, 360, .51], [146, 156, 395, .65], [184, 126, 422, .77],
    [221, 109, 447, .85], [265, 102, 456, .895], [306, 102, 461, .897],
    [345, 108, 459, .886], [375, 116, 453, .868], [395, 127, 442, .842], [408, 146, 425, .78]]
  kit.add(head, surface(32, (rings.length - 1) * 4, (u, v) => {
    const step = v * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(step))
    const a = rings[i], b = rings[i + 1], blend = step - i, index = side < 0 ? 1 : 2
    const py = mix(a[0], b[0], blend), px = mix(a[index], b[index], blend)
    const frontX = Math.abs((px - 288) / 235), radius = mix(a[3], b[3], blend)
    const ear = MathUtils.smoothstep(py, 315, 352)
    const x = mix(frontX - .024, radius, Math.sin(u * Math.PI / 1.65))
    const reach = mix(-.375, .048, ear)
    const z = mix(shellDepth(px, py, false) - .025, reach, u)
    const tips = 9 * Math.sin(1.55 * Math.PI * u) - 24 * u ** 2
    return [side * x, (280 - py - tips * v ** 4) / 235, z]
  }, (u, v) => {
    const ridge = MathUtils.smoothstep(v, .39, .95) * (.44 * u + .46 * u ** 8)
    return colorMix('#5062a2', '#242f61', ridge)
  }))
}

export function fringe(kit, head) {
  const material = new MeshBasicMaterial({ map: paintLocks(), side: DoubleSide, toneMapped: false })
  for (const side of [-1, 1]) temple(kit, head, side)
  meshLock(kit, head, curlLeft, -.020, 'LeftCheekCurl', material)
  meshLock(kit, head, curlRight, -.019, 'RightCheekCurl', material)
  meshLock(kit, head, center, .012, 'FringeCenter', material)
  meshLock(kit, head, left, .021, 'FringeLeft', material)
  meshLock(kit, head, right, .024, 'FringeRight', material)
}
