import { DoubleSide, MeshBasicMaterial } from 'three'
import { colorMix, group, limit, mix, modelParts, surface, sweep, tau } from './whale-girl-geometry.js'
import { fringe } from './whale-girl-fringe.js'

const indigo = '#303863', cobalt = '#51619e', cornflower = '#819edb'
const ink = '#1c203c', cream = '#f7f0f2', laceShadow = '#c9bed3'
const capWidth = .901, capHeight = .833, capDepth = .912
const capY = -.009, capZ = -.097

function headband(kit, head) {
  const arc = (u, raise, zOffset) => {
    const a = mix(-1.505, 1.505, u), s = Math.sin(a), c = Math.cos(a)
    const z = -.025 - .115 * s * s + zOffset
    const radius = Math.sqrt(1 - ((z - capZ) / capDepth) ** 2)
    return [s * (capWidth * radius + raise), capY + c * (capHeight * radius + raise), z]
  }
  const pleat = u => .5 + .5 * Math.cos(12 * tau * u)
  const taper = u => Math.sin(Math.PI * u) ** .48
  // The band is fitted to the same ellipsoid as the scalp. The ruffle
  // gradually loses height and gathers at the two temple bows.
  kit.add(head, surface(108, 8, (u, v) => arc(u, .012 + .007 * Math.sin(v * Math.PI),
    (.19 * v - .09) * (.18 + .82 * taper(u))), (u,v) => {
    if (v < .09 || v > .91) return ink
    return colorMix('#363b68', '#555a8c', .65 * Math.sin(v * Math.PI))
  }))
  const lace = (u, v, side) => {
    const petal = pleat(u), envelope = taper(u)
    const height = .011 + (.078 + .082 * petal) * envelope * v
    return arc(u, height + side * .0025, -.030 + (.020 - .122 * v - .031 * petal * v) * envelope + side * .009)
  }
  for (const side of [-1, 1]) {
    kit.add(head, surface(156, 18, (u,v) => lace(u,v,side), (u,v) => {
      const petal = pleat(u)
      const eyelet = Math.exp(-(((v - .24) / .13) ** 2)) * petal ** 5
      const folded = Math.max(0, 1 - v / .69) * (1 - petal) ** 4
      if (v > .970) return '#3b344a'
      return colorMix(colorMix(cream, laceShadow, .79 * folded + .87 * eyelet), '#afa2bd', .30 * (1 - v) ** 2)
    }))
  }
  kit.add(head, surface(156, 2, (u, v) => lace(u, 1, 2*v-1)), '#393448')
  for (let i = 0; i < 12; i++) {
    for (const shift of [-.22, 0, .22]) {
      const u = (i + .5 + shift) / 12
      const p = lace(u, .77, 1.42)
      kit.bead(head, p, [.0065, .0065, .005], '#bdafc6')
    }
  }
}

