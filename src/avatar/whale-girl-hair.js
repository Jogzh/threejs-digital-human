import {
  DoubleSide, Float32BufferAttribute, MathUtils, MeshBasicMaterial, Skeleton, SkinnedMesh, Uint8BufferAttribute,
} from 'three'
import { colorMix, group, limit, mix, modelParts, surface, sweep, tau } from './whale-girl-geometry.js'
import { fringe } from './whale-girl-fringe.js'

const indigo = '#2b376a', cobalt = '#4c60a0', cornflower = '#789ddd'
const ink = '#171c38', cream = '#fff9fa', laceShadow = '#c5b8ce'
const capWidth = .898, capHeight = .833, capDepth = .912
const capY = -.009, capZ = -.097

function headband(kit, head) {
  const arc = (u, raise, zOffset) => {
    const a = mix(-1.51, 1.51, u), s = Math.sin(a), c = Math.cos(a)
    const z = .020 - .137 * s * s + zOffset
    const radius = Math.sqrt(1 - ((z - capZ) / capDepth) ** 2)
    return [s * (capWidth * radius + raise), capY + c * (capHeight * radius + raise), z]
  }
  const band = (u, v) => arc(u, .019 + .032 * Math.sin(v * Math.PI) - .025 * v ** 4,
    (.147 * v - .034) * (.5 + .5 * Math.sin(Math.PI * u)))
  kit.add(head, surface(100, 10, band, (u, v) => {
    if (v < .06 || v > .94) return ink
    return colorMix('#2b3054', '#4e5891', .86 * Math.sin(v * Math.PI))
  }))

  // Gather the lace at the band and round its outer edge in profile.
  const petals = 10
  const pleat = u => Math.abs(Math.sin(petals * Math.PI * u)) ** .67
  const lace = (u, v) => {
    const petal = pleat(u), envelope = Math.sin(Math.PI * u) ** .4
    const rise = (.077 + .100 * petal) * v * envelope
    const z = -.027 - (.137 + .035 * petal) * v * envelope
    return arc(u, .012 + rise, z)
  }
  kit.add(head, surface(200, 16, lace, (u, v) => {
    const hole = Math.hypot(Math.cos(petals * Math.PI * u) * .52, v - .38)
    const eyelet = Math.exp(-(((hole - .154) / .054) ** 2))
    const folded = (1 - v) ** 2 * .47 + (1 - pleat(u)) ** 3 * .51
    if (v > .985) return '#463754'
    return colorMix(cream, laceShadow, folded + .94 * eyelet)
  }))
  kit.add(head, surface(200, 6, (u, v) => {
    const [x, y, z] = lace(u, 1)
    const edge = .006 * Math.cos(v * tau)
    return [x + edge * x, y + edge * y, z + .006 * Math.sin(v * tau)]
  }), '#322b41')
  for (let i = 0; i < petals; i++) {
    for (const shift of [-.28, -.14, 0, .14, .28]) {
      const u = (i + .5 + shift) / petals
      kit.bead(head, lace(u, .80), [.006, .006, .007], '#cbbcd1')
    }
  }
}

