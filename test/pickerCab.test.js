import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Box3, Vector3 as V, Raycaster} from 'three'
import {PickerCab} from '../src/pickerCab.js'
import {dockHandle} from '../src/dockHandle.js'
import {DEG,pickerTruck} from '../src/spec.js'
import {pickerKnob} from '../src/tiller.js'

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const bounds=g=>new Box3().setFromObject(g,true)
function station(run){
  const documentBefore=globalThis.document
  const ui={horn:false,labels:[]}
  const paint=new Proxy({
    measureText:()=>({width:800}),fillText:text=>ui.labels.push(text)
  },{get:(t,k)=>t[k]??(()=>{})})
  globalThis.document={
    createElement:()=>({getContext:()=>paint}),
    getElementById:()=>({classList:{contains:()=>ui.horn}})
  }
  try {
    const head=new Group(),cab=new PickerCab(head)
    const s={picker:true,pack:{charge:86},speed:0,h:pickerTruck.minLift,steer:0,discAngle:0,
      gateFraction:0,tethered:true,palletLocked:false}
    const draw=(gauges=s)=>{
      cab.update(s,gauges)
      head.updateMatrixWorld(true)
    }
    draw()
    run({s,head,cab,draw,ui})
  } finally {
    if(documentBefore)globalThis.document=documentBefore
    else delete globalThis.document
  }
}

test('5500 • deck, shoes, mesh and overhead guard follow the fork top',()=>station(({head,cab,draw})=>{
  const b=bounds(head)
  near(b.min.x,-.4955);near(b.max.x,.4955)
  near(b.max.z,.724);near(b.min.z,-.279)
  near(b.max.y,2.159);near(b.min.y,-.038)
  const ray=(origin,vector)=>new Raycaster(origin,vector).intersectObject(head)[0]
  const floor=()=>ray(new V(.27,head.position.y+.50,.21),new V(0,-1,0)).point.y
  near(floor(),.114)
  // The right-hand pocket must remain a genuine cutout across the grip.
  const through=ray(new V(-.29,1.19,0),new V(0,0,1))
  assert.ok(through.point.z>.565)
  const mesh=ray(new V(0,1.70,.15),new V(0,0,1))
  assert.ok(mesh.point.z>.64&&mesh.point.z<.67)
  assert.equal(ray(new V(.02,1.70,.15),new V(0,0,1)),undefined)
  const disc=cab.disc.getWorldPosition(new V())
  head.position.y=pickerTruck.lift
  draw()
  near(floor(),pickerTruck.lift+.114)
  near(bounds(head).max.y,pickerTruck.lift+2.159)
  near(cab.disc.getWorldPosition(new V()).y,disc.y+pickerTruck.lift)
}))

test('5500 • Joystick 01 shares all three sets of mouldings with the 4250, with independent joints',()=>station(({cab})=>{
  const dock=dockHandle(new Group())
  const grip=cab.control
  const lod=g=>g.root.getObjectByName('Travel pin assembly').levels
  assert.equal(grip.levels.length,3)
  for(const [i,level] of grip.levels.entries()){
    near(lod(grip)[i].distance,lod(dock)[i].distance)
    let triangles=0
    for(const [j,joint] of level.entries()){
      const original=dock.levels[i][j]
      assert.ok(joint!==original&&joint.name===original.name)
      near(joint.parent.position.distanceTo(original.parent.position),0)
      near(joint.parent.quaternion.angleTo(original.parent.quaternion),0)
      const a=joint.children[0],b=original.children[0]
      assert.ok(a.geometry===b.geometry&&a.material===b.material)
      triangles+=a.geometry.index.count/3
    }
    assert.equal(triangles,[219380,39625,12799][i])
  }
}))

test('5500 • fixed bearing and clearance at both travel and roller stops, W toward the mast and S toward the forks',()=>station(({head,cab,s,draw})=>{
  const {mount,travel,lift,seat,saddle}=cab.control
  const spindle=travel.getWorldPosition(new V())
  near(spindle.distanceTo(new V(-.213,1.016,.402)),0)
  assert.ok(cab.disc.getWorldPosition(new V()).x>0&&spindle.x<0)
  const bearing=bounds(mount),base=bounds(seat)
  near(base.min.y,bounds(saddle).max.y)
  near(base.min.y,.9573)
  // Probe the raked pocket behind the moving shell. The tray is 42 mm
  // below the pin. Both clear the whole swept envelope, including buttons.
  const cowl=head.getObjectByName('Moving platform, cowl and overhead guard')
  let wall=Infinity
  for(const x of [-.258,-.216,-.174])for(const y of [.980,1.093,1.216]){
    const hit=new Raycaster(new V(x,y,0),new V(0,0,1)).intersectObject(cowl)[0]
    wall=Math.min(wall,hit.point.z)
  }
  assert.ok(wall>.564)
  for(const up of [-1,1]){
    let previousZ=Infinity
    for(let i=-10;i<=10;i++){
      const x=i/10
      s.operatorInput={joystick:x,lift:up,extend:x}
      draw()
      const b=bounds(travel)
      assert.ok(b.min.x>-.258&&b.max.x<-.174)
      assert.ok(b.min.y>spindle.y-.042+.006&&b.max.y<1.216)
      assert.ok(b.min.z>.337&&b.max.z<wall-.006)
      const z=lift.getWorldPosition(new V()).z
      assert.ok(z<previousZ)
      previousZ=z
      near(travel.getWorldPosition(new V()).distanceTo(spindle),0)
      assert.ok(bearing.equals(bounds(mount))&&base.equals(bounds(seat)))
    }
  }
}))

