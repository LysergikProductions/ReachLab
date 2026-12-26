import * as T from 'three'
import {beaconOutput} from './pickerBeacon.js'
import {warehouseField,applyShading} from './hdShading.js'
import {workKit,dockKit} from './hdFixtures.js'
import {vans,van} from './shipment.js'
import {clamp} from './spec.js'

const $=id=>document.getElementById(id)
const rad=Math.PI/180
const direction=new T.Vector3(),origin=new T.Vector3()
function projectedBeam(scene,name,tint,deg,soft,range,size){
  const light=new T.SpotLight(tint,0,range,deg*rad,soft,2)
  light.name=name
  light.castShadow=true
  const s=light.shadow
  s.mapSize.set(size,size)
  s.camera.near=.085
  s.normalBias=.003
  s.bias=-.000021
  s.autoUpdate=false
  scene.add(light,light.target)
  return light
}
function place(light,node,cd){
  light.intensity=cd
  if(!node || !cd)return
  node.getWorldPosition(light.position)
  node.getWorldDirection(direction)
  light.target.position.copy(light.position).add(direction)
  light.shadow.needsUpdate=true
}

// The amber tube is 51 mm above the guarded strobe's mounting plane.
// The mesh is in mm. Strip its scale for the world-to-tractor basis so
// the baffles and falloff stay in metres on ramps and during a tip.
const beaconAxes=new T.Matrix4()
export function placeBeacon(u,strobe,power){
  const source=u.rlBeacon.value
  source.w=power
  if(!power)return
  strobe.localToWorld(origin.set(0,51,0))
  source.set(origin.x,origin.y,origin.z,power)
  u.rlBeaconLocal.value.setFromMatrix4(beaconAxes.extractRotation(strobe.matrixWorld)).transpose()
}

// Closed, depth-only silhouettes stay in the shadow pass when cutaway
// cameras hide the visible wall. No separate physics or camera geometry.
function blockers(v){
  const m=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide})
  const g=new T.BoxGeometry()
  const out=[]
  function add(parent,boxes) {
    const o=new T.InstancedMesh(g,m,boxes.length)
    o.name='HD • light baffles'
    o.castShadow=true
    for(const [i,[x,y,z,w,h,d]] of boxes.entries())
      o.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
    parent.add(o)
    out.push(o)
  }
  const z=van.centre
  for(const trailer of v.depot.trailers) {
    add(trailer.body,[
      [-26,1.4,z-1.387,16.05,2.91,.075],[-26,1.4,z+1.387,16.05,2.91,.075],
      [-34.097,1.4,z,.061,2.94,2.78],[-26,2.88,z,16.1,.065,2.78],
      [-26,-.066,z,16.06,.083,2.78],
    ])
  }
  let begin=-18
  const walls=[[-18.03,7.59,32.5,.12,9.4,101]]
  for(const {centre} of vans){
    const end=centre-1.255
    walls.push([-18.03,1.42,(begin+end)*.5,.12,3.01,end-begin])
    begin=centre+1.255
  }
  walls.push([-18.03,1.42,(begin+83)*.5,.12,3.01,83-begin])
  add(v.scene,walls)
  return out
}

