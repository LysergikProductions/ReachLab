import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { Walker } from '../src/walking.js'
import { fixed, obb, truckBoxes, palletBox } from '../src/geometry.js'
import { floorHeight } from '../src/dockSurface.js'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { positions, warehouse, drain } from '../src/spec.js'
import { van } from '../src/shipment.js'

const close = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) <= e, a + ' differs from ' + b)
const held = (...codes) => new Set(codes)
const floor = () => ({ cfg: {slope:3}, stock: [], fixed: [] })
const obstacle = (x, y, z, w, h, d) =>
  obb(new Vector3(x, y, z), new Quaternion(), w, h, d, 'barrier')
const parking = units => units.flatMap(({sim, id}) =>
  truckBoxes(sim).map(b => Object.assign(b, {parked: id})))

test('Dismount from the rear of either truck in all starting modes, then board without changing any load', () => {
  for (const truck of ['7500','4250']) for (const spawn of Object.keys(positions)) {
    const sim = new Sim({truck, spawn}), w = new Walker(), unit = {sim, id:'primary'}
    const load = sim.load, count = sim.stock.length
    sim.fixed = [...(sim.fixed || fixed), ...parking([unit])]
    assert.ok(w.exit(sim, unit.id), truck + ' ' + spawn)
    const p = sim.local(new Vector3(w.x, w.floor, w.z))
    assert.ok(p.z > sim.spec.rearEdge + .2)
    assert.equal(w.nearest([unit]), unit)
    assert.equal(sim.load, load)
    assert.equal(sim.stock.length, count)
    close(w.speed, 0)
  }
})

test('Walk and brisk jog reach their targets in all directions without diagonal speed gain or camera drift', () => {
  for (const [code, speed] of [[null, 1.45], ['ShiftLeft', 2.25], ['ShiftRight', 2.25]]) {
    const s = floor(), cam = new PerspectiveCamera(), w = new Walker()
    const input = held('KeyW','KeyD',code)
    w.step(s, input, 0.1)
    assert.ok(w.speed > 0 && w.speed < speed * 0.65)
    w.step(s, input, 1.4)
    let min = Infinity, max = -Infinity
    for (let i = 0; i < 120; i++) {
      w.step(s, input, 1/120)
      w.camera(cam)
      min = Math.min(min, cam.position.y)
      max = Math.max(max, cam.position.y)
    }
    close(w.speed, speed, .001)
    close(w.x, -w.z)
    assert.ok(max - min > .015 && max - min < .029)
    const start = w.z
    w.step(s, held(), 2)
    assert.ok(start - w.z < .18)
    w.camera(cam)
    close(cam.position.y, 1.59)
    close(cam.position.x, w.x)
    close(cam.position.z, w.z)
    w.step(s, held(), .1)
    close(w.speed, 0)
  }
})

test('Mouse and arrow turns use the camera heading, with bounded pitch and level feet', () => {
  const s = floor(), cam = new PerspectiveCamera(), w = new Walker()
  w.look(90, -30)
  w.camera(cam)
  const aim = cam.getWorldDirection(new Vector3())
  assert.ok(aim.x > 0 && aim.y > 0 && aim.z < 0)
  w.step(s, held('KeyW'), 1)
  close(w.x / w.z, aim.x / aim.z)
  const yaw = w.yaw, pitch = w.pitch
  w.step(s, held('ArrowLeft', 'ArrowDown'), .5)
  assert.ok(w.yaw > yaw && w.pitch < pitch)
  w.look(0,-1e4)
  w.camera(cam)
  assert.ok(w.pitch < Math.PI / 2 && w.pitch > 1.3)
  close(cam.position.y, 1.59, .001)
})

test('Thin obstructions stop a long frame, retain tangential motion, and allow high overhead clearance', () => {
  const s = floor(), w = new Walker()
  s.fixed.push(obstacle(0, .05, -1, 50, .04, .008), obstacle(.4, 2.2, 0, .1, .1, 6))
  w.step(s, held('KeyW','KeyD','ShiftLeft'), 1.5)
  close(w.z, -.776)
  assert.ok(w.x > 2)
  w.step(s, held('KeyS'), .5)
  assert.ok(w.z > -.3)
})

