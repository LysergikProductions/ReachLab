import { resetFine } from './fineControl.js'
import { resetSteeringRamp } from './steeringKeys.js'
import { stepCases } from './caseMotion.js'
import { manualGuidance } from './wireGuidance.js'
import { updateGrippers } from './pickerClamp.js'
import { Quaternion } from 'three'
import { bayYaw } from './bayLayout.js'
import { fragmentRows,advanceFragments } from './fragment.js'
import { separateBlades } from './separation.js'
// One live freight inventory, five suspended trailers and a separate powertrain,
// battery and attachment for every truck. Each unattended chassis can move independently.
import { pushContacts, advancePush } from './pushback.js'
import { bedKeys } from './shipment.js'
import { Sim } from './physics.js'
import { fixed } from './geometry.js'
import { massProps, up } from './inertia.js'
import { parkBody, installBodies } from './parkedBody.js'
import { parkedRows, wakeParkStock, bindParked, advanceParked } from './parkedDynamics.js'
import {station, available, plugIn, unplug, advanceCharger} from './charging.js'
import { specFor, stalls, bays, DT, DEG } from './spec.js'
import { settleStart } from './circuit.js'
import { stepDocks } from './dockStep.js'
import { stockContacts } from './stock.js'

const roster = [
  ['7500', 91, 96], ['7500', 44, 71], ['4250', 69, 85], ['4250', 24, 59],
]
const ident = (s,i) => (s.picker?'P':s.dock ? 'D' : 'R')+'-0'+(i+1)
function spare(first, i, ratio) {
  const [model, charge, health] = roster[i], truck=i===1&&!first.picker?'5500':model, t=specFor({truck}), {x,z}=stalls[i]
  const cfg = first.cfg
  const s = new Sim({
    ...cfg, truck, forkFinish:['light','working','heavy','light'][i], forkSerial:i+1, spawn:'open', kind:'cartons', attachment:'forks', mass:0,
    // Request full forward tilt with the hoist down. The normal spawn
    // contact solve raises the heel on chain slack to seat the blades.
    battery:t.battery, carriage:t.carriage, height:t.minLift, tilt:t.tiltDown, shift:0, extension:0,
    tillerRatio: cfg.truck===truck ? cfg.tillerRatio : ratio?.(truck) ?? (truck==='4250'?3.25:t.tillerRatio),
    charge: Math.abs(charge-first.pack.charge)<1 ? charge-3 : charge,
    health: Math.abs(health-first.pack.health)<1 ? health-3 : health,
  })
  if(s.picker){s.gateOpen=true;s.gateFraction=1;s.tethered=false}
  s.o.set(x,s.o.y,z)
  // Preserve the loaded tyre deflections and floor-resting fork pitch.
  s.q.premultiply(new Quaternion().setFromAxisAngle(up,bayYaw))
  s.com=s.world(s.mass.c)
  s.trail.length=0
  s.trailTime=-1
  settleStart(s)
  // Share the beds and all freight. Boarding changes the operator's
  // machine without applying the Trailer starting preset to the spare.
  s.cfg.spawn=cfg.spawn
  for(const key of bedKeys)s[key]=first[key]
  s.push=first.push
  s.stock=first.stock
  s.fragments=first.fragments
  s.spills=first.spills
  s.awake=first.awake
  return {id:ident(s,i+1),sim:s}
}

