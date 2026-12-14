// 溟月 by 上善无形, maid whale design by ZipZipPipe. This 3D adaptation shares
// the character's CC BY-NC-SA 4.0 terms. See public/dsh-pet-media/NOTICE.txt.
import { Euler, Group, MathUtils, Quaternion } from 'three'
import { naturalBlink } from './actions.js'
import { face } from './whale-girl-face.js'
import { hair } from './whale-girl-hair.js'
import { arm, costume, shoes, whaleTail } from './whale-girl-dress.js'
import { group, modelParts } from './whale-girl-geometry.js'

function rotateLimb(joint, channel, restZ, restX = 0, swingScale = 1, twistScale = 1) {
  const swing = typeof channel === 'number' ? channel : channel?.z ?? 0
  joint.rotation.set(restX + (channel?.x ?? 0), (channel?.y ?? 0) * twistScale, restZ + swing * swingScale, 'ZXY')
}

export function createWhaleGirl() {
  const root = new Group()
  root.name = 'WhaleGirl'
  const kit = modelParts()
  const float = group(root, 'BodyLift')
  const waistY = 1.10
  const spine = group(float, 'Torso', 0, waistY, 0)
  const body = group(spine, 'Dress', 0, -1.32, 0)
  const hem = group(spine, 'SkirtPivot')
  const skirt = group(hem, 'Skirt', 0, body.position.y, 0)
  // Register the chin against the collar. The fringe and trailing locks share one rest frame.
  const neck = group(body, 'Neck', 0, 1.80, 0)
  const head = group(neck, 'Head', 0, 0.706, -0.090)
  const mantle = group(body, 'LongHair', 0, neck.position.y + head.position.y, head.position.z)
  head.scale.setScalar(1.08)
  mantle.scale.copy(head.scale)
  const features = face(kit, head)
  const { tuft, fins } = hair(head, mantle)
  costume(kit, body, skirt)
  shoes(kit, float)
  const arms = [arm(kit, body, -1), arm(kit, body, 1)]
  const tail = whaleTail(kit, body)
  const handRotation = new Quaternion(), armRotation = new Quaternion(), handAngles = new Euler(0, 0, 0, 'ZXY')
  kit.finish()

  let glance = 0, emphasis = 0
  function update({ pose = {}, mouth = null, time = 0, delta, reducedMotion = false, thinking = false, talking = false, gaze } = {}) {
    const t = reducedMotion ? 0 : time
    const follow = reducedMotion || delta === undefined ? 1 : 1 - Math.exp(-8 * delta)
    const breath = 0.76 * Math.sin(t * 1.77) + 0.24 * Math.sin(t * 2.43)
    const sway = Math.sin(0.84 * t)
    const opening = talking && !reducedMotion ? 0.53 * Math.abs(Math.sin(t * 9.1) * Math.cos(t * 2.27)) : 0
    const loudness = talking && !reducedMotion ? (mouth?.[0] ?? opening) + 0.36 * Math.sin(t * 3.18) : 0
    emphasis = MathUtils.lerp(emphasis, loudness, follow)
    glance = MathUtils.lerp(glance, thinking && !reducedMotion ? 1 : 0, follow)
    const pitch = (pose.torsoPitch ?? 0) - 0.012 * breath + 0.025 * emphasis - 0.019 * glance
    const yaw = (pose.torsoYaw ?? 0) + 0.020 * sway + 0.041 * glance
    const roll = (pose.torsoRoll ?? 0) + 0.011 * Math.sin(t * 0.71) - 0.024 * glance
    const lift = pose.lift ?? 0
    // Shift the waist over planted shoes. Only the airborne part of a cheer lifts both feet.
    float.position.y = lift
    spine.position.set((pose.shiftX ?? 0) + 0.016 * sway, waistY + 0.016 * breath + (pose.settle ?? 0), 0)
    spine.rotation.set(pitch, yaw, roll, 'YXZ')
    neck.rotation.set((pose.neckPitch ?? 0) + 0.011 * emphasis, (pose.neckYaw ?? 0) + 0.008 * sway, pose.neckRoll ?? 0, 'YXZ')
    const lookX = gaze?.x ?? 0, lookY = gaze?.y ?? 0
    head.rotation.set((pose.headPitch ?? 0) - 0.069 * glance + 0.046 * emphasis + 0.009 * breath - 0.068 * lookY,
      (pose.headYaw ?? 0) + 0.108 * glance + 0.024 * Math.sin(0.64 * t) + 0.128 * lookX,
      (pose.headRoll ?? 0) - 0.061 * glance + 0.018 * Math.sin(1.02 * t), 'YXZ')

    // The tips hang under gravity. The crown and the waistband follow their joints directly.
    const nod = head.rotation.x + neck.rotation.x
    const turn = head.rotation.y + neck.rotation.y
    const tilt = head.rotation.z + neck.rotation.z
    const trail = (joint, x, y, z) => {
      const r = joint.rotation
      r.set(MathUtils.lerp(r.x, x, follow), MathUtils.lerp(r.y, y, follow), MathUtils.lerp(r.z, z, follow), 'YXZ')
    }
    trail(mantle, 0.28 * nod - 0.53 * pitch, 0.49 * turn + 0.04 * breath, 0.39 * tilt - 0.46 * roll)
    trail(hem, -0.82 * pitch, -0.48 * yaw + 0.011 * breath, -0.73 * roll + 0.009 * sway)
    trail(tail, 0.04 * breath, 0.10 * Math.sin(t * 1.26) - 0.65 * yaw,
      0.28 + 0.064 * Math.sin(t * 1.26) + lift * 0.91 - 0.23 * nod)
    trail(tuft, -0.56 * nod + 0.054 * breath, -0.29 * turn, 0.063 * sway - 0.42 * tilt - 0.19 * turn)
    const flutter = 0.042 * breath + 0.10 * nod + 0.16 * (pose.joy ?? 0)
    fins[0].rotation.z = -flutter - 0.085 * turn
    fins[1].rotation.z = flutter - 0.085 * turn

    for (const { side, sign, shoulder, elbow, wrist, fingers } of arms) {
      const palm = pose[`openPalm${side}`] ?? 0
      // Bring short chibi arms forward of the cheek locks while the raised hand waves.
      const restZ = sign * (0.512 + 0.025 * breath) - 0.62 * roll
      const restX = -0.11 - 0.49 * palm - 0.33 * pitch
      rotateLimb(shoulder, pose[`Shoulder${side}`], restZ, restX, 1 - 0.13 * palm)
      rotateLimb(elbow, pose[`Elbow${side}`], -sign * 0.095, -0.105 - 0.17 * palm, 0.64)
      rotateLimb(wrist, pose[`Wrist${side}`], -sign * 0.12, 0, 1, 0.35)
      if (palm > 0) {
        const wave = pose[`Wrist${side}`]?.z ?? 0
        handAngles.set(0.13, sign * 0.18, sign * 2.72 + wave, 'ZXY')
        handRotation.setFromEuler(handAngles)
        armRotation.copy(shoulder.quaternion).multiply(elbow.quaternion).invert()
        wrist.quaternion.slerp(armRotation.multiply(handRotation), palm)
      }
      fingers.rotation.x = 0.46 * (1 - palm)
    }
    const blink = pose.blink ?? (pose.blinkRight === undefined ? naturalBlink(t) : 0)
    const gazeX = MathUtils.clamp((pose.gazeX ?? 0) - 0.17 * sway + 0.93 * glance + 0.85 * lookX, -1, 1)
    const gazeY = MathUtils.clamp((pose.gazeY ?? 0) + 0.10 * breath + 0.79 * glance + 0.77 * lookY, -1, 1)
    const smile = pose.smile ?? 0
    features.eyes[0](blink, gazeX, gazeY, smile)
    features.eyes[1](Math.max(blink, pose.blinkRight ?? 0), gazeX, gazeY, smile)
    features.blush.value = smile
    const speaking = talking || mouth
    features.mouth(mouth, speaking ? opening : 0.77 * (pose.joy ?? 0), speaking ? 0 : smile)
  }
  update()
  function dispose() {
    const geometries = new Set(), materials = new Set()
    root.traverse(node => {
      if (!node.isMesh) return
      geometries.add(node.geometry)
      materials.add(node.material)
    })
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) {
      material.map?.dispose()
      material.dispose()
    }
  }
  return { root, update, dispose }
}