test('5500 • separate lift, traction, pedal, horn, plungers, steering and disconnect motion',()=>station(({cab,s,ui,draw})=>{
  const spinner=cab.disc.getObjectByName('Spinner')
  assert.ok(spinner)
  for(let i=-10;i<=10;i++){
    const x=i/10
    s.operatorInput=Object.freeze({joystick:x,lift:-x,extend:x,side:x,tilt:x})
    ui.horn=x>0
    s.discAngle=3*Math.PI*x
    s.deadmanTime=+ui.horn
    s.powerLoss=i===-2
    draw()
    for(const [,travel,lift,hat,press,release,horn] of cab.control.levels){
      near(travel.rotation.x,20*DEG*x)
      near(lift.rotation.z,25*DEG*x)
      near(hat.quaternion.w,1)
      near(press.position.y,-.0026*Math.max(0,x))
      near(release.position.y,-.0026*Math.max(0,-x))
      near(horn.position.y,ui.horn?-.003:0)
    }
    near(cab.stop.position.z,s.powerLoss?.003:.013)
    near(cab.pedal.position.y,ui.horn?.130:.119)
    near(cab.disc.rotation.z,-s.discAngle)
    const p=spinner.position.clone().applyQuaternion(cab.disc.quaternion)
    near(p.x,.121*Math.cos(pickerKnob+s.discAngle))
    near(p.y,-.121*Math.sin(pickerKnob+s.discAngle))
  }
  delete s.operatorInput
  s.handle=-.5
  s.liftFlow=.21
  draw()
  near(cab.control.travel.rotation.x,-10*DEG)
  near(cab.control.lift.rotation.z,-12.5*DEG)
}))

test('5500 • gate arc, retracting tether, clamp gap and display state',()=>station(({cab,s,ui,draw})=>{
  assert.ok(ui.labels.includes('0.20 m'))
  s.speed=2.5
  draw()
  assert.ok(ui.labels.includes('9.0 km/h'))
  const connected=cab.tether.end.getWorldPosition(new V())
  s.speed=0;s.tethered=false
  draw()
  assert.ok(ui.labels.includes('TETHER'))
  assert.ok(cab.tether.end.getWorldPosition(new V()).y>connected.y+.32)
  s.tethered=true
  for(const f of [0,.25,.5,.75,1]){
    s.gateFraction=f
    if(f<=.25)ui.labels.length=0
    draw({h:2.1})
    assert.ok(ui.labels.includes(f?'GATE':'2.21 m'))
    for(const p of cab.gates){
      near(p.rotation.x,-f*Math.PI/2)
      const b=bounds(p)
      if(!f){near(b.max.y,1.130);near(b.min.z,.035)}
      if(f)assert.ok(b.max.y>1.13)
      if(f===1)assert.ok(b.min.z>.46&&b.max.y<1.60)
    }
  }
  const [left,right]=cab.clamp
  near(bounds(left).min.x,.012,.0002)
  near(bounds(right).max.x,-.012,.0002)
  for(const dx of [-.014,0,.014]){
    s.palletLocked=true;s.load={dx}
    draw()
    near(bounds(left).min.x,.055+dx,.002)
    near(bounds(right).max.x,-.055+dx,.002)
  }
  ui.labels.length=0
  s.powerLoss=true;draw()
  assert.ok(!ui.labels.includes('GATE'))
  s.picker=false;draw()
  assert.equal(cab.root.visible,false)
}))

test('5500 • actual tooth tips fit the runner and the release stretches both springs',()=>station(({cab,s,draw})=>{
  const springs=[]
  cab.root.traverse(n=>{if(n.name==='Tension spring')springs.push(n)})
  assert.equal(springs.length,2)
  const atRest=springs.map(n=>n.scale.y)
  for(const mm of [32,38,51,89,94,110,127]){
    const half=mm/2000
    const dx=mm<=38?.002:mm>110?-.004:-.012
    s.jawLeft=half+dx
    s.jawRight=half-dx
    draw()
    near(bounds(cab.clamp[0]).min.x,half+dx,.00015)
    near(bounds(cab.clamp[1]).max.x,-half+dx,.00015)
    for(const [i,spring] of springs.entries())assert.ok(spring.scale.y>atRest[i])
  }
  const last=springs.map(n=>n.scale.y)
  s.releaseTravel=1
  s.jawLeft=s.jawRight=.070
  draw()
  near(bounds(cab.clamp[0]).min.x,.070,.00015)
  near(bounds(cab.clamp[1]).max.x,-.070,.00015)
  for(const [i,spring] of springs.entries())assert.ok(spring.scale.y>last[i])
  assert.ok(cab.release.rotation.x>0)
}))