function templeBow(kit, head, side) {
  const front = side > 0
  const bow = group(head, front ? 'TempleBow' : 'FarTempleBow', side * .903, .044, front ? -.048 : -.165)
  bow.rotation.set(0, side * (front ? .84 : 1.14), side * .07)
  const size = front ? .210 : .177
  for (const sign of [-1, 1]) {
    const loop = (u, v, z) => {
      const end = .045 + .955 * (1 - .18 * (2 * v - 1) ** 4) * u
      const height = (2 * v - 1) * (.12 + .38 * Math.sin(u * 1.80)) + .065 * u
      const roll = .18 * Math.sin(Math.PI * u) + .09 * Math.cos(tau * v) * (1 - u)
      const lift = side === -sign ? .038 * Math.sin(Math.PI * u) + .056 * u : 0
      return [sign * size * end, size * height, z + size * roll + lift]
    }
    kit.add(bow, surface(20, 14, (u, v) => loop(u, v, .009), (u, v) => {
      if (u > .96 || v < .072 || v > .928) return ink
      const crease = Math.exp(-(((v - .52) / .15) ** 2)) * (1 - u) ** .67
      const shine = Math.exp(-(((u - .75) / .065) ** 2 + ((v - .76) / .10) ** 2))
      const satin = colorMix('#4487c4', '#8dd9f5', u * .55 + .28 * v)
      return colorMix(colorMix(satin, '#24538b', crease), '#ecffff', shine)
    }))
    // The return inside each loop is visible as the head turns away.
    const returnDepth = u => -.010 - .040 * Math.sin(Math.PI * u) - .010 * u
    kit.add(bow, surface(18, 9, (u, v) => loop(u, v, returnDepth(u))), '#527fab')
    for (const v of [0, 1]) kit.add(bow, surface(18, 3, (u, t) => loop(u, v, mix(returnDepth(u), .009, t))), ink)
    kit.add(bow, surface(10, 3, (v, t) => loop(1, v, mix(returnDepth(1), .009, t))), '#315982')
    kit.add(bow, surface(14, 9, (u, v) => [sign * size * (.03 + .45 * u + .42 * v * u),
      -size * (.11 + .76 * u - .24 * v * u), .006 + .011 * Math.sin(Math.PI * v)],
    (u, v) => u > .92 || v < .07 || v > .93 ? ink : colorMix('#315f9d', '#78bfe8', u)))
  }
  kit.bead(bow, [0, 0, .037], [.037, .043, .030], '#714226')
  kit.bead(bow, [0, .004, .052], [.031, .034, .023], '#e4a966')
  kit.bead(bow, [-.009, .013, .073], [.013, .012, .004], '#fff2be')
}

function earFin(kit, head, side) {
  const fin = group(head, side > 0 ? 'FinRight' : 'FinLeft', side * .797, .006, -.070)
  // The fin folds back along the skull. The white fans widen near the root
  // and converge in a single upturned point in both profile and front view.
  const wing = (u, v, zOffset = 0) => {
    const span = 1 - (1 - u) ** 1.2
    const x = -.11 + (side > 0 ? .554 : .498) * span
    const top = mix(.071, -.254, u) - .067 * Math.sin(Math.PI * u)
    const width = (.35 + .082 * Math.sin(Math.PI * u)) * (1 - u) ** .62
    const lobe = Math.abs(Math.sin(4 * Math.PI * u)) ** .68
    const scallop = .029 * lobe * Math.sin(Math.PI * u) ** .5
    const z = .018 - .580 * u + .079 * Math.sin(Math.PI * u) + .023 * Math.sin(Math.PI * v)
    return [side * (x + .049 * v * (1 - u)), top - width * v - scallop * v ** 3, z + zOffset]
  }
  for (const z of [-.025, .016]) {
    kit.add(fin, surface(72, 20, (u, v) => wing(u, v, z), (u, v) => {
      const fan = u + .080 * (1 - v) * (1 - u)
      const lobe = Math.abs(Math.sin(4 * Math.PI * fan)) ** .74
      const seam = .52 + lobe * .074 + .21 * u
      if (v < .048 || v > .968) return ink
      if (v < seam) return colorMix('#242b54', '#43518c', .52 + .30 * v + .11 * Math.cos(Math.PI * u))
      const fold = (1 - lobe) ** 4 * .66 + .33 * Math.exp(-13 * (v - seam))
      return colorMix('#f0f0ff', '#969fc5', fold)
    }))
  }
  for (const v of [0, 1]) kit.add(fin, surface(72, 2, (u, t) => wing(u, v, mix(-.025, .016, t))), ink)
  return fin
}

