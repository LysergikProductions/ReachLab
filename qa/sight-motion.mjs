// Run from the project root with node qa/sight-motion.mjs.
// Use the live vehicle geometry and hydraulic model in an empty aisle.
// The in-process sightline solver is deterministic. No GPU is needed.
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 as V } from 'three'
import { View } from '../src/view.js'
import { Vehicle } from '../src/truck.js'
import { Sim } from '../src/physics.js'
import { CabSight } from '../src/cabSight.js'
import { CabMonitor, homeEye, placeInCab } from '../src/cab.js'
import { travelPose } from '../src/cabTurn.js'
import { cabDefaults } from '../src/cabProfiles.js'
import { DEG, TPS } from '../src/spec.js'
import { tipLocal, toe } from '../src/flex.js'
import { forkRot, face, loadBase, loadRot } from '../src/inertia.js'
import { halfWidth, halfDepth } from '../src/palletDims.js'

const noop = () => {}
const paint = new Proxy({
  measureText: () => ({width:450}),
  createLinearGradient: () => ({addColorStop:noop}),
  createRadialGradient: () => ({addColorStop:noop})
}, {get:(t,k) => t[k] ?? noop})
const element = {classList:{toggle:noop,contains:()=>false},setAttribute:noop}
globalThis.document = {
  createElement: () => ({getContext:()=>paint}),
  getElementById: () => element,
  body: element,
}
const scene = new Group(), truck = new Vehicle(scene)
const hz = 60, dt = 1/hz
assert.equal(TPS % hz,0)
const v = Object.assign(Object.create(View.prototype),{
  mode:'Cab', truck, detail:-1, zoom:1, autoSight:true, cabTurn:{},
  w:1280, h:800, depot:{wall:{},frameTrailers:noop}, cam:new PerspectiveCamera(77,1.6,.026,95),
})
v.monitor = new CabMonitor(v)
const round = x => Math.round(x * 1000) / 1000
const mm = p => p.toArray().map(x=>Math.round(x*1000))
const camera = v.cam
const inFrame = p => Math.abs(p.x)<=1 && Math.abs(p.y)<=1 && Math.abs(p.z)<=1
const reverse = process.argv.includes('--down')

// Centre of each unloaded tip, or seven points across the carried pallet's
// leading underside. Check them from the actual filtered eye at scan times.
function targets(s,eye) {
  if (s.load) {
    const w = halfWidth(s.load), d = halfDepth(s.load)
    return [-w,-w+.055,-.044,0,.044,w-.055,w].map(x=>
      new V(x,0,-d).applyQuaternion(loadRot(s)).add(loadBase(s)))
  }
  const q = forkRot(s), n = new V(0,1,0).applyQuaternion(q)
  return [-1,1].map(side=>{
    const p = tipLocal(s,side).applyQuaternion(q).add(face(s))
    if (p.dot(n)>eye.dot(n)) p.addScaledVector(n,-toe)
    return p
  })
}

