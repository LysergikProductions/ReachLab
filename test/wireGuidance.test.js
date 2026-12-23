import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { branch, point, Predictor } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { guidePaths, guideSlowDistance } from '../src/guidePaths.js'
import { toggleGuidance, guided } from '../src/wireGuidance.js'
import { pickerSpeed, pickerSwitch } from '../src/picker.js'
import { setPhysicsRate, DEG, DT, TPS } from '../src/spec.js'

setPhysicsRate(60)
const creep = .44704 // 1 mph
const near = (a,b,tol) => assert.ok(Math.abs(a-b)<tol, a+' differs from '+b)
const driveWheel = s => s.wheels.find(w=>w.powered)
function run(s,seconds,u={}) {
  for (let i=0;i<Math.round(seconds*TPS);i++) s.step(u)
}

// Place the complete rigid body in the centre cross aisle. A pose change
// after lock simulates a disturbance, without modifying any sensor state.
function pose(s,x,z,yaw) {
  s.o.x=x
  s.o.z=z
  s.q.setFromAxisAngle({x:0,y:1,z:0},yaw*DEG)
  s.com.copy(s.world(s.mass.c))
}
function atWire({path=0,x=43,offset=0,yaw=-90,height=.17,truck='5500'}={}) {
  const s = new Sim({truck,mass:0,height,spawn:'open',deadman:'immediate'})
  pose(s,x,guidePaths[path].z+offset,yaw)
  return s
}
function lock(s) {
  toggleGuidance(s)
  run(s,.85)
  assert.equal(s.guidance.mode,'locked')
  return s
}

test('Only the 5500 detects wires and its passive indication leaves steering manual',()=>{
  for(const truck of ['4250','7500']) {
    const s=atWire({truck})
    toggleGuidance(s)
    run(s,.3,{steer:1})
    assert.equal(s.guidance,undefined)
    assert.ok(!guided(s) && s.steer>.1 && s.limit>creep)
  }
  const s=atWire()
  s.step()
  assert.equal(s.guidance.detected,true)
  assert.equal(s.guidance.mode,'off')
  assert.equal(s.limit,pickerSpeed(s))
  s.step({encoder:[.2]})
  assert.equal(s.discAngle,.2)
})

test('Searching stays manual between wires, across the aisle and beyond the ends',()=>{
  for(const options of [{offset:.936},{yaw:0},{yaw:-77},{x:guidePaths[0].xMin-2},{x:guidePaths[0].xMax+2}]) {
    const s=atWire(options)
    toggleGuidance(s)
    run(s,.9,{steer:.25})
    assert.equal(s.guidance.mode,'search')
    assert.equal(s.guidance.path,-1)
    assert.ok(!s.guidance.detected && !guided(s) && s.steer>.1)
    assert.equal(s.limit,creep)
    toggleGuidance(s)
    s.step()
    assert.equal(s.limit,pickerSpeed(s))
  }
})

test('A single antenna can start acquisition but cannot complete it alone',()=>{
  const s=atWire({x:guidePaths[0].xMin-.3})
  toggleGuidance(s)
  run(s,1.2)
  assert.equal(s.guidance.mode,'acquiring')
  assert.equal(s.guidance.settled,0)
  const away=branch(s)
  run(away,4,{drive:-1})
  assert.equal(away.guidance.mode,'lost')
  assert.equal(away.guidance.reason,'Signal lost')
  run(s,2.6,{drive:1})
  assert.equal(s.guidance.mode,'locked')
  assert.ok(s.o.x>guidePaths[0].xMin)
})

test('A fast pass must slow on the tyres before the guidance takes over',()=>{
  const s=atWire()
  run(s,2,{drive:1})
  assert.ok(s.groundSpeed>1)
  toggleGuidance(s)
  s.step({drive:1})
  assert.equal(s.guidance.mode,'search')
  assert.ok(s.guidance.detected && s.groundSpeed>1)
  assert.equal(s.limit,creep)
  run(s,1,{drive:1})
  assert.equal(s.guidance.mode,'acquiring')
  near(s.groundSpeed,creep,.02)
  run(s,2,{drive:1})
  assert.equal(s.guidance.mode,'locked')
  assert.ok(s.groundSpeed>1)
})

test('Both antennas must stay aligned for 0.8 s at all three tick rates',()=>{
  for (const hz of [240,120,60]) {
    setPhysicsRate(hz)
    const s=new Sim({spawn:'order'})
    toggleGuidance(s)
    run(s,.8-DT,{steer:1})
    assert.equal(s.guidance.mode,'acquiring')
    assert.equal(s.guidance.path,0)
    assert.equal(s.limit,creep)
    s.step({steer:1})
    assert.equal(s.guidance.mode,'locked')
    assert.equal(s.discAngle,0)
    assert.ok(s.palletGripped && s.groundSpeed<.005)
    assert.equal(s.limit,pickerSpeed(s))
  }
})