function earFins(kit, head) {
  for (const side of [-1, 1]) {
    // Upper and lower laminae share an upturned trailing tip. Each lobe in
    // the white underside has a corresponding indigo fold at its inner edge.
    const rootY = side > 0 ? .120 : .076
    const wing = (u, v, zOffset = 0) => {
      const x = .75 + (side > 0 ? .493 : .410) * (1 - (1 - u) ** 1.17)
      const top = mix(rootY, -.235, u) - .070 * Math.sin(Math.PI * u)
      const width = (.388 + .115 * Math.sin(Math.PI * u)) * (1 - u) ** .60
      const lobe = Math.abs(Math.sin(4 * Math.PI * u)) ** .74
      const scallop = .036 * lobe * Math.sin(Math.PI * u) ** .35
      const z = .030 - .66 * u + .098 * Math.sin(Math.PI * u) + .035 * Math.sin(Math.PI * v)
      return [side * x, top - width * v - scallop * v ** 3, z + zOffset]
    }
    for (const z of [-.030, .013]) {
      kit.add(head, surface(80, 22, (u,v) => wing(u,v,z), (u,v) => {
        const lobe = Math.abs(Math.sin(4 * Math.PI * u)) ** .74
        const seam = .65 + lobe * .065
        if (v < .052 || v > .96) return ink
        if (v < seam) return colorMix('#313973', '#47568f', .52 - .26 * v + .18 * Math.cos(Math.PI * u))
        const fold = (1 - lobe) ** 4 * .57 + .23 * Math.exp(-12 * (v - seam))
        return colorMix('#f0edf9', '#9ca3c8', fold)
      }))
    }
    for (const v of [0, 1]) kit.add(head, surface(80, 2, (u,t) => wing(u, v, mix(-.031, .014, t))), ink)

    // The loops round the crown: the forward loop sits closer to the face,
    // the other is fully visible in profile. The far temple has a smaller bow.
    const front = side > 0
    const bow = group(head, front ? 'TempleBow' : 'FarTempleBow', side * (front ? .908 : .899), front ? .048 : .047, front ? -.074 : -.205)
    bow.rotation.set(0, side * (front ? .88 : 1.10), side * .13)
    const size = front ? .195 : .14
    for (const sign of [-1, 1]) {
      const loop = (u, v, z) => {
        const end = .07 + .93 * (1 - .17 * (2 * v - 1) ** 4) * u
        const height = (2 * v - 1) * (.13 + .41 * Math.sin(u * 1.76)) + .065 * u
        const roll = .16 * Math.sin(Math.PI * u) + .09 * Math.cos(tau * v) * (1 - u)
        const reach = front && sign < 0 ? .90 : 1
        const lift = front && sign < 0 ? .036 * Math.sin(Math.PI * u) + .044 * u : 0
        return [sign * size * reach * end, size * height, z + size * roll + lift]
      }
      kit.add(bow, surface(19, 14, (u, v) => loop(u, v, .005), (u, v) => {
        if (u > .97 || v < .07 || v > .93) return ink
        const fold = Math.exp(-(((v - .50) / .14) ** 2)) * (1 - u) ** .65
        return colorMix(colorMix('#5d9fcf', '#8bc8e6', u * .58 + .13 * Math.sin(Math.PI*v)), '#32639e', fold * .87)
      }))
      // Each ribbon doubles back into the knot. Its side wall remains visible
      // when a head turn takes one of the loops edge-on to the viewer.
      const returnDepth = u => -.010 - .040 * Math.sin(Math.PI * u) - .010 * u
      kit.add(bow, surface(18, 9, (u, v) => loop(u, v, returnDepth(u))), '#527fab')
      for (const v of [0, 1]) kit.add(bow, surface(18, 3, (u, t) => loop(u, v, mix(returnDepth(u), .005, t))), '#3c5a82')
      kit.add(bow, surface(10, 3, (v, t) => loop(1, v, mix(returnDepth(1), .005, t))), '#609ac0')
      kit.add(bow, surface(12, 8, (u, v) => [sign * size * (.06 + .40 * u + .32 * v * u),
        -size * (.12 + .63 * u - .19 * v * u), -.008 + .010 * Math.sin(Math.PI * v)],
      (u, v) => u > .93 || v < .1 ? ink : colorMix('#4b79ae', '#74b7d9', u)))
    }
    const clasp = group(bow, 'RibbonClasp', 0, 0, front ? 0 : -.025)
    if (!front) clasp.scale.setScalar(.67)
    kit.bead(clasp, [-.014, 0, .049], [.032, .036, .028], '#805735')
    kit.bead(clasp, [-.017, .005, .065], [.026, .030, .019], '#e7b975')
    kit.bead(clasp, [-.019, .013, .079], [.010, .010, .006], '#f8e4a8')
  }
}

