import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, G, TPS } from '../src/spec.js'
import { Predictor, branch, stepsAhead } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { dockDriveAngle } from '../src/wheels.js'

function run(s, n, u = {}) {
  for (let i = 0; i < n; ++i) s.step(u)
  return s
}
const start = opts => run(new Sim({spawn:'open', mass:0, ...opts}), 120)
const close = (x,y,tol=1e-9) => assert.ok(Math.abs(x-y) <= tol, x + ' != ' + y)

for (const truck of ['7500','4250']) {
  test(truck + ' · propulsion ramps in both directions under mid and high limits', () => {
    for (const drive of [-1,1]) for (const [height,kmh] of [[1.25,5.6],[3.7,2.9]]) {
      // Isolate the original height ramp from any lower travel setting.
      const s = start({truck,height,mass:1100,acceleration:'hard'})
      const origin = s.speed
      run(s,120,{drive})
      close(s.limit * 3.6, kmh)
      close(s.tractionRef * drive, Math.max(0, origin*drive) + kmh / 3.6 * .55 * .5)
      assert.ok(s.speed * drive > 0 && s.speed * drive < kmh/3.6 * .30)
      run(s,456,{drive})
      close(s.speed * 3.6, drive*kmh, .06)
      assert.equal(s.firstLift,null)
    }
  })
  test(truck + ' · coast, brake and power loss clear stored demand immediately', () => {
    const initial = run(start({truck,height:1.25,deadman:'immediate'}),180,{drive:1})
    assert.ok(initial.tractionRef > 0)
    for (const input of [{},{brake:true},{powerLoss:true}]) {
      const s = branch(initial)
      s.step(input)
      assert.equal(s.tractionRef,null)
      for (const w of s.wheels.filter(w=>w.powered)) {
        assert.equal(w.target,0)
        assert.equal(w.brakeMode, input.brake || input.powerLoss ? 'locked' : 'coast')
        assert.ok(w.driveForce <= 0)
      }
    }
  })
  test(truck + ' · plugging has full opposing torque and a fresh ramp after reversing', () => {
    const s = run(start({truck,height:1.25,charge:70}),360,{drive:1})
    const full = truck === '7500' ? 7200 / (1 + .04 * (s.h - .6)) : 10300
    s.step({drive:-1})
    const powered = s.wheels.filter(w=>w.powered)
    assert.ok(powered.every(w=>w.brakeMode==='plug' && w.driveForce<0))
    close(powered.reduce((sum,w)=>sum+w.maxP,0),full*DT)
    assert.equal(s.tractionRef,null)
    for(let n=0; n<720 && s.tractionRef===null; ++n) s.step({drive:-1})
    assert.ok(s.tractionRef<0 && s.tractionRef>-.04)
    run(s,48,{drive:-1})
    assert.ok(s.speed<-.05 && s.speed>-.24)
  })
  test(truck + ' · worker snapshot and half-second forecast retain ramp state', () => {
    const cmd = {drive:-1,steer:.17}
    const s = run(start({truck,height:1.25}),70,cmd)
    const copy = restore(structuredClone(snapshot(s)))
    assert.equal(copy.tractionRef,s.tractionRef)
    const prediction = new Predictor().read(s,cmd)
    run(s,stepsAhead,cmd)
    run(copy,stepsAhead,cmd)
    assert.deepEqual(copy.o,s.o)
    assert.equal(copy.tractionRef,s.tractionRef)
    assert.equal(s.line.margin,prediction.line.margin)
  })
}
test('7500 · a short W or S tap moves less with reach extended, normal travel resumes when retracted', () => {
  function tap(drive,extension,limits=true,fine=false) {
    const s = start({extension,limits,acceleration:'hard'})
    const p = s.o.clone()
    run(s,48,{drive,fine})
    run(s,400)
    return Math.hypot(s.o.x-p.x,s.o.z-p.z)
  }
  for (const dir of [1,-1]) {
    const normal=tap(dir,0), reduced=tap(dir,.577)
    assert.ok(normal>.07 && reduced>.01 && reduced<normal*.45)
    assert.ok(tap(dir,.577,false)>reduced*2)
    assert.ok(tap(dir,.577,true,true)<reduced)
  }
  const s = start({extension:.3,acceleration:'hard'})
  run(s, 540, {extend:-1})
  assert.equal(s.reach,0)
  run(s,48,{drive:1})
  assert.ok(s.speed>.25 && s.tractionRef===null)
})
test('7500 · the governor coasts to a lower request and resumes from actual speed', () => {
  const s=run(start({extension:.4}),530,{drive:.7,mouse:true})
  run(s,60,{drive:.15,mouse:true})
  close(s.tractionRef,s.limit*.15)
  const v=s.groundSpeed
  assert.ok(v>s.tractionRef && s.wheels[3].brakeMode==='coast')
  s.step({drive:1,mouse:true})
  close(s.tractionRef,v+s.limit*.55*DT)
  assert.ok(s.wheels[3].driveForce>=0)
  const beforeFine=s.tractionRef
  s.step({drive:1,fine:true})
  assert.ok(s.tractionRef>.55 && Math.abs(s.tractionRef-beforeFine)<.02)
  run(s,Math.ceil(.36*TPS),{drive:1,fine:true})
  close(s.tractionRef,.55)
  assert.equal(s.wheels[3].brakeMode,'coast')
})
test('4250 · a loaded steer tyre keeps guidance, partial unloading fades it, open gaps remove it', () => {
  const s=start({truck:'4250'})
  s.steer=1.2
  const [r,l]=s.wheels.slice(2)
  l.gap=.005
  close(dockDriveAngle(s),s.steer)
  r.normal=.025*s.mass.mass*G
  close(dockDriveAngle(s),.5*s.steer)
  r.normal=0
  close(dockDriveAngle(s),0)
  r.gap=.002
  r.normal=9000
  close(dockDriveAngle(s),0)
  r.gap=-.002
  close(dockDriveAngle(s),s.steer)
})
test('4250 · with a shared load and rear pair in the air, steering cannot induce yaw through the front drives', () => {
  const s=run(new Sim({truck:'4250',spawn:'open',mass:3699,depth:.85,height:.2,tilt:5,assist:false}),450)
  assert.ok(s.pitch < -6 && s.pitch > -7 && !s.tip)
  assert.ok(s.wheels.slice(0,2).every(w=>w.normal>30000))
  const variants = [branch(s),branch(s),branch(s)]
  for (let i=0; i<240; ++i) {
    for(const [j,steer] of [0,-1,1].entries()) {
      const a=variants[j]
      a.step({drive:.86,steer})
      const [l,r,...rear]=a.wheels
      assert.ok(rear.every(w=>w.gap>.10 && w.normal===0 && w.steer===a.steer))
      assert.equal(l.target,r.target)
      close(a.yaw(),variants[0].yaw())
      close(a.omega.y,variants[0].omega.y)
    }
  }
  assert.ok(variants[1].steer < -1.45 && variants[2].steer>1.45)
  assert.ok(Math.abs(variants[0].yaw()-s.yaw())>1e-5) // external contacts can still change yaw
})
for(const truck of ['4250','7500']) {
  test(truck + ' · front-only support allows no steering yaw until rear contact returns', () => {
    const s=start({truck,height:.46,assist:false})
    const anchor=s.o.clone().set(0,-.003,-s.spec.wheelbase)
    const pt=s.world(anchor)
    s.q.setFromAxisAngle(anchor.clone().set(1,0,0),-.1)
    s.o.add(pt.sub(s.world(anchor)))
    s.com.copy(s.world(s.mass.c))
    s.step()
    const angled=branch(s)
    angled.steer=1.52
    for(let i=0;i<30;++i) {
      s.step({drive:1})
      angled.step({drive:1})
      assert.ok(angled.wheels.slice(2).every(w=>w.normal===0 && w.gap>.035))
      close(angled.omega.y,s.omega.y)
      close(angled.yaw(),s.yaw())
    }
    run(angled,300,{drive:1,fine:true})
    assert.ok(angled.wheels.slice(2).some(w=>w.normal>1000))
    assert.ok(Math.abs(angled.yaw())>.08)
  })
}
