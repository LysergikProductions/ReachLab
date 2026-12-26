import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { stoppedSpeed } from '../src/coast.js'
import { TPS, setPhysicsRate } from '../src/spec.js'

const powered = s => s.wheels.filter(w => w.powered)
// Unladen, low lift and fully retracted for this whole matrix.
const fullPlugN = (s, sign) => s.cfg.truck === '7500' ? (sign > 0 ? 7200 : 7900) : 10300
const initial = 6 / 3.6, target = 1 // m/s

function checkPlugging(start, sign) {
  const neutral = branch(start)
  neutral.step()
  const drives = powered(neutral)
  const coastN = drives.reduce((total,w) => total + w.maxP * TPS, 0)
  for (let i = 1; i < TPS / 5; ++i) neutral.step()
  let previousSpeed = sign * neutral.speed, previousStop = Infinity
  for (const fraction of [.25,.5,1]) {
    const s = branch(start)
    const opposite = {drive:-sign * fraction}
    s.step(opposite)
    const limitN = coastN + fraction * (fullPlugN(start, sign) - coastN)
    for (const w of powered(s)) {
      assert.equal(w.brakeMode, 'plug')
      assert.ok(sign * w.driveForce < 0)
      assert.ok(Math.abs(w.maxP * TPS - limitN / drives.length) < 1e-6,
        `${fraction} plug should split ${limitN} N across ${drives.length} drive(s)`)
    }
    for (let i = 1; i < TPS / 5; ++i) s.step(opposite)
    assert.ok(sign * s.speed < previousSpeed, 'more opposite input should slow faster')
    previousSpeed = sign * s.speed
    while (sign * s.speed > stoppedSpeed && s.clock - start.clock < 4) s.step(opposite)
    assert.ok(sign * s.speed <= stoppedSpeed && s.clock < previousStop, 'more plug should stop sooner')
    previousStop = s.clock
  }
}

function compare(truck, coast, sign) {
  const neutral = new Sim({truck, coast, mass:0, spawn:'open'})
  neutral.step() // Establish the unladen travel limit before commanding speed.
  // Exercise a reduction during full acceleration as well as from cruise.
  if (coast === 'medium') {
    while (sign * neutral.speed < initial && neutral.clock < 6) neutral.step({drive:sign})
  } else {
    const high = {drive:sign * initial / neutral.limit}
    while (sign * neutral.speed < initial - .01 && neutral.clock < 6) neutral.step(high)
    for (let i = 0; i < TPS / 4; ++i) neutral.step(high)
  }
  assert.ok(Math.abs(sign * neutral.speed - initial) < .02)

  // One driver eases off, another goes through neutral first.
  const reduced = branch(neutral)
  const low = {drive:sign * target / neutral.limit}
  const reference = powered(neutral)
  assert.equal(reference.length, truck === '4250' ? 2 : 1)
  const trials = [reduced]
  const reapplyTick = TPS / 5
  for (let tick = 0; sign * neutral.speed > target; ++tick) {
    assert.ok(tick < 8 * TPS, 'neutral did not coast down to the lower target')
    if (tick === reapplyTick) {
      checkPlugging(neutral, sign)
      trials.push(branch(neutral))
    }
    neutral.step()
    for (const s of trials) {
      s.step(low)
      assert.ok(!s.pack.plugActive)
      assert.ok(sign * s.speed > target - .015, 'do not coast past the new demand')
      // Allow the speed controller to pick up the load near the setpoint.
      if (sign * neutral.speed > target + .05) {
        assert.ok(Math.abs(s.speed - neutral.speed) < .003, `coast diverged at tick ${tick}`)
        for (const [i,w] of powered(s).entries()) {
          assert.ok(Math.abs(w.driveForce - reference[i].driveForce) < 1,
            `drive ${i} at tick ${tick}: ${w.driveForce} N vs neutral ${reference[i].driveForce} N`)
        }
      }
    }
  }
  assert.equal(trials.length, 2)
  for (const s of trials) {
    for (let i = 0; i < TPS; ++i) {
      s.step(low)
      assert.ok(Math.abs(sign * s.speed - target) < .02, 'hold the lower speed')
    }
    assert.ok(powered(s).every(w => w.brakeMode === 'drive' && sign * w.driveForce > 0))
  }
}