function sweep(model,mass) {
  const s = new Sim({truck:model, height:.17, mass, spawn:'open'})
  v.cabFov = Number(process.env.FOV || cabDefaults(model).cabFov)
  const sight = new CabSight(()=>null)
  const rest = travelPose(s, v.cabFov)
  Object.assign(v,{sight, current:s, ...rest, eye:rest.eye.clone()})
  let velocity=new V(), pitchRate=0, lastScan=null
  let peakSpeed=0,peakAcc=0,peakPitch=0,peakPitchAcc=0,heightAtPeakAcc=0
  let zMin=Infinity,zMax=-Infinity,path=0,scanCount=0,clearCount=0,hasTarget=0,monitorInFrame=0
  let frames=0,hold=0,stage=0,descending=false
  const poses=[]
  let clearRays=0, totalRays=0, bothEnds=0, fullGlass=0, finalTargetY=0, finalGlassY=0, lastVisible=0
  let maxGlassBottom=0,minTargetY=Infinity,minLeftGlass=Infinity, minMargin=Infinity, minTargetMargin=Infinity
  for (let i=0;i<90*hz;i++) {
    const lift=descending?-1:1
    for (let k=0;k<TPS/hz;k++) s.step({lift:hold?0:lift})
    // Release above the floor so the hydraulic run-out never deposits the load.
    if (descending ? s.h<=.34 : s.h>=s.spec.lift-1e-5) hold++
    assert.ok(!s.tip)
    assert.equal(!!s.load, !!mass, model+' load state changed at '+s.h+' m, descending '+descending)
    const prev=v.eye.clone(), prevPitch=v.tilt
    sight.tick(v,s,dt,false)
    v.monitor.place(s)
    truck.update(s)
    truck.inspection.visible=false
    truck.load.visible=!!s.load
    v.camera(s)
    if (sight.weight>0 || sight.active) {
      const speed=v.eye.clone().sub(prev).multiplyScalar(hz)
      const acc=speed.distanceTo(velocity)*hz
      const rate=(v.tilt-prevPitch)*hz/DEG
      peakSpeed=Math.max(peakSpeed,speed.length())
      if (acc>peakAcc) {peakAcc=acc;heightAtPeakAcc=s.h}
      peakPitch=Math.max(peakPitch,Math.abs(rate))
      peakPitchAcc=Math.max(peakPitchAcc,Math.abs(rate-pitchRate)*hz)
      velocity=speed
      pitchRate=rate
      path+=speed.length()*dt
      zMin=Math.min(zMin,v.eye.z);zMax=Math.max(zMax,v.eye.z)
      const eye=placeInCab(v.eye.clone(),s)
      const screen = s.dock ? truck.deck.dockDisplay?.screen ?? v.monitor.screen : truck.deck.display.screen
      const centre = screen.getWorldPosition(new V()).project(camera)
      if (inFrame(centre)) monitorInFrame++
      const corners = [[-.5,-.5],[-.5,.5],[.5,-.5],[.5,.5]].map(([x,y])=>screen.localToWorld(new V(x,y,0)).project(camera))
      const visible = corners.every(inFrame)
      if (visible) fullGlass++
      // Once the gaze has risen through level, keep the whole display visible.
      if (s.dock || v.tilt >= 0) assert.ok(visible, 'display clipped during automatic lean')
      maxGlassBottom=Math.max(maxGlassBottom,...corners.map(c=>(1-c.y)*400))
      minLeftGlass=Math.min(minLeftGlass,...corners.map(c=>(1+c.x)*640))
      minMargin=Math.min(minMargin,...corners.map(c=>Math.min(1-Math.abs(c.y),1-Math.abs(c.x))))
      finalGlassY=centre.y
      const currentTargets=targets(s,eye)
      const projected=currentTargets.map(t=>s.world(t.clone()).project(camera))
      // At 1280 × 800 the Reach toolbar wraps to two rows at the left.
      // Keep 24 px clear of its right/bottom edges (376,166), the header
      // (66) and the stability panel (982). The space above the mast is open.
      if (!reverse && model==='7500') for (const c of projected) {
        const x=(1+c.x)*v.w/2, y=(1-c.y)*v.h/2
        assert.ok(x<982-24 && y>66+24 && (x>376+24 || y>166+24),
          'Working edge overlaps the Reach controls at '+round(x)+', '+round(y))
      }
      minTargetY=Math.min(minTargetY,...projected.map(c=>(1-c.y)*400))
      finalTargetY=projected.reduce((a,p)=>a+p.y,0)/projected.length
      minTargetMargin=Math.min(minTargetMargin,...projected.map(c=>Math.min(1-Math.abs(c.y),1-Math.abs(c.x))))
      frames++
      if (sight.last && lastScan!==sight.last) {
        lastScan=sight.last
        scanCount++
        const points=currentTargets
        const hits=points.map(p=>sight.local.clear(eye,p))
        totalRays+=hits.length
        lastVisible=hits.filter(Boolean).length
        clearRays+=lastVisible
        if (lastVisible>0) clearCount++
        if (hits[0]&&hits.at(-1)) bothEnds++
        if (process.env.SCANS) console.log('scan',model,mass,round(s.h),...mm(v.eye),lastVisible,'of',points.length,'candidate',sight.last.visible,sight.last.eye.map(round))
        if (points.some(p=>inFrame(s.world(p.clone()).project(camera)))) hasTarget++
      }
      if (s.h>=stage && !hold && !descending) {
        poses.push([round(s.h),...mm(v.eye)])
        stage=Math.ceil((s.h+.0001)*2)/2
      }
      if (process.env.TRACE) console.log('frame',model,mass,i,round(s.h),...mm(v.eye),round(v.tilt/DEG),round(speed.length()),round(acc))
    }
    if (hold>hz*1.5) {
      if (!reverse || descending) break
      descending=true
      hold=0
    }
  }
  assert.ok(hold>hz,'failed to reach lift limit')
  assert.ok(scanCount>10)
  if (!reverse) assert.equal(sight.kind,mass?'pallet':'tips')
  else assert.ok(!sight.weight && descending)
  assert.ok([peakSpeed,peakAcc,peakPitch,peakPitchAcc].every(Number.isFinite))
  // After the last scan, the damped camera still has another 1.5 seconds
  // to settle. Recheck against a fresh scene from this final eye position.
  const finalEye=placeInCab(v.eye.clone(),s)
  const finalTargets=targets(s,finalEye)
  sight.local.load(sight.scene.collect(v,s,finalTargets))
  const settledClear=finalTargets.filter(p=>sight.local.clear(finalEye,p)).length
  assert.equal(hasTarget,scanCount, 'working edge went out of view')
  assert.ok(fullGlass > 0, 'display never returned to view')
  assert.ok(peakSpeed<.32 && peakAcc<1.25,'abrupt eye movement')
  if (!reverse) {
    assert.equal(settledClear,finalTargets.length, 'blocked after settling at full lift')
    assert.ok(v.eye.z>homeEye().z+.045)
    // Default 1280 by 800 cab. Leave room for the two HUD strips.
    assert.ok(maxGlassBottom<631)
    if (s.dock) assert.ok(minTargetY>130)
  } else {
    assert.ok(v.eye.distanceTo(rest.eye)<.0001)
    assert.ok(Math.abs(v.look-rest.look)<.0001 && Math.abs(v.tilt-rest.tilt)<.0001)
  }
  console.log(model,mass?'1100 kg pallet':'empty forks',JSON.stringify({
    maxGlassBottom:round(maxGlassBottom),minTargetY:round(minTargetY),minLeftGlass:round(minLeftGlass),
    scans:scanCount,targetInFrame:hasTarget,clearScans:clearCount,
    clearRays,totalRays,bothEnds,lastScanClearRays:lastVisible,settledClear,
    monitorCentreInFramePct:round(100*monitorInFrame/frames),fullGlassPct:round(100*fullGlass/frames),
    minGlassMarginNDC:round(minMargin),minTargetMarginNDC:round(minTargetMargin),
    lastGlassNDCy:round(finalGlassY),lastTargetNDCy:round(finalTargetY),
    peakEyeMS:round(peakSpeed),peakEyeMS2:round(peakAcc),peakAccAtM:round(heightAtPeakAcc),
    peakPitchDegS:round(peakPitch),peakPitchDegS2:round(peakPitchAcc),
    pathM:round(path),zRangeMM:[Math.round(zMin*1000),Math.round(zMax*1000)],
    finalEyeMM:mm(v.eye),pitchDeg:round(v.tilt/DEG),heightAndEye:poses,
  }))
}
for (const model of ['7500','4250']) for (const mass of [0,1100]) sweep(model,mass)