function mantle(kit, head) {
  const crown = .43
  const position = (u, v) => {
    const angle = tau * u, sideAngle = Math.acos(Math.cos(angle))
    const rear = limit((sideAngle - 1.17) / .49)
    const towardBack = rear * rear * (3 - 2 * rear)
    const capEnd = 1.00 + .62 * towardBack + .12 * Math.sin(angle) ** 2
    const t = 1 - v
    if (t <= crown) {
      const phi = Math.max(.0001, capEnd * t / crown)
      return [capWidth * Math.sin(phi) * Math.sin(angle), capY + capHeight * Math.cos(phi),
        capZ + capDepth * Math.sin(phi) * Math.cos(angle)]
    }
    const k = Math.min(1, (t - crown) / (.97 - crown))
    const under = limit((t - .97) / .03)
    const flow = angle + .094 * k * Math.sin(5.8 * k + .57 * Math.cos(2 * angle))
    const wave = Math.cos(11 * flow + .40 * Math.sin(3 * angle))
    const blend = k * towardBack
    const turn = .034 * Math.sin(2.4 * Math.PI * k) - .113 * Math.sin(Math.PI * k) + .106 * k ** 2
    const fold = (.039 * wave + turn) * blend - .13 * under * towardBack
    const rx = capWidth * Math.sin(capEnd) + fold
    const rz = capDepth * Math.sin(capEnd) + fold - .071 * blend
    const length = towardBack * (1.42 + .077 * Math.cos(angle * 3) - .099 * wave) + .014
    return [rx * Math.sin(flow), capY + capHeight * Math.cos(capEnd) - k * length + .083 * under * towardBack,
      capZ + rz * Math.cos(flow) - .083 * blend]
  }
  kit.add(head, surface(150, 62, position, (u, v) => {
    const angle = u * tau, k = limit((1 - v - crown) / (1 - crown))
    const flow = angle + .094 * k * Math.sin(5.8 * k + .57 * Math.cos(2 * angle))
    const fold = Math.cos(11 * flow + .4 * Math.sin(3 * angle))
    const length = k * limit((Math.acos(Math.cos(angle)) - 1.26) / .44)
    const base = colorMix(indigo, cobalt, .97 - .22 * length + .13 * fold * length)
    const strand = .24 * length * Math.max(0, -fold) ** 14
    return colorMix(colorMix(base, cornflower, length ** 1.93 * (.90 + .18 * fold)), '#303968', strand)
  }))
  // Paired, broken reflections on the rear crown follow the same ring as the fringe highlights.
  for (const side of [-1, 1]) {
    for (const [theta, phi, wide, tall] of [[.68,1.05,.071,.068],[.78,1.03,.046,.053],[.56,1.11,.038,.032],[.50,1.13,.019,.019]]) {
      kit.add(head, surface(20, 9, (u, v) => {
        const a = Math.PI + side * (theta + Math.cos(tau * u) * wide * v)
        const p = phi + (Math.sin(tau * u) * tall - .037 * Math.cos(tau * u)) * v
        return [(capWidth+.004)*Math.sin(p)*Math.sin(a),capY+(capHeight+.004)*Math.cos(p),capZ+(capDepth+.004)*Math.sin(p)*Math.cos(a)]
      }), '#8492cd')
    }
  }
}

function lowerWaves(kit, back) {
  for (const side of [-1, 1]) {
    const lock = [[.77,-.18,.035,.11,.085],[.74,-.51,.115,.155,.136],[.72,-.80,.14,.133,.12],
      [.78,-1.07,.17,.182,.131],[.85,-1.32,.14,.154,.110],[1.00,-1.46,.08,.086,.064],
      [1.102,-1.47,.03,.043,.030],[1.15,-1.415,.02,.001,.001]]
    const outer = [[.79,.10,-.02,.085,.08],[.85,-.42,.01,.090,.082],[.90,-.68,.06,.066,.055],
      [1.095,-.86,.02,.050,.047],[1.188,-1.085,.015,.049,.043],[1.123,-1.28,.080,.045,.033],
      [.984,-1.35,.10,.031,.018],[.913,-1.28,.13,.001,.001]]
    for (const [knots, offset] of [[lock,.015],[outer,.045]]) {
      kit.add(back, sweep(knots.map(([x,y,z,w,d]) => [side * x, y + side * offset, z - .26 * limit((y + 1.04) / .66), w, d]),
        { slices: 20, paint: (u,v) => colorMix(colorMix(indigo,cobalt,.65 + .32*Math.cos(tau*u)),cornflower,.72*v*v) }))
    }
  }
}

export function hair(head, back) {
  const kit = modelParts(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false }))
  const crown = group(head, 'Hair')
  mantle(kit, crown)
  lowerWaves(kit, back)
  fringe(kit, crown)
  headband(kit, crown)
  earFins(kit, crown)
  kit.add(crown, sweep([[-.018,.801,-.027,.013,.022],[-.008,1.026,-.032,.034,.034],[-.063,1.110,.010,.033,.033],
    [-.165,1.133,.103,.027,.028],[-.300,1.103,.225,.021,.027],[-.42,1.030,.334,.027,.023],
    [-.493,.920,.417,.026,.020],[-.494,.849,.432,.002,.003]],
  { slices: 18, paint: (u,v) => colorMix(ink, '#6777b9', .20 + .66 * limit(Math.cos(tau*u-.55)) + .06*v) }))
  kit.finish()
}