function mantle(kit, hair) {
  const crown = .43
  // The tips turn to one side, with deeper clefts between the locks below
  // the shoulders. The two outer edges recede behind the ears and sleeves.
  const position = (u, v) => {
    const angle = tau * u, sideAngle = Math.acos(Math.cos(angle))
    const rear = MathUtils.smoothstep(sideAngle, 1.31, 1.77)
    const capEnd = 1 + .63 * rear + .11 * Math.sin(angle) ** 2
    const t = 1 - v
    if (t <= crown) {
      const phi = Math.max(.0001, capEnd * t / crown)
      return [capWidth * Math.sin(phi) * Math.sin(angle), capY + capHeight * Math.cos(phi),
        capZ + capDepth * Math.sin(phi) * Math.cos(angle)]
    }
    const k = (t - crown) / (1 - crown)
    const wave = Math.sin(7 * angle + .39 * Math.sin(3 * angle))
    const curl = Math.sin(Math.PI * k * 2.6 + angle * 1.8)
    const bend = .070 * k * curl - .105 * k ** 5
    const flow = angle + bend * rear
    const depth = limit((1.97 - sideAngle) / .40) * rear
    const spread = .106 * Math.sin(k * Math.PI * 1.45) ** 2 - .070 * Math.sin(k * Math.PI)
    const scallop = Math.abs(wave) ** .59
    const fold = ((.087 * scallop + .036 * curl) * k ** 2 + spread - .099 * k ** 10) * rear
    const rx = capWidth * Math.sin(capEnd) + fold
    const rz = capDepth * Math.sin(capEnd) + fold - .084 * k * rear
    const length = rear * (1.24 + .078 * Math.cos(angle * 2) + .193 * scallop * k ** 3) + .012
    return [rx * Math.sin(flow), capY + capHeight * Math.cos(capEnd) - k * length,
      capZ + rz * Math.cos(flow) - .103 * k * rear - .178 * depth * Math.sin(Math.PI * k)]
  }
  kit.add(hair, surface(176, 56, position, (u, v) => {
    const angle = u * tau, k = limit((1 - v - crown) / (1 - crown))
    const fold = Math.abs(Math.sin(7 * angle + .39 * Math.sin(3 * angle)))
    const length = k * MathUtils.smoothstep(Math.acos(Math.cos(angle)), 1.31, 1.77)
    const base = colorMix(indigo, cobalt, 1 - .38 * length + .42 * fold * length)
    const strand = .72 * length ** 2 * Math.max(0, 1 - fold) ** 6
    const tip = colorMix(base, cornflower, length ** 2 * (.77 + .23 * fold))
    return colorMix(tip, '#293865', strand)
  }))
  // Thin, tapering partings follow the surface, including while it bends.
  for (const [start, end, from, to, bulge] of [
    [.493, .514, .46, .19, -.010], [.514, .505, .40, .23, .004],
    [.598, .606, .46, .20, .007], [.382, .364, .29, .03, -.019],
    [.445, .452, .27, .01, .019], [.565, .583, .23, .01, -.013],
  ]) {
    kit.add(hair, surface(2, 24, (u, v) => {
      const strand = mix(start, end, v) + bulge * Math.sin(v * Math.PI)
      const angle = strand + (u - .5) * .005 * Math.sin(v * Math.PI)
      const [x, y, z] = position(angle, mix(from, to, v))
      return [x * 1.004, y, z * 1.005]
    }, (u, v) => colorMix('#263461', '#5167a5', .36 + .5 * v)))
  }
  for (const side of [-1, 1]) {
    for (const [theta, phi, wide, tall] of [[.68,1.05,.071,.068],[.78,1.03,.046,.053],[.56,1.11,.038,.032],[.50,1.13,.019,.019]]) {
      kit.add(hair, surface(16, 4, (u, v) => {
        const a = Math.PI + side * (theta + Math.cos(tau * u) * wide * v)
        const p = phi + (Math.sin(tau * u) * tall - .037 * Math.cos(tau * u)) * v
        return [(capWidth+.004)*Math.sin(p)*Math.sin(a),capY+(capHeight+.004)*Math.cos(p),capZ+(capDepth+.004)*Math.sin(p)*Math.cos(a)]
      }), '#8190c9')
    }
  }
}