test('An angled pallet blocks walking. Its new position is used after moving it', () => {
  const s = floor(), w = new Walker()
  const p = {kind:'cartons', x:0, y:0, z:-2, yaw:Math.PI/4}
  s.stock.push(palletBox(p))
  w.step(s, held('KeyW','ShiftRight'), .75)
  // Sliding round the corner leaves the shoulder tangent to the rotated face.
  const b = s.stock[0], e = b.e[0]
  close(Math.abs((w.x - b.o.x) * e.x + (w.z - b.o.z) * e.z), b.l[0] + .22)
  assert.ok(w.x < -.1)
  s.stock[0] = palletBox({...p, x:3})
  w.step(s, held('KeyW','ShiftRight'), 1)
  assert.ok(w.z < -2)
})

test('Unable to leave or board through a solid barrier even when very close', () => {
  const sim = new Sim({mass:0}), unit = {id:'test',sim}, w = new Walker()
  const parked = parking([unit])
  sim.fixed = [...fixed, ...parked]
  assert.ok(w.exit(sim))
  assert.equal(w.nearest([unit]), unit)
  const wall = obstacle(sim.o.x, 1, sim.o.z + sim.spec.rearEdge + .16, 5, 2, .03)
  sim.fixed = [...fixed, ...parked, wall]
  assert.equal(w.nearest([unit]), null)
  assert.equal(w.exit(sim, unit.id), false)
  sim.fixed = [...fixed, ...parked]
  w.z = sim.o.z - 1.5
  assert.equal(w.nearest([unit]), null)
})

test('Walk from the trailer to a charger bay, change units and walk along the back of the rack', () => {
  const sim = new Sim({spawn:'trailer'})
  const fleet = new Fleet(sim), units = fleet.units, row = units.slice(1)
  const w = new Walker()
  assert.ok(w.exit(sim, fleet.active.id))
  assert.ok(fleet.park())
  function to(x, z) {
    w.yaw = Math.atan2(w.x - x, w.z - z)
    for (let i=0; i<1200 && Math.hypot(w.x-x,w.z-z)>.16; i++)
      w.step(sim, held('KeyW','ShiftLeft'), 1/60)
    w.step(sim, held(), .6)
    close(w.x, x, .07)
    close(w.z, z, .07)
  }
  // Approach the south end of the row, past the forks pointing west.
  to(1, 11)
  to(1, 26.4)
  to(6.85, 26.4)
  to(6.85, 25)
  assert.equal(w.nearest(units), row[0])
  const reach = fleet.board(w.nearest(units))
  assert.equal(reach, row[0].sim)
  assert.equal(reach.dock, false)
  assert.equal(reach.stock,sim.stock)
  assert.ok(fleet.park())
  assert.ok(w.exit(reach))
  to(6.99,21.31)
  to(4.86,21.31)
  assert.equal(row[1].sim.picker,true)
  assert.equal(w.nearest(units)?.id, row[1].id)
  for (const u of row.slice(1)) {
    assert.equal(fleet.board(u),u.sim)
    assert.ok(w.exit(u.sim, u.id))
    assert.ok(fleet.park())
    assert.equal(w.nearest(units)?.id, u.id)
  }
  // Approach the first truck's right fork at right angles.
  w.x = row[0].sim.o.x - 1.91
  w.z = row[0].sim.o.z - 1.25
  w.yaw = Math.PI
  w.step(fleet.world, held('KeyW'), 1.2)
  assert.ok(w.z < row[0].sim.o.z - .48)
  assert.equal(w.nearest(units)?.id, undefined)
})

test('Head follows the drain and trailer grades. Real trailer walls and the far perimeter block travel', () => {
  const sim = new Sim({spawn:'trailer', trailerHeight:130}), w = new Walker()
  const camera = new PerspectiveCamera()
  w.x = drain.x
  w.z = drain.z
  w.step(sim, held(), .1)
  w.camera(camera)
  close(camera.position.y, 1.59 + floorHeight(sim,w.x,w.z))
  assert.ok(w.floor < -.05)
  sim.stock = []
  w.x = -12
  w.z = van.centre
  w.yaw = Math.PI / 2
  w.step(sim, held('KeyW'), 6)
  assert.ok(w.x < van.mouth - 2)
  w.camera(camera)
  assert.ok(w.floor > .04)
  close(camera.position.y, 1.59 + floorHeight(sim,w.x,w.z), .014)
  w.step(sim, held(), 1)
  w.yaw = 0
  w.step(sim, held('KeyW','ShiftLeft'), 2)
  close(w.z, van.centre - van.inside/2 + .22, .003)
  w.x = warehouse.east - 1
  w.z = warehouse.south - 1
  w.step(sim, held('KeyD','KeyS'), 3)
  close(w.x, warehouse.east - .22)
  close(w.z, warehouse.south - .22)
})