// Run the longest roll-downs at the lowest rate to keep this matrix small.
for (const truck of ['7500','4250','5500']) {
  for (const [coast,hz] of [['long',60],['medium',120],['short',240]]) {
    for (const sign of [-1,1]) {
      test(`${truck} · ${coast} at ${hz} TPS · ease off, reapply and plug ${sign > 0 ? 'forks' : 'truck'} first`, () => {
        const previous = TPS
        try {
          setPhysicsRate(hz)
          compare(truck, coast, sign)
        } finally { setPhysicsRate(previous) }
      })
    }
  }
}

for (const truck of ['7500','4250','5500']) {
  test(truck + ' · Shift eases off, then gives a light plug that can be varied without crossing neutral', () => {
    const s = new Sim({truck, coast:'medium', mass:0, spawn:'open'})
    const sign = s.picker ? -1 : 1
    // Enter Fine well above the fine-control cap, even on the slower 4250.
    for (let i=0; i<4*TPS && sign*s.speed<1; ++i) s.step({drive:sign})
    assert.ok(sign*s.speed >= 1)
    // Fine ramps from the present command. Once its setpoint drops
    // below actual speed the usual neutral coast force must take over.
    s.step({drive:sign, fine:true})
    assert.ok(s.travelFine>0 && s.travelFine<.1)
    for (let i=1; i<.36*TPS; ++i) s.step({drive:sign,fine:true})
    assert.equal(s.travelFine,1)
    const n = branch(s)
    n.step()
    const force = sim => powered(sim).reduce((a,w) => a + w.maxP * TPS, 0)
    const base = force(n)
    s.step({drive:sign, fine:true})
    assert.ok(powered(s).every(w => w.brakeMode==='coast'))
    assert.ok(Math.abs(s.speed - n.speed) < .00001)
    for (const [drive,fine] of [[1,true],[.8,false],[.1,false],[1,false]]) {
      const full = fullPlugN(s, sign)
      s.step({drive:-sign * drive,fine})
      assert.ok(powered(s).every(w => w.brakeMode==='plug'))
      const amount = drive * (1 + s.travelFine * (.55/s.limit - 1))
      assert.ok(Math.abs(force(s) - (base + amount * (full - base))) < 1e-6)
    }
    s.step({drive:sign * .1})
    assert.ok(powered(s).every(w => w.brakeMode==='coast'))
    assert.equal(force(s),base)
    assert.ok(!s.pack.plugActive)
  })
}

test('A settled turn at the speed cap still coasts as soon as travel is reduced', () => {
  const prev = TPS
  try {
    setPhysicsRate(120)
    for (const [truck,angle] of [['7500',35],['4250',35],['5500',75]]) {
      const s = new Sim({truck,spawn:'open',mass:0,coast:'long',assist:false})
      s.steer = angle * Math.PI / 180
      for (let i=0;i<2*TPS;i++) s.step()
      for (let i=0;i<12*TPS && s.groundSpeed<s.limit-.02;i++) s.step({drive:1})
      for (let i=0;i<TPS/2;i++) s.step({drive:1})
      assert.ok(Math.abs(s.groundSpeed - s.limit)<.025)
      const n = branch(s)
      n.step()
      s.step({drive:.25})
      assert.ok(powered(s).every(w=>w.brakeMode==='coast'))
      assert.deepEqual(powered(s).map(w=>w.driveForce),powered(n).map(w=>w.driveForce))
    }
  } finally { setPhysicsRate(prev) }
})

test('4250 · reapplying travel at lock uses the pivot path while one motor spins backwards', () => {
  for (const sign of [1,-1]) {
    const s = new Sim({truck:'4250',spawn:'open',mass:0,coast:'long',assist:false})
    s.steer = 87*Math.PI/180
    for(let i=0;i<2*TPS;i++) s.step()
    // Start at the same 2 km/h even though the 5 km/h cap no longer
    // rescales the travel lever. At lock the pivot moves mostly sideways.
    const drive = sign * (2 / 3.6) / s.spec.travelMax
    for(let i=0;i<2*TPS;i++) s.step({drive})
    for(let i=0;i<TPS/3;i++) s.step()
    const v = s.groundSpeed
    assert.ok(Math.abs(s.speed)<.025 && v>.3)
    assert.ok(s.wheels[0].tread * s.wheels[1].tread < 0)
    for(let i=0;i<TPS/10;i++) s.step({drive:sign})
    assert.ok(!s.pack.plugActive && s.groundSpeed > v)
  }
})
