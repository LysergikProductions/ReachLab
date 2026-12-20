// A repeatable three-drum rig. Use a slightly skewed sideways barrel so
// it rests on both rails of the clamp's rectangular collision envelope.
import { Vector3, Quaternion } from 'three'
import { face, forkRot, right, up } from '../src/inertia.js'
import { wake } from '../src/stock.js'
import { palletBox, poseStock } from '../src/geometry.js'
import { freight } from '../src/freight.js'
import { Sim } from '../src/physics.js'

export function run(s, n, u = {}) {
  for (let i = 0; i < n; i++) s.step(u)
}
export function sideways(s, id, mass, y, z, roll = 0, yaw = 0) {
  const b = palletBox(freight('drum', id, { mass, diameter: 0.58, x: 0, y: 0, z: 0 }))
  const q = s.q.clone().multiply(forkRot(s))
  b.q.copy(q).multiply(new Quaternion().setFromAxisAngle(up, yaw))
    .multiply(new Quaternion().setFromAxisAngle(right, Math.PI / 2 + roll))
  s.stock.push(b)
  const a = wake(s, b)
  a.com.copy(s.world(face(s))).add(new Vector3(0, y, z).applyQuaternion(q))
  poseStock(b)
  return b
}
export function rig(braced = false) {
  const s = new Sim({ spawn: 'drum', mass: 285, drumDiameter: 0.62 })
  run(s, 20)
  s.step({ grip: true })
  run(s, 125)
  run(s, 406, { lift: 1 })
  run(s, 108)
  run(s, 615, { extend: 1, tilt: 1 })
  run(s, 128)
  const rail = sideways(s, 1401, 218, 0.305, -0.477, 0.0002, 0.025)
  const back = braced ? sideways(s, 1402, 112, 1.27, 0.16, 0.2) : sideways(s, 1402, 112, 1.184, 0.025)
  run(s, 480)
  return { s, rail, back }
}
