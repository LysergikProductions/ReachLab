import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { fixed, inPocket, overlap, truckBoxes } from '../src/geometry.js'
import { van } from '../src/shipment.js'
import { TPS, setPhysicsRate } from '../src/spec.js'

const beam = fixed.find(b => b.kind === 'pushback beam' && b.o.z === van.centre &&
  Math.abs(b.o.x + b.a + 14.62) < .001 && Math.abs(b.o.y - b.b - 3.14) < .001)

function run(s, seconds, input, until) {
  for (let i = 0; i < Math.round(seconds * TPS); ++i) {
    if (until?.()) return
    s.step(input)
  }
  if (until) assert.ok(until(), 'Timed out waiting for ' + until)
}

for (const hz of [60,120,240]) {
  test('Dock 02 · lowered 4250 enters beneath the rack and reverses out carrying the first salt pallet at ' + hz + ' TPS', () => {
    setPhysicsRate(hz)
    const s = new Sim({spawn:'trailer', deadman:'immediate', snow:true})
    settleStart(s)
    assert.ok(beam)
    assert.equal(s.cfg.truck,'4250')
    assert.ok(Math.abs(s.yaw() - Math.PI / 2) < .001)
    assert.ok(truckBoxes(s).every(b => b.o.y + b.b < beam.o.y - beam.b))
    const first = s.stock.find(b => b.p.lot === 1)
    const {x} = first.o
    run(s,12,{drive:.55},() => s.o.x < x + 6.5)
    run(s,12,{drive:.14},() => s.o.x < x + 2.65)
    run(s,1.1,{brake:true})
    assert.ok(s.dockBed.truckN > 0)
    assert.ok(inPocket(s,first.p).insertion > .8)
    assert.ok(truckBoxes(s).filter(b => b.kind === 'mast').every(b => b.o.x + b.a < beam.o.x - beam.a))
    run(s,.5,{lift:1})
    run(s,.75,{brake:true})
    run(s,12,{drive:-.35},() => s.o.x > -11)
    assert.equal(s.load?.uid,first.p.uid)
    assert.ok(truckBoxes(s).every(b => b.o.x - b.a > beam.o.x + beam.a))
    assert.equal(s.impacts,0)
    assert.ok(!s.tip)
  })

  test('Dock 02 · at full throttle the lowered 7500 mast stays within 4 mm of the beam face at ' + hz + ' TPS', () => {
    setPhysicsRate(hz)
    for (const snow of [false,true]) {
      // Use the fastest profile for the worst-case impact at this approach distance.
      const s = new Sim({spawn:'dock',truck:'7500',mass:0,height:.055,snow,acceleration:'hard'})
      let peakDepth = 0, approachSpeed = 0
      // Pitch can carry the chassis forward while the mast stays on the
      // face. Measure contact directly on every mast stage at every tick.
      for (let i = 0; i < 4 * TPS; i++) {
        if (!s.impacts) approachSpeed = Math.max(approachSpeed,s.groundSpeed)
        s.step({drive:1})
        if (s.o.x > -13) continue
        const stages = truckBoxes(s).filter(b => b.kind === 'mast')
        assert.ok(stages.some(b => b.o.x + b.a >= beam.o.x - beam.a))
        for (const stage of stages)
          peakDepth = Math.max(peakDepth,overlap(stage,beam)?.depth || 0)
      }
      assert.ok(approachSpeed > 3)
      assert.ok(s.impacts > 0 && s.events.some(e => e.msg === 'Pushback beam contact'))
      assert.ok(peakDepth < .004, 'Peak mast penetration was ' + peakDepth * 1000 + ' mm')
      assert.ok(!s.events.some(e => e.msg === 'Dock contact'))
    }
  })

  for (const [truck,liftTo,kind,label] of [
    ['4250',2.56,'carriage','raised 4250 backrest'],
    ['4250',3.70,'mast','extended 4250 mast'],
    ['7500',0,'mast','fully retracted 7500 mast'],
  ]) {
    test('Dock 02 · ' + label + ' contacts the front beam before the door and can back clear at ' + hz + ' TPS', () => {
      setPhysicsRate(hz)
      const s = new Sim({truck,spawn:'dock',mass:0,height:.092,deadman:'immediate',snow:false})
      settleStart(s)
      assert.ok(beam)
      assert.ok(Math.abs(s.yaw() - Math.PI / 2) < .001)
      if (s.dock) run(s,8,{lift:1},() => s.h > liftTo)
      else run(s,1,{lift:-1})
      run(s,1,{})
      assert.ok(truckBoxes(s).some(b => b.kind === 'mast' && b.o.y + b.b > beam.o.y - beam.b))
      if (!s.dock) {
        assert.equal(s.h,s.spec.minLift)
        assert.equal(s.reach,0)
      }
      // At intermediate lift the 4250 backrest leads the inner mast.
      // At the higher setting its carriage passes above the beam,
      // leaving the extended mast exposed. The 7500 stays fully down.
      const hits = () => truckBoxes(s).filter(b => b.kind === kind).map(b => overlap(b,beam,.002)).filter(Boolean)
      run(s,14,{drive:s.dock ? .38 : .08},() => s.impacts > 0)
      assert.ok(hits().some(hit => hit.n.x > .98))
      run(s,1,{brake:true})
      assert.ok(s.groundSpeed < .01 && !s.tip)
      assert.ok(s.o.x > beam.o.x + beam.a)
      assert.ok(hits().every(hit => hit.depth < .002))
      assert.ok(!s.events.some(e => e.msg === 'Dock contact'))
      const start = s.o.x
      run(s,2,{drive:-.38})
      assert.ok(s.o.x > start + .4)
      assert.equal(hits().length,0)
    })
  }
}
