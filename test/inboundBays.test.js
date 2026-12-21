import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { poseStock } from '../src/geometry.js'
import { wake } from '../src/stock.js'
import { settleStart } from '../src/circuit.js'
import { floorHeight } from '../src/dockSurface.js'
import { aboard, empty7, empty9 } from '../src/shipment.js'
import { G, TPS, setPhysicsRate } from '../src/spec.js'

// Start square to the door on the warehouse slab. From here on the
// truck and pallet move exclusively through the ordinary controls.
function approach(t, model, cfg) {
  const previous = TPS
  t.after(() => setPhysicsRate(previous))
  setPhysicsRate(60)
  const s = new Sim({ spawn:'dock', deadman:'immediate', ...cfg })
  s.o.z = model.centre
  s.com.copy(s.world(s.mass.c))
  settleStart(s)
  function run(seconds, controls, until) {
    for (let i=0; i<Math.round(seconds*TPS); i++) {
      if (until?.()) return
      s.step(controls)
    }
    if (until) assert.ok(until(), 'Timed out waiting for ' + until)
  }
  return {s,run}
}

for (const [model, snow, trailerHeight] of [[empty7,false,105],[empty9,true,-70]]) {
  const label = 'Dock ' + String(model.door).padStart(2,'0')
  test(label + ' receives an 860 kg pallet from the 4250 and rebounds as the truck leaves', t => {
    const {s,run} = approach(t, model, {truck:'4250', mass:860, height:.24, snow, trailerHeight})
    const bed = s[model.bedKey], other = model === empty7 ? s.empty9Bed : s.empty7Bed
    const { uid, mass } = s.load
    const datum = trailerHeight / 1000
    assert.equal(aboard(s, model).count, 0)
    assert.equal(bed.cargoN, 0)
    assert.equal(bed.referenceN, 0)
    assert.equal(other.referenceN, 0)
    run(15,{drive:.4},()=>s.o.x<model.mouth-4)
    run(1.5,{drive:.08})
    run(.8,{brake:true})
    const onTruck = bed.truckN, loadedY = bed.y
    assert.equal(s.load.uid, uid)
    assert.equal(bed.cargoN, 0)
    assert.ok(onTruck > 50000 && loadedY < datum-.01)
    assert.ok(s.wheels.every(w=>w.surfaceX < model.mouth))
    for (const untouched of [other,s.dockBed,s.mixedBed,s.chepBed]) {
      assert.equal(untouched.truckN, 0)
      assert.ok(Math.abs(untouched.y-datum)<1e-6)
    }

    run(4,{lift:-1,fine:true},()=>s.h<.093)
    run(.8,{})
    assert.equal(s.load,null)
    assert.ok(Math.abs(onTruck - bed.truckN - mass*G)<80)
    run(16,{drive:-.4},()=>s.o.x>-11.5)
    run(1.4,{brake:true})
    assert.ok(!s.tip && !s.lifted && s.impacts===0 && s.groundSpeed<.01)
    assert.equal(bed.truckN,0)
    assert.ok(Math.abs(bed.cargoN-mass*G)<.1)
    assert.ok(bed.y > loadedY+.01 && bed.y < datum)
    assert.equal(other.loadN,0)
    const record=aboard(s,model)
    assert.equal(record.count,1)
    assert.equal(record.total,mass)
    const item=s.stock.find(b=>b.p.uid===uid)
    assert.ok(item && !s.awake.has(item) && item.o.x+item.a < model.mouth)
    assert.ok(Math.abs(item.p.y-floorHeight(s,item.p.x,item.p.z))<.001)
  })

  test(label + ' keeps the fully lowered 7500 outside the overhead racking', t => {
    const {s,run} = approach(t, model, {truck:'7500', mass:0, height:.055, snow:false})
    run(.5,{lift:-1})
    assert.equal(s.h,s.spec.minLift)
    run(10,{drive:.22},()=>s.impacts>0)
    assert.ok(s.events.some(e=>e.msg==='Pushback beam contact'))
    assert.ok(s.o.x > model.mouth)
    // The tyres put some weight onto the deployed plate even though the
    // mast cannot pass the beam. No wheel should reach the van floor.
    assert.ok(s.wheels.every(w=>w.surfaceX>model.mouth))
    const bed = s[model.bedKey], other = model === empty7 ? s.empty9Bed : s.empty7Bed
    assert.ok(bed.truckN>0)
    assert.equal(other.truckN,0)
  })
}

test('A loose CHEP keeps falling at full gravity across a cab change', () => {
  const s = new Sim({spawn:'open', truck:'4250', mass:0})
  settleStart(s)
  const fleet = new Fleet(s)
  // Leave a gap above the stack so gravity is the only force on this pallet.
  const top = s.stock.find(b => b.p.chepLevel === 15)
  const body = wake(s, top)
  body.com.y += .3
  poseStock(top)
  fleet.step({})
  const initial = body.v.y
  assert.ok(fleet.park())
  fleet.idle()
  assert.ok(fleet.board(fleet.units[1]))
  fleet.step({})
  assert.ok(Math.abs(body.v.y - (initial - 2*G/TPS)) < 1e-10)
})
