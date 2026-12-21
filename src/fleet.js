// One live freight inventory, one suspended trailer and a separate powertrain,
// battery and attachment for every truck. Parked machines act as rigid obstacles.
import { pushContacts, advancePush } from './pushback.js'
import { Sim } from './physics.js'
import { fixed, truckBoxes } from './geometry.js'
import {station, available, plugIn, unplug, advanceCharger} from './charging.js'
import { specFor, stalls, bays, DT } from './spec.js'
import { settleStart } from './circuit.js'
import { stepBed } from './suspension.js'
import { positionVan } from './trailerWorld.js'
import { stockContacts, advanceStock, syncBedCargo } from './stock.js'

const roster = [
  ['7500', 91, 96], ['7500', 44, 71], ['4250', 69, 85], ['4250', 24, 59],
]
const ident = (s,i) => (s.dock ? 'D' : 'R')+'-0'+(i+1)
function spare(first, i, ratio) {
  const [truck, charge, health] = roster[i], t=specFor({truck}), {x,z}=stalls[i]
  const cfg = first.cfg
  const s = new Sim({
    ...cfg, truck, spawn:'open', kind:'cartons', attachment:'forks', mass:0,
    // Request full forward tilt with the hoist down. The normal spawn
    // contact solve raises the heel on chain slack to seat the blades.
    battery:t.battery, carriage:t.carriage, height:t.minLift, tilt:t.tiltDown, shift:0, extension:0,
    tillerRatio: cfg.truck===truck ? cfg.tillerRatio : ratio?.(truck) ?? (truck==='4250'?3.25:t.tillerRatio),
    charge: Math.abs(charge-first.pack.charge)<1 ? charge-3 : charge,
    health: Math.abs(health-first.pack.health)<1 ? health-3 : health,
  })
  s.o.set(x,s.o.y,z)
  s.com=s.world(s.mass.c)
  s.trail.length=0
  s.trailTime=-1
  settleStart(s)
  // A trailer is now a property of the run. The normal constructor only
  // requires a 4250 at launch, never when boarding a second machine.
  s.cfg.spawn=cfg.spawn
  s.dockBed=first.dockBed
  s.push=first.push
  s.stock=first.stock
  s.awake=first.awake
  return {id:ident(s,i+1),sim:s}
}

function parkedHulls(unit){
  return truckBoxes(unit.sim).map(b=>{
    b.parked=unit.id
    if (b.kind==='fork' || b.kind==='leg') b.pocketPart=b.kind
    b.kind='parked truck'
    return b
  })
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
    s.parked=rest.flatMap(parkedHulls)
    // Trailer geometry stays at the end so the sprung parts can be posed
    // in place. A new list also invalidates the fixed-neighbour cache.
    s.fixed=s.parked.concat(this.base)
    s.parkedLots=rest.map(u=>u.sim.load?.lot).filter(Boolean)
    s.parkedWheels=s.dockBed?rest.filter(u=>u.sim!==s && u.sim.o.x < -9)
      .flatMap(u=>u.sim.wheels.map(({surfaceN,normal,surfaceX,surfaceZ})=>({surfaceN,normal,surfaceX,surfaceZ}))):[]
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
    this.charge(DT)
  }
  blocked(){
    const s=this.world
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
    s.operatorInput={}
    s.handle=s.steerHold=0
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
  // While walking, let released cargo finish settling and let the bed
  // respond. The station feeds only plugged-in packs.
  idle(){
    const s=this.world
    s.clock+=DT
    this.charge(DT)
    if (!s.awake.size && !s.dockBed && !s.pushMoving) return
    const rows=[]
    const rolling=pushContacts(s,rows)
    if(s.awake.size)stockContacts(s,rows)
    if(rows.length)s.solveContacts(rows,rolling?92:Math.min(45,21+4*s.awake.size))
    const bed=s.dockBed, y=bed?.y, slope=bed?.slope
    if(bed) stepBed(s,rows)
    if(s.awake.size) advanceStock(s,rows)
    if(rolling)advancePush(s,rows)
    if(bed && (y!==bed.y || slope!==bed.slope)){
      syncBedCargo(s,{y,slope})
      positionVan(s.fixed,bed)
    }
  }
  board(unit) {
    if(this.active || !this.units.includes(unit)) return null
    const s=unit.sim, previous=this.world
    if(s.chargingBay!=null){
      unplug(this.chargers[s.chargingBay])
      this.chargeRevision++
    }
    for(const key of ['clock','revision','motion','push','pushMoving','pushRevision','stock','awake','dockBed']) s[key]=previous[key]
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