// Match the low, back-tilted empty pallet and the same pallet at shelf height.
// Ray-test the top of the leading board over the real 7500 backrest.
function checkReachViews() {
  const s=new Sim({truck:'7500', height:.19, mass:29, tilt:4, shift:-.037, spawn:'open'})
  const {cabFov}=cabDefaults('7500')
  const sight=new CabSight(()=>null), rest=travelPose(s,cabFov)
  Object.assign(v,{sight,current:s,...rest,eye:rest.eye.clone(),cabFov})
  const pose=()=>{
    v.monitor.place(s)
    truck.update(s)
    truck.inspection.visible=false
    truck.load.visible=!!s.load
    v.camera(s)
  }
  for(let i=0;i<2*TPS && s.h>.1945;i++) s.step({lift:-1,fine:true})
  for(let i=0;i<TPS/2;i++) s.step({})
  assert.ok(Math.abs(s.h-.19)<.002)
  pose()
  const box=s.pickup.box
  const base=s.local(new V(box.p.x,box.p.y,box.p.z))
  const rot=s.q.clone().invert().multiply(box.q)
  const leading=[-.16,-.11,-.06,0,.06,.11,.16].map(x=>
    new V(x,box.p.height,.005-halfDepth(box.p)).applyQuaternion(rot).add(base))
  sight.connect()
  sight.local.load(sight.scene.collect(v,s,leading))
  assert.ok(leading.every(p=>sight.local.clear(v.eye,p)), 'leading board hidden behind the backrest')
  for(let i=0;i<9*TPS && s.h<2.8;i++) s.step({lift:1})
  for(let i=0;i<2*TPS && s.h<3.1125;i++) s.step({lift:1,fine:true})
  for(let i=0;i<TPS;i++) s.step({})
  assert.ok(Math.abs(s.h-3.12)<.002 && s.load?.mass===29)
  pose()
  for(let i=0;i<240;i++) {sight.tick(v,s,dt,false);v.camera(s)}
  assert.ok(v.eye.x>rest.eye.x && v.tilt>.4 && sight.last.visible>0, 'lost the right-hand sightline')
  console.log('7500, 29 kg, 3.12 m',mm(v.eye),'mm',round(v.tilt/DEG),'degrees',sight.last.visible,'clear rays')
}
checkReachViews()
console.log('PASS')