export class Fleet {
  constructor(first, ratio) {
    this.active={id:ident(first,0),sim:first}
    this.units=[this.active,...stalls.map((_,i)=>spare(first,i,ratio))]
    this.base=first.fixed || fixed
    this.world=first
    this.chargers=bays.map(station)
    this.chargeRevision=0
    first.chargingBay=null
    for(const unit of this.units.slice(1))plugIn(available(this.chargers,unit.sim),unit)
    this.refresh()
  }
  refresh(){
    const s=this.world
    const rest=this.units.filter(u=>u!==this.active)
    installBodies(s,rest.map(u=>u.body??=parkBody(u)),this.base)
    s.parkedLots=rest.map(u=>u.sim.load?.lot).filter(Boolean)
    s.parkedChepLots=rest.map(u=>u.sim.load?.chepId).filter(Boolean)
    s.parkedMixedLots=rest.map(u=>u.sim.load?.mixedLot).filter(Boolean)
    s.parkContact=null
    s.onFoot=!this.active
  }
  syncParked(){
    for(const u of this.units){
      if(!u.body)continue
      const b=u.body, s=u.sim
      if(!b.awake && !u.moved)continue
      u.moved=b.awake
      if(b.dropped && s.load){
        s.load=null
        s.pickup=s.borne=null
        s.supportedKg=0
        s.focusBox=null
        s.flex.settle(null)
      }
      s.h=b.initialH+b.slide
      s.slack=Math.max(0,b.initialSlack+b.slide)
      const normal=up.clone().applyQuaternion(b.q.clone().invert())
      s.roll=-Math.atan2(normal.x,normal.y)/DEG
      s.pitch=Math.atan2(-normal.z,Math.hypot(normal.x,normal.y))/DEG
      s.angle=b.angle
      s.lifted=b.lifted
      s.tip=b.angle>22
      s.fallen=b.angle>62
      s.groundSpeed=Math.hypot(b.v.x,b.v.z)
      s.com.copy(b.com)
      s.v.copy(b.v)
      s.omega.copy(b.omega)
      s.L.copy(b.L)
      s.totalNormal=b.wheels.reduce((sum,w)=>sum+w.normal,0)
      for(let i=0;i<b.wheels.length;i++){
        const w=b.wheels[i]
        s.wheels[i].normal=w.normal
        s.wheels[i].share=w.normal/Math.max(1,s.totalNormal)
        s.wheels[i].gap=w.gap
      }
      // Model a breakaway connection if the truck moves outside the
      // cable's reach. Never use the lead as a physical restraint.
      if(s.chargingBay!=null){
        const bay=bays[s.chargingBay]
        if(Math.hypot(s.o.x-bay.x,s.o.z-bay.z)>1.18||b.angle>6||Math.cos(s.yaw()-bayYaw)<Math.cos(Math.PI/6)){
          unplug(this.chargers[s.chargingBay])
          this.chargeRevision++
        }
      }
    }
  }
  canBoard(unit){
    const b=unit?.body
    if(b?.picker&&(b.initialH+b.slide>.19||Math.abs(b.speed)>.02))return false
    return !!b && !b.lifted && b.angle<8 && b.v.lengthSq()<.055**2 && b.omega.lengthSq()<.08**2
  }
  candidate(){
    return available(this.chargers,this.active?.sim)
  }
  charge(seconds){
    if(!(seconds>0 && Number.isFinite(seconds)))return
    for(const c of this.chargers)
      if(advanceCharger(c,seconds))this.chargeRevision++
  }
  // Only the live fleet owns the charger clock. Forecast branches advance
  // independent Sim copies without accumulating station current.
  step(input){
    this.world.step(input)
    this.syncParked()
    this.charge(DT)
  }
  blocked(){
    const s=this.world
    if(s.picker&&(s.h>.19||Math.abs(s.act.h)>.02))return 'Lower the platform before stepping off'
    if(s.tip || s.fallen) return 'Recover the truck with F8 before stepping off'
    if(s.groundSpeed>.055 || Math.abs(s.omega.y)>.08) return 'Hold Space to stop before stepping off'
    if(s.pickup?.box && (s.pickup.airborne || s.pickup.liftedEdge))
      return 'Set the loose load down before stepping off'
    return ''
  }
  park(){
    if(!this.active || this.blocked()) return false
    const s=this.world
    if(s.pickup?.box) {
      s.pickup.box.supported=false
      s.pickup=null
      s.borne=null
      s.supportedKg=0
    }
    if(s.picker){
      s.guidance=manualGuidance()
      s.gateOpen=true
      s.gateFraction=1
      s.tethered=s.releaseHeld=false
      s.releaseTravel=s.dragN=0
      updateGrippers(s,true)
    }
    s.operatorInput={}
    s.handle=0
    s.tractionRef=null
    resetSteeringRamp(s)
    resetFine(s)
    s.centring=false
    s.v.set(0,0,0)
    s.L.set(0,0,0)
    s.omega.set(0,0,0)
    s.bodyV.set(0,0,0)
    s.lastV.set(0,0,0)
    s.speed=s.groundSpeed=0
    plugIn(this.candidate(),this.active)
    this.chargeRevision++
    this.active=null
    this.refresh()
    return true
  }
  // Cargo, the five beds and the plugged-in trucks stay live while walking.
  idle(){
    const s=this.world
    this.charge(DT)
    const rows=[]
    if(s.fragments.length)fragmentRows(s,rows,[])
    const rolling=pushContacts(s,rows)
    wakeParkStock(s)
    if(s.awake.size)stockContacts(s,rows)
    const passive=parkedRows(s,rows)
    bindParked(passive,rows)
    if(rows.length)s.solveContacts(rows,rolling?92:passive?60:Math.min(45,21+4*s.awake.size))
    advanceParked(s,passive,rows)
    stepDocks(s,rows)
    if(rolling)advancePush(s,rows)
    if(s.fragments.length)advanceFragments(s,rows)
    if(s.spills.length || s.awake.size)stepCases(s,true)
    separateBlades(s,false)
    this.syncParked()
    // Match Sim.step: wake() uses the start time to apply gravity once
    // per tick, including the first driving tick after boarding.
    s.clock+=DT
  }
  board(unit) {
    if(this.active || !this.units.includes(unit) || !this.canBoard(unit)) return null
    const s=unit.sim, previous=this.world
    const b=unit.body
    if(b.awake||b.lifted!=null){
      s.mass=massProps(s)
      s.com=s.world(s.mass.c)
      s.lastV.copy(b.v)
      s.v.copy(b.v)
      s.omega.copy(b.omega)
      s.L.copy(b.L)
      s.act.h=b.speed
      s.measure()
    }
    if(s.picker){s.gateOpen=false;s.gateFraction=0;s.tethered=true}
    unit.body=null
    if(s.chargingBay!=null){
      unplug(this.chargers[s.chargingBay])
      this.chargeRevision++
    }
    for(const key of ['clock','revision','motion','push','pushMoving','pushRevision','stock','awake',...bedKeys,'fragments','spills']) s[key]=previous[key]
    if(s.focusBox && !s.stock.includes(s.focusBox)) s.focusBox=null
    s.near=null
    s.cfg.assist=previous.cfg.assist
    s.cfg.coast=previous.cfg.coast
    this.active=unit
    this.world=s
    this.refresh()
    return s
  }
}
