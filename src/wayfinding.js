// All labels and markers use the same coordinates as the physics geometry.
import { aisleCentres, rackRuns, depot, warehouse } from './spec.js'
import { bayLocal, bayYaw, localBays, bayPitch, cabinetCentre as bank, bankDepth, bankLength } from './bayLayout.js'
import { vans, van, mixedVan, chepVan, aboard } from './shipment.js'

const outbound=vans.filter(v=>v!==van && v!==mixedVan && v!==chepVan)
const dockName=v=>v===van?'Salt':v===mixedVan?'Mixed freight':v===chepVan?'CHEP':'Outbound'
const dockColour=v=>v===van?'#ffc15f':v===mixedVan?'#8ac9ff':v===chepVan?'#9eafff':'#79e7d5'

const $=id=>document.getElementById(id)
const two=n=>String(n).padStart(2,'0')
const percent=n=>Math.round(n)+'%'
const write=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const left=localBays[0].x-bayPitch/2, right=localBays.at(-1).x+bayPitch/2
const atRow=(x,z)=>x>=left && x<=right && z>=11.25 && z<=16.1
const touch=()=>document.body.classList.contains('rlTouch')
const chargerFor=(fleet,u)=>u.sim.chargingBay==null?null:fleet.chargers[u.sim.chargingBay]
function remaining(seconds){
  if (seconds<60) return '<1 min'
  const m=Math.ceil(seconds/60)
  return m<60 ? m+' min' : Math.floor(m/60)+'h '+two(m%60)+'m'
}

// Wheel clearance belongs to the other truck. The force is the vertical
// component at the forks, not the total force from a collision.
function contactReadout({id,wheels,lift,force,stalled}){
  const panel=$('parkContact')
  const [truck,values,warning]=panel.children
  const height=Math.round(lift*1000), kN=Math.round(force/10)/100
  const clear=wheels===1?'1 wheel clear':wheels+' wheels clear'
  write(truck,id)
  write(values,clear+' · '+height+' mm · Lift '+kN.toFixed(2)+' kN')
  write(warning,stalled?'Hydraulic relief':'')
  if(panel.hidden)panel.hidden=false
}

// Use the same eligibility test as the physical plug. The other cues
// guide a driver towards a stall without indicating a false connection.
function guide(fleet,worldX,worldZ,worldYaw){
  const cue=$('parkCue')
  if(fleet.world.parkContact){
    if(!cue.hidden)cue.hidden=true
    contactReadout(fleet.world.parkContact)
    return
  }
  if(!$('parkContact').hidden)$('parkContact').hidden=true
  // Compare axle position, clearance and heading in the row's own frame.
  const {x,z}=bayLocal(worldX,worldZ), yaw=worldYaw-bayYaw
  // The end lift deliberately approaches the truck in bay 04 side-on.
  const endLift=fleet.world.cfg.spawn==='endLift' &&
    ((x>=localBays.at(-2).x && Math.sin(yaw)>.9) || (Math.abs(x-localBays[0].x)<.8 && z<14.25))
  if(endLift || !atRow(x,z) || fleet.world.tip){
    if(!cue.hidden)cue.hidden=true
    return
  }
  const ready=fleet.candidate()
  const i=ready?.index ?? Math.min(localBays.length-1,Math.floor((x-left)/bayPitch))
  const bay=localBays[i], occupant=fleet.chargers[i].unit
  const mobile=touch()
  let action
  if(ready){
    action=fleet.blocked() || (mobile?'Menu / Exit cab to charge':'Press Tab to exit and charge')
    if(mobile)action=action.replace('Hold Space','Hold Brake')
  }else if(occupant)action=occupant.id+' connected'
  else if(Math.cos(yaw)<Math.cos(25*Math.PI/180))action='Face the forks away from the charger'
  else if(z+fleet.world.spec.rearEdge>15.63)action=mobile?'Hold Forks for cab clearance':
    fleet.world.picker?'Shift + S for cab clearance':'Pull forward for cab clearance'
  else if(Math.abs(x-bay.x)>.7 || Math.abs(x-bay.x-.9*Math.sin(yaw))>.8)action='Centre the truck between the lines'
  else action=mobile?'Hold Truck to enter the bay':fleet.world.picker?'Enter truck first · Shift + W':'Reverse into the bay'
  write(cue.firstElementChild,'Bay '+two(i+1))
  write(cue.lastElementChild,action)
  cue.toggleAttribute('data-ready',!!ready)
  if(cue.hidden)cue.hidden=false
}