test('An idle picker holds its heading on the wire at 60 TPS',()=>{
  setPhysicsRate(60)
  const s=lock(new Sim({spawn:'order'}))
  const yaw=s.yaw(), offset=s.guidance.offset
  run(s,3)
  assert.equal(s.guidance.mode,'locked')
  near(s.yaw(),yaw,.001*DEG)
  near(s.guidance.offset,offset,.00002)
  assert.ok(s.wheels.filter(w=>w.normal>0).length===3)
})

// Positive solver drive is forks first. Face each way, 100 mm inside the
// selected lane, and oppose the automatic steering with real input paths.
for(const [path,yaw,offset] of [[0,-90,.1],[1,90,-.1]]) {
  for (const drive of [1,-1]) test('5500 acquires from 100 mm and reverses on wire, yaw '+yaw+' drive '+drive,()=>{
    const s=atWire({path,yaw,offset})
    const u={drive,steer:1,encoder:[.3],center:true}
    const line=guidePaths[path]
    toggleGuidance(s)
    s.step(u)
    assert.equal(s.guidance.mode,'acquiring')
    assert.ok(guided(s) && Math.abs(s.steer)>0 && Math.abs(s.steer)<=1.6*DT)
    near(s.o.z,line.z+offset,.001)
    let peak=0
    for (let i=1;i<12*TPS;i++) {
      s.step(u)
      if(s.guidance.mode==='acquiring') {
        assert.equal(s.limit,creep)
        peak=Math.max(peak,s.groundSpeed)
      } else assert.equal(s.guidance.mode,'locked')
      assert.equal(s.contact,'')
    }
    near(peak,creep,.01)
    assert.equal(s.guidance.path,path)
    assert.equal(s.guidance.mode,'locked')
    assert.equal(s.discAngle,0)
    assert.ok(!s.centring && !s.steerHold && !s.tip)
    assert.ok(s.speed*drive>1.5 && (s.o.x-43)*drive*Math.sign(-yaw)>5)
    near(s.o.z,line.z,.004)
    near(s.yaw(),yaw*DEG,.1*DEG)
    run(s,3,{drive:-drive,steer:-1,keySteer:true})
    assert.ok(s.speed*drive<-.3)
    assert.equal(s.guidance.mode,'locked')
    assert.equal(s.discAngle,0)
    near(s.o.z,line.z,.005)
    toggleGuidance(s)
    s.step({encoder:[-.2]})
    assert.equal(s.discAngle,-.2)
    assert.equal(s.guidance.mode,'off')
  })
}

test('Locked slow and stop bands use both heading and lateral displacement',()=>{
  const base=lock(atWire())
  for(const [offset,angle,mode,slow] of [
    [.040,0,'locked',false],[-.041,0,'locked',true],
    [.076,0,'locked',true],[-.077,0,'lost',false],
    [0,1.59,'locked',false],[0,-1.61,'locked',true],
    [0,2.99,'locked',true],[0,-3.01,'lost',false],
  ]) {
    const s=branch(base)
    pose(s,s.o.x,guidePaths[0].z+offset,-90+angle)
    s.step({drive:1})
    assert.equal(s.guidance.mode,mode)
    assert.equal(s.guidance.slow,slow)
    assert.equal(s.limit,mode==='lost'?0:slow?creep:pickerSpeed(s))
  }
  const s=branch(base)
  pose(s,s.o.x,guidePaths[0].z+.05,-90)
  s.step({drive:1})
  assert.ok(s.guidance.slow)
  run(s,5,{drive:1})
  assert.equal(s.guidance.mode,'locked')
  assert.ok(!s.guidance.slow && s.groundSpeed>1)
  near(s.o.z,guidePaths[0].z,.01)
})

