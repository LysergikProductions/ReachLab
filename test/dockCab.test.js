import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Box3, PerspectiveCamera, Raycaster, Vector3 as V, Quaternion } from 'three'
import { dockBody } from '../src/dockBody.js'
import { Deck, CabMonitor, homeEye, placeInCab } from '../src/cab.js'
import { dockCab } from '../src/dockCab.js'
import { aimDetail, setDetail } from '../src/walkaround.js'
import { Sim } from '../src/physics.js'
import { DEG } from '../src/spec.js'
const near=(n,want,tol=1e-6)=>assert.ok(Math.abs(n-want)<tol,n+' vs '+want)
function withConsole(run) {
  const old=globalThis.document, noop=()=>{}, ui={horn:false,strings:[]}
  const paint=new Proxy({
    measureText:()=>({width:880}),
    fillText: label=>ui.strings.push(label),
  },{get:(t,k)=>t[k]??noop})
  globalThis.document={
    createElement:()=>({getContext:()=>paint}),
    getElementById:()=>({classList:{toggle:noop,contains:()=>ui.horn},setAttribute:noop})
  }
  try {run(ui)} finally {if(old)globalThis.document=old;else delete globalThis.document}
}

test('4250 • left crank and angled right hand control follow input separately from the 7500',()=>withConsole(ui=>{
  const deck=new Deck(new Group()), s=new Sim({truck:'4250',mass:0})
  const draw=()=>{deck.update(s,{netKg:0,h:s.h});deck.root.updateMatrixWorld(true)}
  draw()
  const d=deck.dockControls, {control}=d
  const eye=placeInCab(homeEye(),s)
  const visibleHandles=()=>{
    const handles=[]
    deck.root.traverseVisible(p=>{if(p.name.includes('single-axis control'))handles.push(p)})
    return handles
  }
  const pin=control.travel.getWorldPosition(new V()), crank=d.tiller.getWorldPosition(new V())
  // A transverse stance. The right hand is ahead of the operator, the
  // left hand across the open floor, the steering spindle further aft.
  near(eye.distanceTo(new V(.163,1.808,-.067)),0)
  near(crank.distanceTo(new V(-.237,1.097,-.011)),0)
  near(pin.distanceTo(new V(.03314,1.120,-.33093)),0,1e-5)
  near(control.lift.getWorldPosition(new V()).distanceTo(new V(-.01204,1.26667,-.38844)),0,1e-5)
  near(control.root.getWorldQuaternion(new Quaternion()).angleTo(
    new Quaternion().setFromAxisAngle(new V(0,1,0),.515)),0)
  for(let i=-20;i<=20;i++){
    const a=i/20
    s.operatorInput={joystick:a,lift:-a,side:a,tilt:-a,extend:a}
    s.deadmanTime=a<0?.25:0
    s.powerLoss=i===2
    s.discAngle=a*7
    ui.horn=a>0
    draw()
    const shown=visibleHandles()
    assert.ok(shown.length===1 && shown[0]===d.handle)
    assert.ok(!deck.control.root.visible && !deck.footwell.visible)
    assert.ok(!deck.ring.visible && !deck.stop.visible && !deck.reachDashboard.visible)
    near(d.tiller.rotation.y,-7*a)
    near(d.cap.position.y,i===2?-.010:0)
    near(d.pedal.rotation.z,a<0?.077:0)
    near(control.travel.rotation.x,-20*DEG*a)
    near(control.lift.rotation.z,25*DEG*a)
    near(control.hat.quaternion.angleTo(new Quaternion()),11*DEG*Math.min(1,Math.SQRT2*Math.abs(a)))
    near(control.horn.position.y,ui.horn?-.003:0)
    near(control.extend.position.y,-.0026*Math.max(0,a))
    near(control.retract.position.y,-.0026*Math.max(0,-a))
    near(control.travel.getWorldPosition(new V()).distanceTo(pin),0)
    const b=new Box3().setFromObject(control.travel,true)
    assert.ok(b.min.y>1.08 && b.max.y<1.32 && b.min.x>-.08 && b.max.x<.09 && b.max.z<-.26)
  }
  const reach=new Sim({truck:'7500',mass:0})
  deck.update(reach,{netKg:0,h:reach.h})
  assert.equal(visibleHandles().length,1)
  assert.ok(!d.root.visible && deck.footwell.visible && deck.ring.visible && deck.stop.visible)
  near(deck.stopCap.position.y,0)
  near(deck.stop.position.distanceTo(new V(.308,1.3,-.426)),0)
  near(placeInCab(homeEye(),reach).distanceTo(homeEye()),0)
  draw()
  assert.ok(visibleHandles()[0]===d.handle)
}))