function truckRow(){
  const row=document.createElement('div')
  row.innerHTML='<span><b></b><small></small></span><span class="unitSOC"></span><span></span>'+
    '<span class="unitCharger"><b></b><small></small></span><span></span>'
  $('unitRows').appendChild(row)
  return row
}

function roster(fleet,x,z){
  const free=fleet.chargers.filter(c=>!c.unit).map(c=>two(c.index+1))
  write($('freeBays'),free.length===1?'Bay '+free[0]+' on standby':free.length?'Standby · '+free.join(', '):'All connected')
  write($('bayHelp'), touch()
    ? fleet.active
      ? 'Hold Truck to enter a bay. Stop, then choose Menu / Exit cab to charge.'
      : 'Tap Board at a sidegate or cab step to unplug and board.'
    : !fleet.active
    ? 'At a sidegate or cab step, press Tab to unplug and board.'
    : fleet.world.picker
      ? 'Enter truck first with Shift + W. Press Tab to exit and charge.'
      : 'Reverse into a bay and press Tab to exit and charge.')
  for(const [i,u] of fleet.units.entries()){
    const row=$('unitRows').children[i] || truckRow()
    const {pack,o,dock}=u.sim, c=chargerFor(fleet,u), active=u===fleet.active
    const [unit,soc,health,station,distance]=row.children
    row.classList.toggle('driven',active)
    row.toggleAttribute('data-dock',dock)
    row.toggleAttribute('data-picker',u.sim.picker)
    write(unit.firstElementChild,u.id)
    write(unit.lastElementChild,u.sim.cfg.truck)
    write(soc,(c?.state==='charging'?Math.min(99.99,pack.charge):pack.charge).toFixed(2)+'%')
    soc.style.setProperty('--charged',percent(pack.charge))
    write(health,percent(pack.health))
    write(distance,Math.round(Math.hypot(o.x-x,o.z-z))+' m')
    const charging=c?.state==='charging'
    station.toggleAttribute('data-connected',!!c)
    write(station.firstElementChild,c
      ? 'Bay '+two(c.index+1)+(charging?' · Charging':' · Full')
      : active?'In cab':'Parked')
    write(station.lastElementChild,charging?Math.round(c.amps)+' A · '+remaining(c.secondsLeft)+' left':'')
    station.title=c?c.volts.toFixed(1)+' V · '+c.addedAh.toFixed(2)+' Ah added':'Disconnected'
  }
}

const at=(x,z)=>{
  if (x<-8) {
    if (Math.abs(z-depot.docks.at(-1))<3) return '12 · Trash compactor'
    const trailer=vans.find(v=>Math.abs(z-v.centre)<v.inside/2)
    if(trailer)return 'Dock '+two(trailer.door)+' · '+dockName(trailer)
  }
  const local=bayLocal(x,z)
  if (local.x>left-1 && local.x<right+1 && local.z>11.5 && local.z<18) return 'Battery bays'
  if (x<12) {
    const i=Math.min(11,Math.max(0,Math.round((z+2)/7)))
    return (x<-8?'Dock ':'Receiving · ')+two(i+1)
  }
  if (x>74) return 'East cross aisle'
  if (x>42.05 && x<47.85) return 'Centre cross aisle'
  const letter=String.fromCharCode(65+Math.max(0,Math.min(14,Math.round((z-aisleCentres[0])/6))))
  return 'Aisle '+letter
}

