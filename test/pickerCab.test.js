import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Box3, Vector3 as V, Raycaster} from 'three'
import {travelPose} from '../src/cabTurn.js'
import {homeEye} from '../src/cab.js'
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
      gateFraction:0,tethered:true,palletGripped:false}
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

test('5500 • picker moulding retains the 01 lift joint and plungers at each level of detail',()=>station(({cab})=>{
  const dock=dockHandle(new Group()),grip=cab.control
  const lod=g=>g.root.getObjectByName('Travel pin assembly').levels
  assert.equal(grip.levels.length,3)
  for(const [i,level] of grip.levels.entries()){
    near(lod(grip)[i].distance,lod(dock)[i].distance)
    const [mount,lever,,hat]=level
    assert.ok(mount.getObjectByName('Side bearing'))
    assert.ok(lever.getObjectByName('Angled palm grip'))
    assert.equal(hat.children.length,0)
    assert.equal(dock.levels[i][3].children.length,1)
    for(const j of [2,4,5,6]){
      const joint=level[j],original=dock.levels[i][j]
      assert.ok(joint!==original&&joint.name===original.name)
      assert.ok(joint.parent.position.distanceTo(original.parent.position)>.05)
      near(joint.parent.position.distanceTo(grip.levels[0][j].parent.position),0)
      near(joint.parent.quaternion.angleTo(grip.levels[0][j].parent.quaternion),0)
      const a=joint.children[0],b=original.children[0]
      if(j===2){
        assert.equal(a.name,'5500 • recessed thumb lever')
        assert.notEqual(a.geometry,b.geometry)
      }else assert.ok(a.geometry===b.geometry&&a.material===b.material)
    }
  }
}))

