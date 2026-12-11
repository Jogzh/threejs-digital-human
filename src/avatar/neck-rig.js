import { Bone, Float32BufferAttribute, MathUtils, Skeleton, SkinnedMesh, Uint8BufferAttribute } from 'three'

export function rigNeck(portrait) {
  const neck = portrait.getObjectByName('Neck')
  const head = portrait.getObjectByName('Head')
  const body = neck.parent

  const neckJoint = new Bone()
  neckJoint.name = 'NeckJoint'
  neckJoint.position.set(0, -0.23, -0.06)
  body.add(neckJoint)
  neckJoint.attach(head)
  const headJoint = new Bone()
  head.add(headJoint)

  const geometry = neck.geometry.clone()
  const positions = geometry.getAttribute('position')
  const joints = new Uint8BufferAttribute(positions.count * 4, 4)
  const weights = new Float32BufferAttribute(positions.count * 4, 4)
  for (let i = 0; i < positions.count; i++) {
    // Keep the collar anchored and blend into the head where the neck meets the jaw.
    const height = positions.getY(i)
    const bodyWeight = 1 - MathUtils.smoothstep(height, -0.21, 0.12)
    const headWeight = MathUtils.smoothstep(height, 0.12, 0.28)
    joints.setXYZW(i, 0, 1, 2, 0)
    weights.setXYZW(i, bodyWeight, 1 - bodyWeight - headWeight, headWeight, 0)
  }
  geometry.setAttribute('skinIndex', joints)
  geometry.setAttribute('skinWeight', weights)

  const skinnedNeck = new SkinnedMesh(geometry, neck.material)
  skinnedNeck.name = neck.name
  skinnedNeck.position.copy(neck.position)
  skinnedNeck.quaternion.copy(neck.quaternion)
  skinnedNeck.scale.copy(neck.scale)
  neck.removeFromParent()
  body.add(skinnedNeck)
  portrait.updateMatrixWorld(true)
  skinnedNeck.bind(new Skeleton([body, neckJoint, headJoint]), skinnedNeck.matrixWorld)
}
