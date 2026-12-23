// Run from the source root with node qa/spinner-sweep.mjs.
// Count actual spinner travel. Whole revolutions end on the starting pixel.
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { Deck } from '../src/cab.js'
import { PickerCab } from '../src/pickerCab.js'
import { drawTiller } from '../src/tiller.js'
import { setPhysicsRate, TPS } from '../src/spec.js'

const tau = 2*Math.PI
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
function close(a,b,label,eps=1e-8) {
  assert.ok(Math.abs(a-b) < eps, label+' expected '+b+' got '+a)
}

// Record the actual spinner bearing and the separate yellow axle indicator
// from the 2D drawing commands. Undo the artwork's vertical foreshortening.
const noop = () => {}
const gradient = () => ({addColorStop:noop})
const canvas = extra => new Proxy({
  createLinearGradient:gradient, createRadialGradient:gradient,
  measureText:() => ({width:300}), ...extra,
}, {get:(o,k)=>o[k]??noop})
let axle, knob, locked
const overlay = canvas({
  clearRect(){axle=knob=undefined; locked=false},
  ellipse(x,y,rx,ry) {
    if (rx===7 && ry===8) axle=Math.atan2(x,-y)
    if (rx===16 && ry===13) knob=[x,y]
  },
  fillText(label){if (label==='LOCK') locked=true},
})
const element={classList:{contains:()=>false,toggle:noop},setAttribute:noop}
globalThis.document={
  body:{classList:{contains:key=>key==='cabview'}},
  getElementById:id=>id==='disc'?{getContext:()=>overlay}:element,
  createElement:()=>({getContext:()=>canvas()}),
}
const deck = new Deck(new Group())
const platform = new PickerCab(new Group())

// The spinner is the tallest part of each moving assembly. Find the
// centre of its cap in the actual baked geometry. Track that point in the
// stationary housing's axes as the operator station updates the mesh.
function spinnerProbe(wheel, radius, picker) {
  // The 5500's spinner protrudes along local Z. Positive disc movement
  // takes +X toward -Y on that face, and toward +Z on the other two.
  const axis=picker?'z':'y'
  const across=point=>picker?-point.y:point.z
  wheel.updateWorldMatrix(true,true)
  const inverse=wheel.matrixWorld.clone().invert()
  const box=new Box3(), point=new Vector3()
  wheel.traverseVisible(mesh=>{
    if (!mesh.isMesh) return
    const p=mesh.geometry.attributes.position
    const transform=inverse.clone().multiply(mesh.matrixWorld)
    for (let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(transform)
      if (point[axis]>box.max[axis]+1e-6) box.makeEmpty()
      if (point[axis]>=box.max[axis]-1e-6) box.expandByPoint(point)
    }
  })
  const cap=box.getCenter(new Vector3())
  close(Math.hypot(cap.x,across(cap)),radius,'spinner radius in m',1e-6)
  return () => {
    wheel.localToWorld(point.copy(cap))
    wheel.parent.worldToLocal(point)
    return Math.atan2(across(point)-across(wheel.position),point.x-wheel.position.x)
  }
}

function sweep(truck,mode) {
  const dock=truck==='4250', picker=truck==='5500'
  // Use the browser's 4250 ratio and both free-spinning trucks' defaults.
  const sim=new Sim({truck,assist:false,mass:0,...(dock?{tillerRatio:3.25}:{})})
  const stop=sim.spec.steerLimit
  const fullTurns=picker?3:6
  const ratio=dock?3.25:fullTurns*Math.PI/stop
  const station=picker?platform:deck
  station.update(sim)
  const wheel=picker?platform.disc:dock?deck.dockControls.tiller:deck.tiller
  const read3D=spinnerProbe(wheel,picker ? .121 : dock ? .106 : .101,picker)
  const turns=[0,0]
  let previous
  function sample() {
    station.update(sim)
    drawTiller(sim)
    assert.ok(knob,'missing spinner bearing on overlay')
    close(axle,sim.steer,'axle indicator')
    assert.equal(locked,Math.abs(sim.steer)>=stop-1e-9)
    const angles=[Math.atan2(knob[1]/(picker?55:dock?70*.825:57),knob[0]/(picker?67:70)),read3D()]
    close(wrap(angles[0]-angles[1]),0,'overlay and 3D spinner phase',1e-6)
    if (previous) for (let i=0;i<2;i++) {
      const movement=wrap(angles[i]-previous[i])
      assert.ok(Math.abs(movement)<.6,'unexpected frame jump')
      turns[i]+=movement/tau
    }
    previous=angles
  }
  function drive(sign,arriving) {
    if (mode==='encoder') {
      // The 4250 must absorb excess input on the arrival tick. Stop
      // the free-spinning encoders precisely to measure each sweep.
      const remaining=Math.abs(sign*stop-sim.steer)*ratio
      const step=!dock && arriving?Math.min(remaining,tau/TPS):tau/TPS
      sim.steering({encoder:[sign*step]})
    } else sim.steering({keySteer:true,steer:sign,fine:mode==='fine'})
    sample()
  }
  sample()
  for (const sign of [-1,1,-1]) {
    const start=turns.slice(), origin=sim.steer
    let ticks=0
    while (Math.abs(sim.steer-sign*stop)>1e-10) {
      assert.ok(++ticks<20*TPS,'failed to reach lock')
      drive(sign,true)
      if (ticks===1 && origin!==0) {
        assert.ok(sign*(sim.steer-origin)>0 && !locked,'reversal must release the stop immediately')
        if (mode==='encoder') close(sim.steer-origin,sign*tau/(TPS*ratio),'first reverse input')
      }
      const expected=(sim.steer-origin)*ratio/tau
      turns.forEach((n,i)=>close(n-start[i],expected,i?'3D turns':'overlay turns'))
    }
    close(sim.steer,sign*stop,'axle at stop')
    if (dock) close(sim.discAngle,sign*stop*ratio,'crank on terminal tick')
    const delta=turns.map((n,i)=>n-start[i])
    if (!dock) delta.forEach(n=>close(n,origin===0?-fullTurns/2:fullTurns*sign,'lock sweep'))

    // Push against each stop for half a second, then immediately reverse
    // into the next sweep. No release, centring command or state reset.
    const arrival=turns.slice(), disc=sim.discAngle, hits=sim.lockCount
    for (let t=0;t<TPS/2;t++) {
      drive(sign,false)
      close(sim.steer,sign*stop,'axle while held')
      assert.equal(sim.lockCount,hits)
      if (dock) close(sim.discAngle,disc,'fixed crank angle')
      const extra=(sim.discAngle-disc)/tau
      turns.forEach((n,i)=>close(n-arrival[i],extra,i?'3D at stop':'overlay at stop'))
    }
    if (!dock) assert.ok(sign*(sim.discAngle-disc)>1,truck+' must continue to spin at lock')
    if (origin!==0) console.log(truck,TPS,mode,sign>0?'L→R':'R→L',
      'overlay',delta[0].toFixed(9),'3D',delta[1].toFixed(9),'turns',
      'held at lock',...turns.map((n,i)=>(n-arrival[i]).toFixed(9)))
  }
}
for (const hz of [60,120,240]) {
  setPhysicsRate(hz)
  for (const truck of ['7500','4250','5500']) {
    for (const mode of ['fine','normal','encoder']) sweep(truck,mode)
  }
}
console.log('PASS')
