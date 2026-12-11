// 溟月 by 上善无形, maid whale design by ZipZipPipe. This 3D adaptation shares
// the character's CC BY-NC-SA 4.0 terms. See public/dsh-pet-media/NOTICE.txt.
import { Euler, Group, MathUtils, Quaternion } from 'three'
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
  const waistY = 1.0
  const spine = group(float, 'Torso', 0, waistY, 0)
  const body = group(spine, 'Dress', 0, -1.22, 0)
  // Register the chin against the collar. The fringe and trailing locks share one rest frame.
  const neck = group(body, 'Neck', 0, 1.80, 0)
  const head = group(neck, 'Head', 0, 0.706, -0.090)
  const mantle = group(body, 'LongHair', 0, neck.position.y + head.position.y, head.position.z)
  head.scale.setScalar(1.08)
  mantle.scale.copy(head.scale)
  const features = face(kit, head)
  hair(head, mantle)
  costume(kit, body)
  shoes(kit, float)
  const arms = [arm(kit, body, -1), arm(kit, body, 1)]
  const tail = whaleTail(kit, body)
  const handRotation = new Quaternion(), armRotation = new Quaternion(), handAngles = new Euler(0, 0, 0, 'ZXY')
  kit.finish()

  function update({ pose = {}, mouth = null, time = 0, reducedMotion = false, thinking = false, talking = false } = {}) {
    const t = reducedMotion ? 0 : time
    const breath = Math.sin(t * 1.77)
    const glance = thinking && !reducedMotion
    float.position.y = pose.lift ?? 0
    spine.position.y = waistY + 0.012 * breath
    spine.rotation.z = (pose.torsoRoll ?? 0) * 0.68
    neck.rotation.set(pose.neckPitch ?? 0, pose.neckYaw ?? 0, pose.neckRoll ?? 0)
    head.rotation.set((pose.headPitch ?? 0) + (glance ? -0.055 : talking ? 0.016 * Math.sin(3 * t) : 0),
      (pose.headYaw ?? 0) + (glance ? 0.105 : 0.020 * Math.sin(0.64 * t)),
      (pose.headRoll ?? 0) + (glance ? -0.055 : 0.014 * Math.sin(0.81 * t)), 'YXZ')
    mantle.rotation.set(0.56 * (head.rotation.x + neck.rotation.x),
      0.75 * (head.rotation.y + neck.rotation.y) + 0.015 * breath,
      0.66 * (head.rotation.z + neck.rotation.z))
    tail.rotation.y = 0.072 * Math.sin(t * 1.26)
    tail.rotation.z = 0.28 + 0.052 * Math.sin(t * 1.26) + (pose.lift ?? 0) * 0.50

    for (const { side, sign, shoulder, elbow, wrist, fingers } of arms) {
      const palm = pose[`openPalm${side}`] ?? 0
      // Bring short chibi arms forward of the cheek locks while the raised hand waves.
      rotateLimb(shoulder, pose[`Shoulder${side}`], sign * (0.337 + 0.21 * palm + 0.014 * breath), -0.14 - 0.40 * palm)
      rotateLimb(elbow, pose[`Elbow${side}`], -sign * 0.095, -0.105 - 0.24 * palm, 0.72)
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
    const blink = reducedMotion ? 0 : MathUtils.smoothstep(1 - Math.abs((t + 0.8) % 4.8 - 4.45) / 0.14, 0, 1)
    features.eyes[0](blink)
    features.eyes[1](Math.max(blink, pose.blinkRight ?? 0))
    const opening = talking && !reducedMotion ? 0.53 * Math.abs(Math.sin(t * 9.1) * Math.cos(t * 2.27)) : 0
    features.mouth(mouth, opening)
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