test('4250 • offset step, inclined mat, open rear entrance and D-shaped presence pedal',()=>withConsole(()=>{
  const chassis=new Group(), guard=dockCab(chassis), deck=new Deck(chassis)
  const body=dockBody(chassis)
  const s=new Sim({truck:'4250',mass:0})
  deck.update(s,{netKg:0,h:s.h})
  chassis.updateMatrixWorld(true)
  near(new Box3().setFromObject(guard,true).max.y,2.235)
  const floor=body.children.find(c=>c.name.startsWith('Offset entry'))
  const surface=(x,z)=>new Raycaster(new V(x,.5,z),new V(0,-1,0)).intersectObject(floor)[0].point.y
  near(surface(.38,.14),.239,.004)
  near(surface(.12,.14),.278,.004)
  assert.ok(surface(.29,.14)>.25 && surface(.29,.14)<.265)
  for(const height of [.32,.61,.80,.93]) {
    const entry=x=>new Raycaster(new V(x,height,.5),new V(0,0,-1)).intersectObject(floor)[0].point.z
    for(const x of [.006,.17,.34])assert.ok(entry(x)<-.20)
    for(const x of [-.16,.46])assert.ok(entry(x)>.09)
  }
  let down
  for(const time of [0,.2]){
    s.deadmanTime=time
    deck.update(s,{netKg:0,h:s.h})
    chassis.updateMatrixWorld(true)
    const pedal=deck.dockControls.pedal
    const b=new Box3().setFromObject(pedal,true)
    assert.ok(b.min.x>-.03 && b.max.x<.12 && b.min.z>-.29 && b.max.z<-.13)
    near(b.min.y,.280,.0001)
    near(b.max.y,time===0?.2901:.3000,.00015)
    if(time===0)down=b.max.y
    else near(b.max.y-down,.010,.002)
  }
}))

test('4250 • the monitor stays mounted in Cab and Orbit only, with inspection views clear',()=>withConsole(()=>{
  const view={truck:{g:new Group()},mode:'Cab',detail:-1}
  const mon=new CabMonitor(view), s=new Sim({truck:'4250',mass:0})
  for(const size of [0,1,2])for(const mode of ['Cab','Orbit','Overhead','Forks','Blades']) {
    mon.size=size
    view.mode=mode
    mon.place(s)
    assert.equal(mon.rig.visible,!!size&&(mode==='Cab'||mode==='Orbit'))
    if(mon.rig.visible) {
      const mount=mon.rig.position.clone().add(new V(-.381,2.043,-.640))
      near(mount.x,.459)
      near(mount.y,2.082)
      near(mount.z,-.717)
    }
  }
  view.mode='Orbit'
  for(let i=0;i<10;i++){
    view.detail=i
    mon.place(s)
    assert.equal(mon.rig.visible,false)
  }
}))

test('A switch in Orbit refreshes the fork display once before caching the distant view',()=>withConsole(()=>{
  let passes=0
  const view={
    truck:{g:new Group()}, mode:'Orbit', detail:-1,
    cam:new PerspectiveCamera(90,1,.026,95),
    ren:{shadowMap:{autoUpdate:true},setRenderTarget(){},render(){passes++}}
  }
  view.cam.position.set(0,2,1)
  view.cam.lookAt(-.22,1.98,-.52)
  view.cam.updateMatrixWorld()
  const mon=new CabMonitor(view)
  for(const truck of ['7500','4250','7500']){
    const s=new Sim({truck,mass:0})
    const before=passes
    mon.draw(s)
    mon.draw(s)
    assert.equal(mon.feedTruck,truck)
    assert.equal(passes,before+1)
  }
}))

test('4250 • operator preset starts at the exact cab eye and restores the user’s console orbit',()=>{
  const old=globalThis.document, items={}, ui={clean:false}
  const get=k=>items[k]??={hidden:true,setAttribute(){},classList:{toggle(){},contains(){return ui.clean}}}
  globalThis.document={body:get('body'),getElementById:get,querySelectorAll(){return []}}
  try {
    const v={inspectDock:true,detail:-1,cam:new PerspectiveCamera(77,1.6,.02,100)}
    const s=new Sim({truck:'4250',mass:0})
    setDetail(v,8)
    const handPan=new V(.03,.06,-.05)
    Object.assign(v,{az:.7,elv:.6,zoom:.75,detailPan:handPan})
    const button=get('soloPart')
    assert.ok(!button.hidden)
    assert.equal(button.textContent,'Operator view')
    button.onclick()
    const eye=s.world(placeInCab(homeEye(),s))
    for(const [w,h,sidebar] of [[1440,900,300],[1080,675,275],[900,820,0],[780,500,0]]){
      v.w=w
      v.h=h
      ui.clean=!sidebar
      aimDetail(v,s,sidebar,12,sidebar+12)
      near(v.cam.position.distanceTo(eye),0)
      const centre=s.world(new V(-.083,1.086,-.230))
      near(v.detailTarget.distanceTo(centre),0)
      // Double-clicking a preset clears any subsequent orbit movement.
      v.az+=.09
      setDetail(v,8)
    }
    button.onclick()
    near(v.az,.7)
    near(v.elv,.6)
    near(v.zoom,.75)
    near(v.detailPan.distanceTo(handPan),0)
    setDetail(v,6)
    assert.equal(button.textContent,'Isolate')
    assert.equal(v.soloPart,false)
  }finally{
    if(old)globalThis.document=old
    else delete globalThis.document
  }
})
