// Product inspection uses the live model, solver and controls. Attachments,
// freight and the warehouse are only hidden while drawing the isolated view.
import * as T from 'three'
import { texture, V } from './art.js'
import { homeEye, placeInCab } from './cab.js'
import { blockZ } from './palletDims.js'
import { beaconPowered } from './pickerBeacon.js'
import { strobeZ } from './pickerChassis.js'
import { mastExtension } from './mast.js'
import { face, forkRot, onDockMast } from './inertia.js'
import { bays } from './batteryBay.js'
import { ramLength } from './dockTilt.js'

// Cab-attached targets use the fork datum. Other targets use the axle.
function bayView(model) {
  const b=bays[model]
  return [[-b.face*.001,(b.sill+b.roof)*.0005,b.z*.001],model==='5500'?-1.40:1.40,.115,1.54,37]
}
const pickerViews=[
  ['Truck', [0,1.831,-1.16],2.325,.222,7.6,36],
  ['Drive',[0,.117,0],.58,-.62,1.27,37],
  ['Bogie',[-.66,.09,-1.435],-1.95,.18,.99,34],
  ['Mast',[0,1.942,-.83],.715,.082,7.36,36],
  ['Platform',[0,1.01,.32],2.39,.16,3.99,38],
  ['Clamp',[0,-.01,-.133],2.99,1.08,.61,41],
  ['Handle',[-.225,1.075,.493],2.53,.344,.425,43],
  ['Steering',[.224,1.077,.478],-2.873,.475,.465,46],
  ['Console',[0,1.08,.51],Math.PI,.277,.858,57],
  ['Display',[0,1.335,.555],Math.PI,.433,.369,32],
  ['Battery',...bayView('5500')],
  ['Beacon',[0,1.229,strobeZ/1000],.53,.44,.56,34],
  ['Pedal',[-.106,.144,.501],2.50,.546,.422,40]
]
const presets = [
  // look-at point (truck metres), yaw, elevation, distance, vertical field
  [[0,.113,-.081], .40,-.885,1.69,34],
  [[-.588,.079,-1.321],-1.963,.218,1.37,31],
  [[.34,1.326,.031],-1.098,.505,.584,33],
  [[0,.71,-.103],-.988,.215,3.23,36],
  [[0,1.52,-.937],-.951,.188,6.82,36],
  [[0,1.21,-.136],.012,1.025,.982,59],
  [[-.015,.390,.095],.037,.90,.636,49],
  [[-.215,2.08,-.526],.17,-.16,.456,28]
]
const dockPresets=[
  [[0,1.045,-1.115],2.158,.237,5.03,37],
  [[0,.168,-.085],1.836,-.372,1.17,34],
  [[0,.313,-1.278],-.859,.218,2.57,36],
  [[0,1.06,-1.46],-.551,.085,4.92,34],
  [[-.09,.451,-1.260],-1.245,.228,1.80,35],
  [[0,.475,.075],-2.68,.168,2.32,36],
  [[.002,1.170,-.404],-.154,.654,.621,36],
  [[0,.82,-.297],.522,.398,3.42,36],
  [[-.028,1.005,-.259],.170,.813,1.160,53],
  [[-.223,1.792,-.562],.664,.024,.456,28]
]
// Looking down between the two hand controls from the actual Cab
// camera. Keep the eye point independent of the HUD and viewport width.
function atControls(dock){
  const target=dock?new V(-.083,1.086,-.230):new V(-.011,1.219,-.129)
  const d=placeInCab(homeEye(),{cfg:{truck:dock?'4250':'7500'}}).sub(target)
  return [target.toArray(),Math.atan2(d.x,d.z),Math.atan2(d.y,Math.hypot(d.x,d.z)),d.length(),dock?60:83]
}
// Front-on so the specification rows stay square. The eye is inside the
// central aisle and clears the upholstered bolsters on both sides.
const dataPlate=[[0,.516,-.138],0,0,.357,42]
// Sight the identical pair of red switches from the finger side. The
// mounting cheek and bolster come away only while inspecting the grip.
const fingerViews=[
  [[.342,1.312,.036],-2.435,-.321,.495,32],
  [[.01961,1.191,-.3589],-2.435+.515,-.321,.495,32]
]
const pickerFingers=[[-.224,1.063,.492],.42,-.27,.41,36]
const isHandle=(dock,id)=>id===(dock?6:2)
const isConsole=(dock,id)=>id===(dock?8:5)
const batteryView=10
function detailPreset(dock,id,solo){
  if(id===batteryView)return bayView(dock?'4250':'7500')
  if(solo && isHandle(dock,id))return fingerViews[dock?1:0]
  if(solo && isConsole(dock,id))return atControls(dock)
  if(solo && !dock && id===6)return dataPlate
  return (dock?dockPresets:presets)[id]
}
const cabLabels={
  5:['Console','Steering disc, dash and right-hand control'],
  6:['Footwell','Floor mat and deadman pedal · Space'],
  7:['Display','Left instrument display · tap the fork preview or press K']
}
const labels=[
  ['Truck','Orbit the Dockstocker with the warehouse hidden'],
  ['Steering','Twin rear steering tyres and chain · A / D'],
  ['Drives','Independent drive units and front brakes · W / S'],
  ['Mast','Triplex mast, lift chains and hydraulic cylinders · ↑ / ↓'],
  ['Tilt','Cylinder and trunnion · Z / X'],
  ['Carriage','Lift yoke and sideshift · ← / →'],
  ['Joystick','Operate the control handle with the driving keys'],
  ['Body','Battery, panels, step and cowl'],
  ['Console','Operator station, steering crank, instrument cluster and pedal'],
  ['Display','Left instrument display · tap the fork preview or press K']
]
const button=id=>document.getElementById(id)
export function setDetail(v,id,enabled=true) {
  if (!enabled) id=-1
  if(v.inspectPicker)v.soloPart=false
  if (v.detail!==id) v.soloPart=v.inspectDock && [1,2,3,4].includes(id)
  const solo=button('soloPart'), dock=v.inspectDock
  const panels=button('removePanels')
  if(id<0)v.panelsOff=false
  const updatePanels=()=>{
    panels.hidden=!dock || ![0,2,4,7].includes(id) || (id>0 && v.soloPart)
    panels.setAttribute('aria-pressed',String(!!v.panelsOff))
    panels.title=v.panelsOff?'Refit the body panels':'Show equipment behind the panels'
  }
  panels.onclick=()=>{v.panelsOff=!v.panelsOff;updatePanels();v.dirty=true}
  updatePanels()
  const service=dock && id===7, operator=!v.inspectPicker && isConsole(dock,id)
  const battery=id===batteryView
  const clamp=v.inspectPicker && id===5
  const grip=v.inspectPicker ? id===6 : isHandle(dock,id)
  const plate=!v.inspectPicker && !dock && id===6
  solo.hidden = battery ? false : v.inspectPicker ? !grip && !clamp : id<0 || (dock ? id===0 || id>8 : id>2 && !operator && !plate)
  solo.textContent=clamp?'Under covers':operator?'Operator view':service?'Internals':plate?'Data plate':'Isolate'
  document.body.classList.toggle('dockInspection',!!dock && id>=0)
  button('detailMeasure').hidden=v.inspectPicker?id<0:!dock || id<1 || id>5
  document.body.classList.toggle('pickerInspection',!!v.inspectPicker && id>=0)
  const refreshSolo=()=>{
    solo.setAttribute('aria-pressed',String(!!v.soloPart))
    if(battery){
      solo.textContent=v.soloPart?'Show pack':'Hide pack'
      solo.title=v.soloPart?'Show the battery and cables':'Inspect the rollers and retention gates · visual only'
      return
    }
    solo.title=clamp?(v.soloPart?'Refit the steel guides':'Watch the jaw pivots, return springs and pull bars · hold L'):
      v.soloPart?(operator?'Return to the console':plate?'Return to the footwell':'Show the rest of the truck'):
      operator?'Look down from the normal cab eye position':plate?'Read the simulator data plate':
      grip?'See the red finger switches · Q / E':service?'Inspect the traction battery, controllers, pump and valve bank':'Hide the rest of the truck'
  }
  refreshSolo()
  solo.onclick=()=>{
    v.soloPart=!v.soloPart
    if(battery){
      if(v.soloPart){
        v.fittedView={az:v.az,elv:v.elv,zoom:v.zoom,detailPan:v.detailPan}
        v.az=v.inspectPicker?-1.64:1.64;v.elv=.405;v.zoom=.955;v.detailPan=new V(0,-.054,0)
      }else if(v.fittedView)Object.assign(v,v.fittedView)
    }else if(operator || grip || plate){
      if(v.soloPart){
        v.savedConsole={az:v.az,elv:v.elv,zoom:v.zoom,detailPan:v.detailPan}
        const [,az,elv]=v.inspectPicker ? pickerFingers : detailPreset(dock,id,true)
        Object.assign(v,{az,elv,zoom:1,detailPan:new V()})
      }else if(v.savedConsole)Object.assign(v,v.savedConsole)
    }else if(service){
      if(v.soloPart) {
        v.savedBodyView={az:v.az,elv:v.elv,zoom:v.zoom,detailPan:v.detailPan}
        v.az=-2.39; v.elv=.558; v.zoom=.78; v.detailPan=new V()
      }else if(v.savedBodyView)Object.assign(v,v.savedBodyView)
    }
    updatePanels()
    refreshSolo()
    v.dirty=true
  }
  if (id>=0) {
    if(v.detail<0) v.lastOrbit={az:v.az,elv:v.elv,zoom:v.zoom}
    const [,a,e] = v.inspectPicker?pickerViews[id].slice(1):detailPreset(dock,id,v.soloPart)
    v.az=a; v.elv=e; v.zoom=1
    if(service && v.soloPart) {v.az=-2.39; v.elv=.558; v.zoom=.78}
    v.detailPan=new V()
  } else if(v.detail>=0 && v.lastOrbit) Object.assign(v,v.lastOrbit)
  v.detail=id
  v.dirty=true
  if(v.over && v.mode==='Orbit')v.over.hidden=id>=0
  button('inspectModel').hidden=!enabled && !dock
  button('inspectModel').setAttribute('aria-pressed',String(id>=0))
  button('modelDetail').hidden=id<0
  document.body.classList.toggle('modelInspect',id>=0)
  for (const b of document.querySelectorAll('[data-detail]')) {
    const k=+b.dataset.detail
    if(k<0)continue
    if(!b.dataset.original) {
      b.dataset.original=b.textContent
      b.dataset.tip=b.title
    }
    b.hidden=!v.inspectPicker && (k>batteryView || (!dock && k>=presets.length && k!==batteryView))
    const caption=v.inspectPicker?[pickerViews[k][0],'5500 · '+pickerViews[k][0]+' · drag to orbit, right-drag to pan']:dock?labels[k]:cabLabels[k]
    b.textContent=caption?.[0]??b.dataset.original
    b.title=caption?.[1]??b.dataset.tip
    b.setAttribute('aria-pressed',String(k===id))
  }
}
export function panDetail(v,dx,dy) {
  if(!v.detailTarget)return
  const units=2*v.cam.position.distanceTo(v.detailTarget)*Math.tan(v.cam.fov*Math.PI/360)/v.h
  const offset=new V(-dx*units,dy*units,0).applyQuaternion(v.cam.quaternion)
  v.detailPan.add(offset.applyQuaternion(v.truck.g.quaternion.clone().invert()))
  v.dirty=true
}
export function aimDetail(v,s,bias,left,right){
  const operator=s.dock && v.detail===8 && v.soloPart
  const [point,,,d,fov]=s.picker?(v.soloPart && v.detail===6 ? pickerFingers : pickerViews[v.detail].slice(1)):detailPreset(s.dock,v.detail,v.soloPart)
  const local=new V(...point)
  // Orbit between the visible ends. A fixed pivot on the wired end
  // puts the opposite screw almost a metre too close on a half turn.
  if(v.detail===batteryView)local.x=-local.x*Math.sin(v.az)
  let distance=d
  if(s.picker){
    const gauge=button('detailMeasure'), mm=h=>Math.round(h*1000)+' mm'
    const steer=(s.steer*180/Math.PI).toFixed(1)+'°'
    const msg=[
      '5500 OPC30TT   ·   24 V   ·   Forks '+mm(s.h),
      'Drive   '+Math.round(s.wheels[3].rpm)+' rpm   ·   Steer '+steer+'   ·   A / D',
      'Tandem rollers   ·   178 mm spacing   ·   '+Math.round(s.wheels[0].rpm)+' rpm',
      'Rails   '+mm(mastExtension(s)*.5)+' / '+mm(mastExtension(s))+'   ·   Forks '+mm(s.h),
      'Deck   '+mm(s.h+.114)+'   ·   Gates '+Math.round(90*s.gateFraction)+'°   ·   Q',
      (s.clampWidth?mm(s.clampWidth)+' runner':'No runner')+'   ·   '+mm(s.jawLeft+s.jawRight)+' gap   ·   '+
        (s.palletGripped?'Gripping':s.releaseActive?'Released':s.entryN?'Pushing':s.clampWidth?'Entering':'Ready')+
        (Math.abs(s.dragN)>35?'   ·   '+(Math.abs(s.dragN)/1000).toFixed(2)+' kN':''),
      v.soloPart?'Pick   E    ·    Gates   Q    ·    Horn   B':'W   Truck    ·    S   Forks    ·    Lift   ↑ / ↓    ·    Horn   B',
      'Steer   '+steer+'   ·   A / D    ·    F to centre',
      'Platform   '+mm(s.h+.114)+'   ·   '+(s.tethered?'Tether connected':'Tether off'),
      'Deck   '+mm(s.h+.114)+'   ·   Charge '+s.pack.charge.toFixed(1)+'%',
      '12 cells   ·   '+s.pack.volts.toFixed(1)+' V   ·   '+Math.round(s.pack.amps)+' A',
      'Amber strobe   ·   '+(beaconPowered(s)?'Powered':'Off'),
      'Hold L   ·   Pedal '+Math.round(s.releaseTravel*100)+'%   ·   '+mm(s.jawLeft+s.jawRight)+' gap'
    ][v.detail]
    if(gauge.textContent!==msg)gauge.textContent=msg
    if(v.detail===0 || v.detail===3){
      const growth=v.detail===0?Math.max(0,s.h-1.727):mastExtension(s)
      local.y+=growth*.5
      distance+=growth*1.8
      if(!document.body.classList.contains('clean'))distance*=1.15
    }else if((v.detail>=4&&v.detail<=9)||v.detail===12)local.applyQuaternion(forkRot(s)).add(face(s))
  }else if(s.dock) {
    const ext=mastExtension(s), q=forkRot(s)
    const growth=Math.max(0,s.h+s.spec.extended-s.spec.lift-2.235)
    if(v.detail===0) {
      local.y+=growth*.5
      distance+=growth*1.68
    }else if(v.detail===3){
      local.y+=growth*.5
      onDockMast(s,local,q)
      distance+=growth*1.85
    }else if(v.detail===7 && v.soloPart) {
      local.set(0,.598,-.797)
    }else if(v.detail===5) {
      local.applyQuaternion(q).add(face(s,q))
    }
    const gauge=button('detailMeasure')
    if(!gauge.hidden) {
      const mm=m=>(m*1000).toFixed(0)+' mm'
      const rpm=w=>Math.round(w.rpm)
      const msg=[
        '', 'Steer '+(s.steer*180/Math.PI).toFixed(1)+'°   ·   A / D',
        'Front drives   L '+rpm(s.wheels[0])+'   R '+rpm(s.wheels[1])+' rpm',
        'Rail travel   '+mm(ext*.5)+'  /  '+mm(ext)+'   ·   ↑ / ↓',
        'Tilt '+s.tilt.toFixed(1)+'°   ·   Pin spacing '+(ramLength(-1,q)*1e3).toFixed(1)+' mm   ·   Z / X',
        'Lift '+mm(s.h)+'   ·   Shift '+mm(s.shift)+'   ·   ← / →'
      ][v.detail]
      if(gauge.textContent!==msg)gauge.textContent=msg
    }
  }else if(v.detail===4) {
    const ext=mastExtension(s)
    local.y+=ext*.48
    distance+=ext*1.93
  }
  const target=v.detailTarget=s.world(local.add(v.detailPan))
  const cam=v.cam, a=v.az,e=v.elv
  const delta=new V(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e))
  const clean=document.body.classList.contains('clean')
  const finger=v.soloPart && (s.picker ? v.detail===6 : isHandle(s.dock,v.detail))
  const display = v.detail === (s.dock ? 9 : 7)
  if(s.dock && !clean && v.detail!==8 && !finger && !display) distance*=1.055
  const consoleView=!s.dock && v.detail===5
  const plate=!s.picker && !s.dock && v.detail===6 && v.soloPart
  const room=consoleView ? 1.40 : plate ? .70 : 1.26
  const scale=operator?1:Math.max(1,v.h*room/Math.max(v.w-left-right,300))*(clean?1:1.078)
  // Widen the lens for tight views instead of backing through the guard
  // or switching to a distant mesh. Clear the two bars on short screens.
  const close=s.picker?[1,2,5,6,7,8,9,10,11,12].includes(v.detail):v.detail===batteryView || display || finger || (!s.dock && v.detail>=5)
  const inset=close && !clean ? v.h/Math.max(336,v.h-315) : 1
  const lens=Math.max(scale,inset*(finger || plate ? .90 : display ? .64 : .548))
  cam.position.copy(target).addScaledVector(delta.applyQuaternion(s.q),distance*v.zoom*(close?1:scale))
  cam.up.set(0,1,0).applyQuaternion(s.q)
  cam.fov=close?Math.atan(Math.tan(fov*Math.PI/360)*lens)*360/Math.PI:fov
  cam.lookAt(target)
  cam.setViewOffset(v.w,v.h,bias*.5,clean?0:close?-5:-v.h*.041,v.w,v.h)
  cam.updateMatrixWorld()
}
let sweep
function backdrop(){
  if (!sweep) {
    sweep=texture(768,768,(p,w,h)=>{
      const fade=p.createRadialGradient(.49*w,.43*h,.03*h,.49*w,.43*h,.7*h)
      fade.addColorStop(0,'#e6eaec');fade.addColorStop(.52,'#cdd4da');fade.addColorStop(1,'#96a2ae')
      p.fillStyle=fade;p.fillRect(0,0,w,h)
    })
  }
  return sweep
}
// The rest of the load is hidden in inspection mode. Show just the first
// section of timber at its actual width and fork-relative position.
function showStringer(truck,s){
  if(!s.clampWidth)return null
  const wood=truck.runnerCutaway??=(()=>{
    const grain=texture(128,512,(c,w,h)=>{
      c.fillStyle='#cf9e62'
      c.fillRect(0,0,w,h)
      for(let i=0;i<100;i++){
        c.strokeStyle=i%3?'#79492142':'#ffdb914f'
        c.lineWidth=.4+i%3*.3
        const x=i*53%w
        c.beginPath()
        c.moveTo(x,0)
        c.bezierCurveTo(x+6,163,x-9,336,x+4,h)
        c.stroke()
      }
    })
    const board=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:grain,roughness:.81}))
    board.name='Centre runner section'
    board.castShadow=board.receiveShadow=true
    truck.head.add(board)
    return board
  })()
  const depth=s.clampBlock ? blockZ : .46
  const offset=(s.clampBlock?.6096:.6)-depth/2
  const yaw=Math.atan(Math.tan(s.clampYaw))
  wood.scale.set(s.clampWidth,s.clampBlock?.09:.109,depth)
  wood.position.set(s.clampX+Math.sin(yaw)*offset,
    s.clampFloor+(s.clampBlock?.066:.0725),
    -s.clampZ-depth/2+offset*(Math.cos(yaw)-1))
  wood.rotation.y=yaw
  wood.material.color.setHex(s.clampBlock?0x3e82cb:0xffffff)
  wood.visible=true
  return wood
}
export function drawDetail(v,s) {
  const {scene,sun,truck,ren,cam}=v
  const hidden=[]
  function mask(node){
    if (node.visible) { hidden.push(node);node.visible=false }
  }
  function isolateGrip(root){
    for(const child of root.children)if(!child.isLOD)mask(child)
  }
  for(const node of scene.children){
    if(node!==truck.g&&!node.isLight&&node!==sun.target) mask(node)
  }
  mask(truck.load)
  const runner=s.picker && v.detail===5 && showStringer(truck,s)
  if(v.soloPart && v.detail===batteryView){
    const tray=s.picker ? truck.pickerBody.batteryPack :
      s.dock ? truck.dock.shell.children.find(p=>p.userData.batteryPack) : truck.batteryPack
    mask(tray)
    mask(truck.leads.removable)
  }else if(s.picker && v.soloPart && v.detail===5){
    for(const hand of truck.pickerCab.grippers)mask(hand.cover)
  }else if(s.picker && v.soloPart && v.detail===6){
    const handle=truck.pickerCab.control.root
    for(let node=handle; node && node!==truck.g; node=node.parent)
      for(const sibling of node.parent.children) if(sibling!==node)mask(sibling)
    isolateGrip(handle)
  }else if(s.dock) {
    const d=truck.dock, k=v.detail
    if(v.panelsOff && !button('removePanels').hidden) d.panels.forEach(mask)
    if(v.soloPart && k>0 && k<8) {
      // Retain nested parents so every isolated part stays in the same
      // live pose as the complete vehicle. No reparenting or frozen clone.
      const chosen=[null,[d.gear.rear],[d.gear.front],
        [d.pivot,truck.head,d.tilt.fixed],[d.tilt.fixed,d.tilt.moving],
        [d.carrier.slide,truck.head],[truck.deck.dockControls.handle],
        [...d.shell.children.filter(part=>part.userData.serviceUnit),truck.leads.root]][k]
      const route=new Set()
      for(const leaf of chosen) for(let o=leaf;o;o=o.parent)route.add(o)
      function hideOther(root){
        for(const part of root.children){
          if(!route.has(part))mask(part)
          else if(!chosen.includes(part))hideOther(part)
        }
      }
      hideOther(truck.g)
      if(k===6)isolateGrip(truck.deck.dockControls.handle)
    }
  }else if(v.soloPart && v.detail<3){
    const container=v.detail===2 ? truck.deck.root : truck.reachTruck
    for(const p of truck.g.children)if(p!==container)mask(p)
    for(const child of container.children) {
      const keep=v.detail===0 ? child.name==='Linked steering'
         : v.detail===1 ? /tandem bogie|Cast baselegs/.test(child.name)
         : child.name.includes('single-axis control')
      if(!keep)mask(child)
      else if(v.detail===2)isolateGrip(child)
    }
  }
  const original=scene.background, mist=scene.fog
  scene.background=backdrop();scene.fog=null
  const shadow=sun.shadow, sc=shadow.camera, oldBias=shadow.normalBias
  const tall=Math.max(2.5,s.h+1.219)
  const pickerHeight=s.picker?Math.max(3,s.spec.collapsed+mastExtension(s)):0
  const size=s.picker?[pickerHeight,.95,.7,pickerHeight,2.35,.65,.48,.48,.99,.39,1.08,.65,.59][v.detail]:
    v.detail===batteryView ? 1.08 : (s.dock?[tall,.74,1.36,tall,.95,1.46,.68,2.2,.86,.42]:
    [1.19,1.47,.7,2.33,Math.max(3,s.spec.collapsed+mastExtension(s)),1.25,.68,.42])[v.detail]
  sc.left=sc.bottom=-size;sc.top=sc.right=size;sc.updateProjectionMatrix()
  shadow.normalBias=.0011*size
  sun.target.position.copy(v.detailTarget)
  const light=v.cam.position.clone().sub(v.detailTarget).normalize()
  const soft= new V(-.47,.74,.56).applyQuaternion(s.q)
  if (v.elv<-.12) soft.y=-.58
  sun.position.copy(v.detailTarget).addScaledVector(light,10).addScaledVector(soft,11)
  try {
    ren.render(scene,cam)
  } finally {
    if(runner)runner.visible=false
    for (const node of hidden) node.visible=true
    scene.background=original;scene.fog=mist
    sc.left=sc.bottom=-10;sc.top=sc.right=10;sc.updateProjectionMatrix()
    shadow.normalBias=oldBias
  }
  v.g.clearRect(0,0,v.w,v.h)
}
// Broad reflected skylights give the red pressings, tyres and steel distinct
// responses as the viewer moves. No downloads or reflection render loop.
let probe
function warehouseProbe(){
 if (probe) return probe
 const w=256,h=128,data=new Uint16Array(w*h*4)
 for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
   const t=(j+.5)/h,u=(i+.5)/w
   const stripe=(c,width)=>Math.exp(-Math.pow((u-c)/width,4))
   const band=(c,width)=>Math.exp(-Math.pow((t-c)/width,4))
   const high=(stripe(.088,.019)+stripe(.362,.044)+stripe(.689,.024)+stripe(.874,.031))*band(.65,.13)
   const lamp=band(.81,.034)*(.19+Math.pow(Math.cos(u*Math.PI*10),12))
   const value=.064+.112*band(.15,.24)+5.5*high+8*lamp+.665*band(.47,.021)
   const offset=(j*w+i)*4
   for(let k=0;k<3;k++)data[offset+k]=T.DataUtils.toHalfFloat(value*(.952+.049*k))
   data[offset+3]=T.DataUtils.toHalfFloat(1)
 }
 probe=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
 probe.mapping=T.EquirectangularReflectionMapping
 probe.minFilter=probe.magFilter=T.LinearFilter
 probe.needsUpdate=true
 return probe
}
export function surfaceFinish(v){
 const mList=new Set()
 for (const root of [v.truck.reachTruck,v.truck.pickerBody?.root,v.truck.pickerCab?.root,v.truck.dock?.body,v.truck.dock?.rest,v.truck.deck.dockControls?.root]) root?.traverse(part=>{
   const m=part.material
   if(m?.isMeshStandardMaterial&&(m.userData.bayPaint || (!m.map&&m.vertexColors&&m.roughness<.7))) mList.add(m)
 })
 v.finishMats=mList
}
export function updateFinish(v){
 const env=v.low?null:warehouseProbe()
 for(const m of v.finishMats){
   m.envMap=env
   m.envMapIntensity=m.userData.bayPaint?.22:m.metalness>.4?.58:.36
   m.needsUpdate=true
 }
}