test('An off-wire stop plugs before locking and stays latched until the driver switches off',()=>{
  const s=lock(atWire())
  const u=Object.freeze({drive:1,steer:1})
  run(s,2,u)
  const speed=s.groundSpeed
  assert.ok(speed>1)
  pose(s,s.o.x,s.o.z+.11,-90)
  s.step(u)
  assert.equal(s.guidance.mode,'lost')
  assert.equal(s.guidance.reason,'Off wire')
  assert.ok(!s.guidance.detected && s.groundSpeed>speed-.1)
  assert.equal(driveWheel(s).brakeMode,'autoPlug')
  run(s,2,u)
  assert.equal(driveWheel(s).brakeMode,'locked')
  assert.equal(s.limit,0)
  assert.equal(s.deadmanTime,0)
  assert.ok(s.groundSpeed<.003)
  pose(s,s.o.x,guidePaths[0].z,-90)
  run(s,1,{drive:-1,steer:-1})
  assert.equal(s.guidance.mode,'lost')
  assert.ok(s.groundSpeed<.003 && s.discAngle===0)
  toggleGuidance(s)
  run(s,.7,u)
  assert.ok(s.discAngle>.2 && s.groundSpeed>.1)
})

for(const drive of [1,-1]) test('Outbound magnet slows the truck to the wire end, drive '+drive,()=>{
  const path=guidePaths.length-1
  const edge=drive>0 ? guidePaths[path].xMax : guidePaths[path].xMin
  const s=lock(atWire({path,x:edge-18*drive}))
  const u={drive}
  for(let i=0;i<10*TPS && !s.guidance.end;i++) s.step(u)
  assert.equal(s.guidance.end,drive)
  assert.equal(s.limit,creep)
  assert.ok(s.groundSpeed>2.5)
  near(s.o.x+1.16,edge-drive*guideSlowDistance,.12)
  run(s,2,u)
  near(s.groundSpeed,creep,.015)
  const reset=branch(s)
  reset.step()
  reset.step(u)
  assert.equal(reset.guidance.end,0)
  assert.equal(reset.limit,pickerSpeed(reset))
  const inbound=branch(s)
  inbound.step({drive:-drive})
  assert.equal(inbound.guidance.end,0)
  assert.equal(inbound.limit,pickerSpeed(inbound))
  for(let i=0;i<13*TPS && s.guidance.mode==='locked';i++)s.step(u)
  assert.equal(s.guidance.mode,'lost')
  assert.equal(s.guidance.reason,'Wire end')
  run(s,.8,u)
  assert.ok(s.groundSpeed<.005 && s.limit===0)
  assert.equal(driveWheel(s).brakeMode,'locked')
})

test('Guidance respects gate, tether, lift limits, power loss, depleted battery and tip cutoff',()=>{
  const high=lock(atWire({height:4.5}))
  assert.ok(high.limit>creep && high.limit<high.spec.travelMax)
  assert.equal(high.limit,pickerSpeed(high))
  const base=lock(atWire())
  for (const inhibit of ['gate','tether','brake','depleted','tip','disconnect']) {
    const s=branch(base)
    if(['gate','tether','brake'].includes(inhibit)) {
      if(inhibit!=='brake')pickerSwitch(s,inhibit)
      run(s,.5,{drive:1,lift:1,brake:inhibit==='brake'})
      near(s.h,.17,.001)
      assert.ok(s.groundSpeed<.005)
    }
    if(inhibit==='depleted')s.pack.depleted=true
    if(inhibit==='tip')s.tip=true
    s.step({drive:1,powerLoss:!['depleted','tip'].includes(inhibit)})
    assert.equal(s.guidance.mode,'off')
    assert.ok(!s.guidance.detected)
    assert.ok(s.powerLoss||s.tip)
    toggleGuidance(s)
    assert.equal(s.guidance.mode,'off')
    s.step()
    assert.equal(s.guidance.mode,'off')
  }
})

test('Recover and leaving the cab both disengage guidance',()=>{
  const s=lock(new Sim({spawn:'order'}))
  assert.ok(s.recover())
  assert.equal(s.guidance.mode,'off')
  const fleet=new Fleet(lock(atWire()))
  const first=fleet.active
  assert.ok(fleet.park())
  assert.equal(first.sim.guidance.mode,'off')
  assert.ok(first.sim.gateOpen && !first.sim.tethered)
})

test('The preview and worker snapshot independently follow acquisition through lock',()=>{
  const s=atWire()
  const u={drive:1,steer:-1}
  toggleGuidance(s)
  run(s,.55,u)
  const before={...s.guidance}
  const worker=restore(structuredClone(snapshot(s)))
  const preview=new Predictor()
  preview.read(s,u)
  run(worker,.5,u)
  for(const copy of [worker,preview.future]) {
    assert.notEqual(copy.guidance,s.guidance)
    assert.equal(copy.guidance.mode,'locked')
  }
  assert.deepEqual(s.guidance,before)
  run(s,.5,u)
  for(const copy of [worker,preview.future]) {
    assert.deepEqual(copy.guidance,s.guidance)
    assert.deepEqual(point(copy),point(s))
  }
})