function lowerWaves(kit, hair) {
  // From back to front: an escaping fine strand, a flared curl and a loop
  // that crosses in front of it. Their depth leaves room for the upper arm.
  const stray = [[.68,-.18,-.28,.063,.048],[.84,-.45,-.46,.037,.032],[1.008,-.66,-.71,.025,.020],
    [1.073,-.84,-.86,.024,.020],[1.01,-.98,-.76,.022,.018],[.84,-1.035,-.50,.002,.002]]
  const lock = [[.62,-.11,-.24,.10,.06],[.67,-.52,-.29,.132,.125],[.75,-.79,-.335,.155,.14],
    [.85,-1.08,-.48,.178,.154],[.88,-1.248,-.55,.162,.15],[.975,-1.358,-.64,.094,.078],
    [1.11,-1.337,-.74,.056,.035],[1.156,-1.229,-.79,.001,.001]]
  const curl = [[.62,-.48,-.35,.095,.08],[.652,-.91,-.31,.144,.135],[.691,-1.191,-.31,.155,.136],
    [.748,-1.353,-.326,.133,.125],[.854,-1.468,-.30,.082,.066],[.984,-1.511,-.274,.045,.035],
    [1.065,-1.47,-.23,.001,.001]]
  const loop = [[.67,-.21,-.22,.092,.075],[.752,-.59,-.245,.078,.067],[.884,-.774,-.31,.062,.054],
    [1.075,-.911,-.56,.051,.044],[1.136,-1.066,-.67,.046,.043],[1.071,-1.21,-.57,.042,.039],
    [.954,-1.236,-.42,.036,.033],[.894,-1.174,-.35,.001,.001]]
  for (const side of [-1, 1]) {
    for (const [knots, offset] of [[stray,.023],[curl,-.028],[lock,.019],[loop,.041]]) {
      const shape = knots.map(([x,y,z,w,d]) => [side * x, y + side * offset, z, w, d])
      kit.add(hair, sweep(shape, { slices: 18, paint: (u, v) => {
        const roll = Math.sin(tau * u + side * .36)
        const depth = knots === stray ? .36 : .70
        const shade = colorMix(indigo, cobalt, depth + .23 * Math.abs(roll) + .079 * side * Math.cos(tau * u))
        const tip = colorMix(shade, cornflower, depth * MathUtils.smoothstep(v, .21, .88))
        return colorMix(tip, '#263569', (1 - Math.abs(roll)) ** 7 * .45)
      } }))
    }
  }
}

function flowingHair(head, back) {
  const parts = modelParts(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false }))
  const bundle = group(head, 'Locks')
  mantle(parts, bundle)
  lowerWaves(parts, bundle)
  parts.finish()
  const { geometry, material } = bundle.children[0]
  bundle.removeFromParent()

  // Both joints share the same bind pose. The crown stays with the skull,
  // while the ends can lag behind a nod or turn without opening a seam.
  const positions = geometry.getAttribute('position')
  const joints = new Uint8BufferAttribute(positions.count * 4, 4)
  const weights = new Float32BufferAttribute(positions.count * 4, 4)
  for (let i = 0; i < positions.count; i++) {
    const follow = MathUtils.smoothstep(-positions.getY(i), .17, 1.32)
    joints.setXYZW(i, 0, 1, 0, 0)
    weights.setXYZW(i, 1 - follow, follow, 0, 0)
  }
  geometry.setAttribute('skinIndex', joints)
  geometry.setAttribute('skinWeight', weights)
  const locks = new SkinnedMesh(geometry, material)
  locks.name = 'FlowingHair'
  head.add(locks)
  head.updateWorldMatrix(true, false)
  back.updateWorldMatrix(true, false)
  locks.bind(new Skeleton([head, back]), head.matrixWorld)
  geometry.addEventListener('dispose', () => locks.skeleton.dispose())
}

export function hair(head, back) {
  const kit = modelParts(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false }))
  const crown = group(head, 'Hair')
  flowingHair(head, back)
  fringe(kit, crown)
  headband(kit, crown)
  const fins = [-1, 1].map(side => {
    kit.bead(crown, [side * .684, -.117, -.106], [.174, .25, .23], '#404f87')
    templeBow(kit, crown, side)
    return earFin(kit, crown, side)
  })
  const tuft = group(crown, 'CrownCurl', -.018, .8, -.009)
  kit.add(tuft, sweep([[0,0,0,.009,.015],[.013,.188,-.009,.023,.024],[-.044,.295,.021,.043,.043],
    [-.156,.335,.124,.034,.035],[-.305,.295,.262,.028,.030],[-.425,.208,.388,.029,.026],
    [-.485,.112,.455,.023,.02],[-.470,.067,.463,.002,.003]],
  { slices: 20, paint: (u,v) => colorMix(ink, '#6d81c1', .07 + .78 * limit(Math.cos(tau*u-.45)) + .04*v) }))
  kit.finish()
  return { tuft, fins }
}