test('5500 • side bearing sits in the pocket and both travel stops clear the rear cover',()=>station(({head,cab,s,draw})=>{
  const {mount,travel,lift}=cab.control
  const spindle=travel.getWorldPosition(new V())
  near(spindle.distanceTo(new V(-.337,1.016,.511)),0)
  assert.ok(cab.disc.getWorldPosition(new V()).x>0&&spindle.x<0)
  const bearing=bounds(mount)
  const cowl=head.getObjectByName('Moving platform, cowl and overhead guard')
  const hit=(origin,direction)=>new Raycaster(origin,direction).intersectObject(cowl)[0].point
  // The fixed socket seats in the side wall all around its circumference.
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    const p=hit(new V(-.25,spindle.y+.025*Math.sin(a),spindle.z+.025*Math.cos(a)),new V(-1,0,0))
    assert.ok(bearing.min.x<p.x&&p.x<bearing.max.x)
  }
  const floor=hit(new V(-.224,1.02,.51),new V(0,-1,0)).y
  assert.ok(floor>.94&&floor<.98)
  let wall=Infinity
  for(const x of [-.145,-.180,-.216,-.282])for(const y of [1.011,1.093,1.145]){
    wall=Math.min(wall,hit(new V(x,y,0),new V(0,0,1)).z)
  }
  assert.ok(wall>.564)
  for(const up of [-1,1]){
    let previousZ=Infinity
    for(let i=-10;i<=10;i++){
      const x=i/10
      s.operatorInput={joystick:x,lift:up,extend:x}
      draw()
      const b=bounds(travel)
      assert.ok(b.min.x>spindle.x+.006&&b.max.x<-.12)
      assert.ok(b.min.y>floor+.015&&b.max.y<1.16)
      assert.ok(b.min.z>.425&&b.max.z<wall-.012)
      const roller=lift.getWorldPosition(new V())
      near(roller.x-spindle.x,.171)
      assert.ok(roller.y>spindle.y+.08)
      // W (negative signed travel) moves the roller toward the mast.
      assert.ok(roller.z<previousZ)
      previousZ=roller.z
      near(travel.getWorldPosition(new V()).distanceTo(spindle),0)
      assert.ok(bearing.equals(bounds(mount)))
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

test('5500 • AUTO and MAN rocker stays in view on the travel-control side of the brow',()=>station(({head,cab,s,draw,ui})=>{
  assert.ok(ui.labels.includes('AUTO')&&ui.labels.includes('MAN'))
  const rocker=cab.wireSwitch, pin=rocker.getWorldPosition(new V())
  assert.ok(pin.x<cab.stop.getWorldPosition(new V()).x)
  const eye=travelPose({picker:true}).eye.sub(homeEye()).add(new V(0,1.704,.148))
  for(const mode of ['off','search','acquiring','locked','lost','off']){
    s.guidance={mode}
    draw()
    near(rocker.getWorldPosition(new V()).distanceTo(pin),0)
    for(const end of [-1,1]){
      const pad=rocker.localToWorld(new V(0,end*.009,.0065))
      const hit=new Raycaster(eye,pad.sub(eye).normalize()).intersectObject(head)[0]
      assert.ok(rocker.getObjectById(hit.object.id))
    }
  }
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
    s.palletGripped=true;s.load={dx}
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

test('5500 • welded jaws follow both runner edges and retract inside open-sided guides',()=>station(({head,cab,s,draw})=>{
  const [left,right]=cab.clamp
  const ray=(x,z)=>new Raycaster(new V(x,.05,z),new V(0,-1,0)).intersectObject(head)[0]
  for(const sign of [-1,1]){
    // The pads sit below the level of the covers, with no exposed pivot.
    near(ray(sign*.05,-.13).point.y,-.009)
    for(const z of [-.035,-.08,-.139,-.175])near(ray(sign*.12,z).point.y,0)
  }
  // There is a short rounded heel, a much longer toothed lead-in
  // and clear space between the upper and lower skins at the rear.
  near(ray(.018,-.095).point.y,-.009)
  assert.equal(ray(.018,-.135),undefined)
  assert.equal(ray(.045,-.060),undefined)
  near(ray(.045,-.14).point.y,-.009)
  const coils=cab.grippers.map(hand=>hand.pivot.parent.getObjectByName('Jaw return spring'))
  const initial=coils[0].scale.z
  // The runner forces the jaws apart before the pallet is fully seated.
  for(const mm of [32,38,51,89,94,110,127]){
    const half=mm/2000
    const dx=mm<=38?.002:mm>110?-.004:-.012
    s.jawLeft=half+dx
    s.jawRight=half-dx
    draw()
    near(bounds(left).min.x,half+dx,.00015)
    near(bounds(right).max.x,-half+dx,.00015)
    for(const pad of [left,right]){
      const b=bounds(pad)
      // A long asymmetric leaf, rotating around a stationary outer stud.
      const pin=pad.getWorldPosition(new V())
      near(Math.abs(pin.x),.152)
      near(pin.z,-.160)
      assert.ok(b.max.z-b.min.z>.110 && b.max.x-b.min.x>.10)
      assert.ok(b.min.z>-.19 && b.max.z<0)
      assert.ok(b.min.y>-.032 && b.max.y<-.006)
    }
  }
  s.releaseTravel=1
  s.jawLeft=s.jawRight=.070
  draw()
  assert.ok(coils.every(s=>s.scale.z>1.3*initial))
  near(bounds(left).min.x,.070,.00015)
  near(bounds(right).max.x,-.070,.00015)
  for(const sign of [-1,1]){
    assert.equal(ray(sign*.069,-.077),undefined)
    near(ray(sign*.0725,-.077).point.y,0)
  }
  near(cab.release.rotation.x,0)
  s.releaseTravel=0
  s.jawLeft=s.jawRight=.012
  draw()
  near(bounds(left).min.x,.012,.00015)
  near(bounds(right).max.x,-.012,.00015)
  near(coils[0].scale.z,initial)
  assert.ok(cab.release.rotation.x<0)
}))

test('5500 • the right-foot release folds down and returns independently of the presence pedal',()=>station(({head,cab,s,draw})=>{
  const pedal=cab.release, hinge=pedal.getWorldPosition(new V())
  const presence=cab.pedal.getWorldPosition(new V())
  assert.ok(hinge.x<-.09 && hinge.x<presence.x && hinge.z>presence.z)
  // The pivot is recessed between the two cheeks of the kick plate.
  const wall=x=>new Raycaster(new V(x,.182,.30),new V(0,0,1)).intersectObject(head)[0].point.z
  assert.ok(wall(-.15)>hinge.z)
  assert.ok(wall(-.03)<hinge.z && wall(-.185)<hinge.z)
  const spring=head.getObjectByName('Clamp pedal return spring')
  let length=0
  const up=bounds(pedal).max.y
  assert.ok(up>.155 && up<.17)
  let y=Infinity
  for(const travel of [0,.25,.5,.75,1]){
    s.releaseTravel=travel
    draw()
    const b=bounds(pedal)
    // Only the underside tabs and spring enter the well below mat level.
    assert.ok(b.min.y>.104 && b.max.y<y)
    const coil=bounds(spring)
    assert.ok(coil.min.y>.104 && coil.max.y<.134)
    near(spring.localToWorld(new V(0,.060,0)).distanceTo(new V(-.048,.126,.497)),0)
    y=b.max.y
    assert.ok(spring.scale.y>length)
    length=spring.scale.y
    assert.ok(b.min.z>.45 && b.min.z<.47)
    near(pedal.getWorldPosition(new V()).distanceTo(hinge),0)
    near(cab.pedal.getWorldPosition(new V()).distanceTo(presence),0)
    // The flat anti-slip strip remains in view throughout the stroke.
    const eye=new V(.11,.36,.21)
    const aim=pedal.localToWorld(new V(0,.0037,.058))
    const hit=new Raycaster(eye,aim.clone().sub(eye).normalize()).intersectObject(head)[0]
    near(hit.point.distanceTo(aim),0)
  }
  assert.ok(y<.145)
  s.releaseTravel=0
  draw()
  near(bounds(pedal).max.y,up)
  assert.ok(spring.scale.y<length)
}))

test('5500 • Fine preserves the reversed palm axis and halves both strokes through release',()=>station(({cab,s,draw})=>{
  for(const x of [-1,-.4,0,.4,1]) for(const fine of [false,true,false]) {
    for (const joystick of [x,null]) {
      s.handle=x
      s.operatorInput=Object.freeze({fine,joystick,lift:-x,extend:x})
      draw()
      for(const [,travel,lift,,out,back] of cab.control.levels){
        near(travel.rotation.x,(fine?10:20)*DEG*x)
        near(lift.rotation.z,(fine?12.5:25)*DEG*x)
        near(out.position.y,-.0026*Math.max(0,x))
        near(back.position.y,-.0026*Math.max(0,-x))
      }
    }
  }
}))