export function adaptation(position,insideCab) {
  if(!insideCab||position.x>-17.45||position.y>2.99)return 1
  if(!vans.some(v=>Math.abs(v.centre-position.z)<1.32))return 1
  return 1+.21*T.MathUtils.smoothstep(-position.x,17.45,23.6)
}
// The truck moves about half a shadow texel in a 240 Hz step at walking
// speed. Rounding the target to 5 cm re-rasterizes a stationary guard in
// a different part of a texel on every step. Translate both ends together
// and keep the light direction fixed in the building, even during a turn.
export function placeOverhead(sun,truckOrigin){
  const target=sun.target.position
  if(truckOrigin)target.set(truckOrigin.x,truckOrigin.y+1.8,truckOrigin.z-1)
  sun.position.copy(target).add(direction.set(2.5,17,-1.75))
}
export class HDLighting {
  constructor(v){
    this.v=v
    const {scene,ren,depot}=v
    this.base={floor:depot.floor.material.roughness,fog:scene.fog.density,ambient:v.hemi.intensity,fill:v.fill.intensity,
      power:v.sun.intensity,color:v.sun.color.clone(),auto:ren.shadowMap.autoUpdate}
    this.field=warehouseField()
    this.kit=dockKit(scene)
    this.states=this.kit.lamps.map(l=>({...l,on:true,angle:0}))
    this.baffles=blockers(v)
    this.beams=[
      projectedBeam(scene,'4250 blue safety lamp',0x0c42ff,3.5,.52,11,384),
      projectedBeam(scene,'4250 left work lamp',0xeaf4ff,25,.64,24,768),
      projectedBeam(scene,'4250 right work lamp',0xeaf4ff,25,.64,24,768),
      projectedBeam(scene,'Articulated dock lamp',0xffe7c5,22,.60,24,768),
    ]
    this.uniforms={
      rlField:{value:this.field},rlExposure:{value:1},rlInspect:{value:0},
      rlBed:{value:vans.map(()=>new T.Vector2())},
      rlDockDir:{value:vans.map(()=>new T.Vector3())},
      rlDockSrc:{value:vans.map(()=>new T.Vector4())},
      rlBeacon:{value:new T.Vector4()},rlBeaconLocal:{value:new T.Matrix3()},
      rlPanel:{value:new T.Vector3()},
      rlCharger:{value:vans.map(()=>new T.Color())}
    }
    this.nearest=0
    this.ray=new T.Raycaster()
    this.pointer=new T.Vector2()
  }
  enable(on){
    const v=this.v,{scene,ren,depot}=v,b=this.base
    v.adapting=v.keepLightMaps=false
    this.kit.root.visible=on
    if(this.work)this.work.root.visible=on
    for(const o of [...this.baffles,...this.beams])o.visible=on
    for(const t of depot.trailers)t.setHD(on)
    if(on){
      depot.freezeStatic()
      this.undo=applyShading(v,this.uniforms)
      this.uniforms.rlExposure.value=1
      this.last=null
    } else {
      this.undo?.()
      this.undo=null
      for(const light of this.beams){
        light.shadow.map?.dispose()
        light.shadow.map=null
      }
      v.dockSpot?.off()
    }
    // The directional component is a shared, near-vertical occlusion
    // approximation for the ceiling bank. Intensity is weighted per fragment.
    v.hemi.intensity=on?1.27:b.ambient
    v.fill.intensity=on?.52:b.fill
    v.sun.intensity=on?2.15:b.power
    if(on)v.sun.color.setHex(0xfff9ee)
    else v.sun.color.copy(b.color)
    scene.fog.density=on?.005:b.fog
    ren.shadowMap.autoUpdate=on?false:b.auto
    ren.shadowMap.needsUpdate=true
    const floor=depot.floor.userData.originalMaterial || depot.floor.material
    floor.roughness=on?.60:b.floor
    if(v.lampUI){
      $('lampPanel').hidden=!on
      $('workLamp').hidden=true
    }
    this.lastSwitch=null
    v.dirty=true
  }
  activeDoor(){
    const selected=this.v.lampUI?.selectedDoor()
    return this.states.find(l=>l.door===selected) || this.states[0]
  }
  sync(){
    const state=this.activeDoor()
    const p=$('dockPower')
    p.setAttribute('aria-pressed',String(state.on))
    p.textContent='Dock lamp · '+(state.on?'On':'Off')
    $('dockAim').value=state.angle
    $('dockAngle').textContent=(state.angle>0?'+':'')+state.angle+'°'
  }
  adjust(l,change){
    if(change===null)l.on=!l.on
    else l.angle=clamp(change,-15,12)
    l.set(l.on)
    l.aim(l.angle*rad)
    this.sync()
    this.v.dirty=true
  }
  key(k,repeat){
    const v=this.v
    if(k==='F7' && v.current?.dock && !v.walker){
      if(!repeat)v.toggleWork()
      return true
    }
    if(!['BracketLeft','BracketRight','Backslash'].includes(k))return false
    if(repeat && k==='Backslash')return true
    const l=$('dispatchPanel').hidden ? this.states[this.nearest] : this.activeDoor()
    this.adjust(l,k==='Backslash'?null:l.angle+(k==='BracketLeft'?-1:1))
    v.lampUI.toast('Dock '+String(l.door).padStart(2,'0')+' lamp · '+(l.on?'On':'Off')+' · '+l.angle+'°')
    return true
  }
  hit(x,y){
    const v=this.v
    if(!this.work || !v.current?.dock || v.mode!=='Cab' || v.walker)return false
    const rect=v.el.getBoundingClientRect()
    this.pointer.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height)
    this.ray.setFromCamera(this.pointer,v.cam)
    return this.ray.intersectObject(this.work.rocker,true).length>0
  }
  update(s){
    const v=this.v, cam=v.cam, u=this.uniforms
    const onTruck=!!s.dock&&!v.walker
    const live=onTruck && !s.onFoot && s.chargingBay==null && !s.powerLoss && !s.pack?.depleted && !s.operatorInput?.powerLoss
    const inspect=v.detail>=0 && v.mode==='Orbit' && !v.walker
    u.rlInspect.value=inspect?1:0
    if(onTruck && !this.work)this.work=workKit(v.truck.dock.cab)
    if(this.work)this.work.set(v.workLights,live)
    if(v.lampUI){
      $('workLamp').hidden=!onTruck
      if(this.lastSwitch!==v.workLights){
        $('workLamp').setAttribute('aria-pressed',String(v.workLights))
        this.lastSwitch=v.workLights
      }
    }
    const [blue,left,right,dock]=this.beams
    const optic=v.truck.dock?.cab.blueSpot
    if(optic)optic.setActive(live)
    place(blue,optic,live?510:0)
    const intensity=live && v.workLights?99:0
    place(left,this.work?.left,intensity)
    place(right,this.work?.right,intensity)
    let best=Infinity
    const eye=v.walker?cam.position:s.o
    for(const [i,model] of vans.entries()){
      const score=Math.abs(eye.z-model.centre)
      if(score<best){this.nearest=i;best=score}
      const b=s[model.bedKey]
      u.rlBed.value[i].set(b.y,b.slope)
      const l=this.states[i]
      l.head.getWorldPosition(origin)
      l.head.getWorldDirection(u.rlDockDir.value[i])
      u.rlDockSrc.value[i].set(origin.x,origin.y,origin.z,l.on?1:0)
      const state=v.fleet?.chargers?.[i]?.state
      u.rlCharger.value[i].setHex(state==='charging'?0x39ab7c:state==='full'?0x6d90bb:0xb57835)
    }
    const lamp=this.states[this.nearest]
    const use=lamp.on && eye.x<3 && !inspect
    if(use)u.rlDockSrc.value[this.nearest].w=0
    place(dock,lamp.head,use?88:0)
    const unit=v.truck.pickerBody?.root
    if(s.picker && !v.walker){
      this.strobe??=unit.getObjectByName('5500 • guarded amber tractor strobe')
      placeBeacon(u,this.strobe,beaconOutput(s))
    }else u.rlBeacon.value.w=0
    const deck=v.truck.deck
    const glass=s.dock?deck.dockDisplay.screen:deck.display.screen
    if(!s.picker&&!v.walker&&glass?.isObject3D&&!s.powerLoss)glass.getWorldPosition(u.rlPanel.value)
    else u.rlPanel.value.set(0,-100,0)
    const now=performance.now(), elapsed=this.last===null?0:clamp((now-this.last)*.001,0,.15)
    this.last=now
    const target=adaptation(cam.position,!!v.walker||v.mode==='Cab')
    const diff=target-u.rlExposure.value
    u.rlExposure.value+=diff*(1-Math.exp(-elapsed/(diff>0?1.65:.74)))
    v.adapting=Math.abs(diff)>.001
    placeOverhead(v.sun,v.walker ? null : s.o)
    // First view to render refreshes all maps. The fork LCD and main
    // camera see the very same silhouettes, including on the first frame.
    // A stationary eye adjusting in a parked truck changes no shadows.
    v.ren.shadowMap.needsUpdate=!v.keepLightMaps
    v.keepLightMaps=false
  }
}
