// Isolate one or more drums while using the truck's actual ground solver.
import { Vector3 as V, Quaternion } from 'three'
import { DT, ground } from '../src/spec.js'
import { freight } from '../src/freight.js'
import { palletBox, poseStock } from '../src/geometry.js'
import { wake, stockContacts, solvePair, advanceStock } from '../src/stock.js'

export function trial({ x = 0, z = 0, mass = 218, r = 0.29, grip = 0.4, slope = 0,
  vx = 0, vz = 0, spin = 0, phase = 0, lift = 0, upright = false } = {}) {
  const s = { awake: new Set(), stock: [], cfg: { slope, palletMu: grip }, clock: 0 }
  function add(px, pz, radius, angle) {
    const p = freight('drum', 3000 + s.stock.length, { diameter: radius * 2, mass, x: px, y: 0, z: pz })
    const b = palletBox(p)
    s.stock.push(b)
    if (!upright) b.q.setFromAxisAngle(new V(1,0,0), Math.PI / 2)
    b.q.multiply(new Quaternion().setFromAxisAngle(new V(0,1,0), angle))
    const a = wake(s,b)
    const h = upright ? b.l[1] : radius * Math.hypot(1, slope / 100)
    a.com.set(px, lift + h + ground(px, pz + b.l[1], slope), pz)
    poseStock(b)
    return b
  }
  const b = add(x, z, r, phase), a = b.body
  a.v.x = vx
  a.v.z = vz
  a.L.copy(b.e[1]).multiplyScalar(spin * 0.5 * mass * r * r)
  a.omega.copy(a.L).applyMatrix3(a.inv)
  let radians = 0
  function step() {
    const contacts = []
    stockContacts(s, contacts)
    for (let j = 0; j < Math.min(45, 21 + 4 * s.awake.size); j++)
      for (let k = 0; k < contacts.length; k++)
        solvePair(contacts[j % 2 ? k : contacts.length - 1 - k])
    radians += a.omega.dot(b.e[1]) * DT
    advanceStock(s, contacts)
    s.clock += DT
    return contacts
  }
  return { s, b, a, step, add, get radians() { return radians } }
}