export class Wayfinding {
  constructor(){
    this.root=$('fleetMap')
    this.g=$('floorPlan').getContext('2d')
    this.expanded=false
    this.walk=false
    this.showMini=true
    $('planToggle').onclick=()=>this.toggle()
    $('planSize').onclick=()=>this.toggle()
    $('planClose').onclick=()=>{
      if (this.walk && !this.expanded) this.showMini=false
      this.expanded=false
      this.display()
    }
    this.display()
  }
  toggle(){
    if(this.walk && !this.showMini && !this.expanded) this.showMini=true
    else this.expanded=!this.expanded
    this.display()
  }
  mode(walk){
    this.walk=walk
    this.expanded=false
    $('parkCue').hidden=true
    $('parkContact').hidden=true
    $('boardPrompt').hidden=true
    this.prompt=null
    this.display()
  }
  display(){
    this.root.hidden=!this.expanded && !(this.walk && this.showMini)
    this.root.classList.toggle('fullPlan',this.expanded)
    $('planToggle').setAttribute('aria-pressed',String(this.expanded))
    $('planSize').title=this.expanded?'Reduce map (F2)':'Show fleet and map (F2)'
    this.last=''
    this.rosterAt=null
  }
  update(fleet,walker){
    const unit=fleet.active, s=fleet.world
    const {x,z}=walker||s.o
    const yaw=walker?walker.yaw:s.yaw()
    if(walker){
      const nearest=walker.nearest(fleet.units)
      const u=nearest && fleet.canBoard(nearest) ? nearest : null
      if(u!==this.prompt){
        this.prompt=u
        $('boardPrompt').hidden=!u
        if(u)$('boardId').textContent=u.id+'   ·   '+(u.sim.picker?'5500 Order picker':u.sim.dock?'4250 Dockstocker':'7500 Reach')
      }
      if(u){
        const c=chargerFor(fleet,u), p=u.sim.pack, status=$('boardCharge')
        write($('boardPack'),percent(p.charge)+' charge   /   '+percent(p.health)+' health')
        if(c){
          if(status.hidden)status.hidden=false
          write(status,'Bay '+two(c.index+1)+(c.state==='full'?' · Full':' · Charging · '+Math.round(c.amps)+' A')+' · +'+c.addedAh.toFixed(2)+' Ah')
        }else if(!status.hidden)status.hidden=true
      }
      const zone=at(x,z)
      if ($('modelSub').textContent!==zone) $('modelSub').textContent=zone
      const speed=(walker.speed*3.6).toFixed(1)+' km/h'
      if ($('footSpeed').textContent!==speed) $('footSpeed').textContent=speed
      const angle=Math.atan2(bank.x-x, z-bank.z)+yaw
      $('bearing').style.transform='rotate('+angle+'rad)'
      const dist=Math.round(Math.hypot(bank.x-x,bank.z-z))
      const range=dist<=5?'Battery bays':'Battery bays · '+dist+' m'
      if($('baysRange').textContent!==range)$('baysRange').textContent=range
    }else if(unit)guide(fleet,x,z,yaw)
    if(this.root.hidden) return
    // The electrical readings change even when truck and operator have
    // stopped moving. Refresh them independently of the canvas.
    if(this.expanded && (this.rosterAt==null || s.clock<this.rosterAt || s.clock-this.rosterAt>=.2)){
      roster(fleet,x,z)
      this.outboundCounts=outbound.map(v=>aboard(s,v).count)
      this.rosterAt=s.clock
    }
    // A parked truck can move even if the driver is standing still.
    const positions=fleet.units.map(({sim:{o}})=>o.x.toFixed(1)+','+o.z.toFixed(1))
    const token=[x.toFixed(1),z.toFixed(1),yaw.toFixed(2),unit?.id,s.cfg.spawn,this.outboundCounts,...positions].join('/')
    if(this.last===token)return
    this.last=token
    const g=this.g, hi=this.expanded
    g.setTransform(2,0,0,2,0,0)
    g.clearRect(0,0,400,370)
    const scale=3.12
    const X=x=>122+x*scale, Z=z=>185+(z-32.5)*scale
    const rect=(x,z,w,d,c)=>{g.fillStyle=c;g.fillRect(X(x),Z(z),w*scale,d*scale)}
    const text=(t,x,z,c,size=11,align='center')=>{
      g.textAlign=align
      g.font='600 '+size+'px Inter,Arial'
      g.textBaseline='middle'
      g.fillStyle=c
      g.fillText(t,X(x),Z(z))
    }
    rect(warehouse.west,warehouse.north,100,101,'#344453')
    const used=[]
    for(const [i,d] of depot.docks.entries()){
      const trailer=vans.find(t=>t.centre===d)
      const compactor=i===11
      const colour=compactor?'#ffa283':dockColour(trailer)
      rect(-18,d-1.3,5,2.6,trailer||compactor?colour:'#7c8d9b')
      if(trailer) {
        const t=trailer, mid=t.mouth-t.length/2
        rect(t.mouth-t.length,d-t.inside/2,t.length,t.inside,colour)
        const out=outbound.indexOf(t)
        const name=out<0?(t===mixedVan?'Mixed':dockName(t)):this.outboundCounts?.[out]?'Loaded':'Empty'
        text(two(i+1)+(hi?' '+name:''),mid-2,d-3.7,colour,hi?11:15)
        // Leave the trailer name clear when a truck is parked inside.
        used.push([X(mid-2)-11,Z(d-3.7)],[X(mid-2)+11,Z(d-3.7)])
      } else if(compactor) {
        rect(-21,d-1.3,3,2.6,colour)
        // Keep the full station label under the last trailer, clear of the racks.
        text(hi?'12 Compactor':'12',hi?-25.5:-25,d+4,colour,hi?11:15)
        used.push([X(-25.5)-18,Z(d+4)],[X(-25.5)+18,Z(d+4)])
      } else if(hi||i%3===0)text(two(i+1),-21.8,d,'#d1dae0',hi?10:15)
    }
    for (const [i,c] of aisleCentres.entries()){
      for(const [a,b] of rackRuns) for (const side of [-1,1])
        rect(a,c+side*2.35-.58,b-a,1.16,'#788e9e')
      if(hi||i%2===0) text(String.fromCharCode(i+65),78,c,'#e1e9f2',hi?12:17)
    }
    rect(bank.x-bankDepth/2,bank.z-bankLength/2,bankDepth,bankLength,'#69f2d6')
    g.save()
    g.translate(X(bank.x)+13,Z(bank.z))
    g.rotate(-bayYaw)
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillStyle='#8ff6de'
    g.font='600 '+(hi?10:13)+'px Inter,Arial'
    g.fillText('CHARGE',0,0)
    g.restore()
    if(hi) {
      text('RECEIVING',-1,58,'#92a8b9',11)
      text('A – O',45,79,'#b0bdca',10)
      g.strokeStyle='#95a9b3'
      g.beginPath()
      g.arc(X(8),Z(5),11,0,Math.PI*2)
      g.stroke()
    }
    // Fan the numbered tags out vertically on the aisle side of the bank.
    // Reserve this column before placing labels for nearby moving trucks.
    const line=hi?fleet.units.filter(({sim:{o}})=>{
      const p=bayLocal(o.x,o.z)
      return atRow(p.x,p.z)
    }).sort((a,b)=>a.sim.o.z-b.sim.o.z):[]
    const others=fleet.units.filter(u=>!line.includes(u))
    const rowZ=line.length?(line[0].sim.o.z+line.at(-1).sim.o.z)/2:bank.z
    for(const u of [...line,...others]){
      const p=u.sim.o, px=Math.max(5,X(p.x)), pz=Z(p.z)
      const colour=u===unit?'#ffffff':u.sim.picker?'#bfacff':u.sim.dock?'#ffc16a':'#6af2d2'
      g.fillStyle=colour
      g.beginPath();g.arc(px,pz,hi?3.4:4.2,0,2*Math.PI);g.fill()
      if(hi) {
        const ix=line.indexOf(u)
        let dx=ix<0?px:X(bank.x)-39,dy=ix<0?pz-14:Z(rowZ)+(ix-(line.length-1)/2)*16
        if(dy<9)dy=pz+15
        const occupied=()=>used.some(([a,b])=>Math.abs(dx-a)<25 && Math.abs(dy-b)<15) ||
          (Math.abs(dx-X(bank.x))<32 && Math.abs(dy-Z(bank.z))<34) ||
          (Math.abs(dx-X(x))<22 && Math.abs(dy-Z(z))<14)
        if(occupied()){
          for (let j=1;j<12 && occupied();j++) {
            dx=Math.max(15,Math.min(384,px+Math.ceil(j/2)*26*(j%2?1:-1)))
          }
        }
        used.push([dx,dy])
        g.strokeStyle=colour;g.lineWidth=1
        g.beginPath();g.moveTo(px,pz);g.lineTo(dx,dy);g.stroke()
        g.fillStyle='#13212e';g.fillRect(dx-12,dy-7,24,14)
        g.fillStyle=colour;g.textAlign='center';g.font='600 10px Inter,Arial'
        g.fillText(u.id.slice(-2),dx,dy)
      }
    }
    g.save()
    g.translate(Math.max(7,X(x)),Z(z))
    g.rotate(-yaw)
    g.fillStyle='#ffffff';g.strokeStyle='#13212b';g.lineWidth=2
    const k=hi?1:1.25
    g.scale(k,k)
    g.beginPath()
    g.moveTo(0,-10);g.lineTo(6.5,7);g.lineTo(0,4);g.lineTo(-6.5,7);g.closePath()
    g.fill();g.stroke();g.restore()
  }
}
