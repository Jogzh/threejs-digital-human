import { Bone, Float32BufferAttribute, MathUtils, Skeleton, SkinnedMesh, Uint8BufferAttribute } from 'three'

// The GLB stores these meshes in the body's rest frame. Blend adjacent joints
// across height bands so the collar, jaw and hoodie hem keep their attachments.
function skinByHeight(mesh, bones, lower, middle, upper) {
  const geometry = mesh.geometry.clone()
  const positions = geometry.getAttribute('position')
  const joints = new Uint8BufferAttribute(positions.count * 4, 4)
  const weights = new Float32BufferAttribute(positions.count * 4, 4)
  for (let i = 0; i < positions.count; i++) {
    const height = positions.getY(i)
    const base = 1 - MathUtils.smoothstep(height, lower, middle)
    const tip = upper === undefined ? 0 : MathUtils.smoothstep(height, middle, upper)
    joints.setXYZW(i, 0, 1, bones.length - 1, 0)
    weights.setXYZW(i, base, 1 - base - tip, tip, 0)
  }
  geometry.setAttribute('skinIndex', joints)
  geometry.setAttribute('skinWeight', weights)

  const skinned = new SkinnedMesh(geometry, mesh.material)
  skinned.name = mesh.name
  skinned.position.copy(mesh.position)
  skinned.quaternion.copy(mesh.quaternion)
  skinned.scale.copy(mesh.scale)
  mesh.parent.add(skinned)
  mesh.removeFromParent()
  skinned.updateWorldMatrix(true, false)
  skinned.bind(new Skeleton(bones), skinned.matrixWorld)
}

export function rigTorso(portrait) {
  const body = portrait.getObjectByName('Body')
  const avatar = body.parent
  const waist = new Bone()
  waist.name = 'TorsoPivot'
  waist.position.y = -1.94
  avatar.add(waist)
  const chest = new Bone()
  chest.name = 'ChestPivot'
  chest.position.y = 0.92
  waist.add(chest)
  chest.attach(body)
  avatar.attach(portrait.getObjectByName('TrousersLeft'))
  avatar.attach(portrait.getObjectByName('TrousersRight'))
  for (const name of ['Hoodie', 'KangarooPocket']) {
    skinByHeight(body.getObjectByName(name), [waist, chest], -1.91, -0.76)
  }
}

export function rigNeck(portrait) {
  const neck = portrait.getObjectByName('Neck')
  const head = portrait.getObjectByName('Head')
  const body = neck.parent
  const neckJoint = new Bone()
  neckJoint.name = 'NeckJoint'
  neckJoint.position.set(0, -0.23, -0.06)
  body.add(neckJoint)
  neckJoint.attach(head)
  portrait.updateMatrixWorld(true)
  skinByHeight(neck, [body, neckJoint, head], -0.21, 0.12, 0.28)
}
