import { manifest, mixedManifest, chepManifest, receipt, aboard, van, mixedVan, chepVan, vans } from './shipment.js'
import { cargoName } from './freight.js'
import { bedProfile } from './bedprofile.js'

const el = id => document.getElementById(id)
const kg = new Intl.NumberFormat('en-CA',{maximumFractionDigits:2})
const two = n => String(n).padStart(2,'0')
const title = {
  received:'Received', inside:'In trailer', lifting:'On forks', moving:'In transit'
}
const docks=vans.map(model=>{
  const label=two(model.door)
  if(model===van)return {model,label:label+' Salt',name:'Fine salt', manifest}
  if(model===mixedVan)return {model,label:label+' Mixed',name:'Mixed freight',manifest:mixedManifest}
  if(model===chepVan)return {model,label:label+' CHEP',name:'CHEP pallets',manifest:chepManifest}
  return {model,label:label+' Out',name:'Outbound · Dock '+label}
})
let cells, levels, tabs, run, last, time, liveBed, selected, nearby, loads, ledgers, stack
const mm = n => (n > 0 ? '+' : '') + n + ' mm'
const kN = n => (n / 1000).toFixed(1) + ' kN'
function setText(id, value) {
  const field = el(id)
  if (field.textContent !== value) field.textContent = value
}
function showBed(bed) {
  if (!bed) return
  const doors = Math.round(bed.y * 1000)
  setText('doorHeight', mm(doors))
  if (el('dispatchPanel').hidden) return
  const nose = Math.round(bed.frontY * 1000)
  liveBed(doors, nose)
  setText('bedDoors', mm(doors))
  setText('bedNose', mm(nose))
  setText('bedLoad', kN(bed.loadN))
  setText('bedTruck', kN(bed.truckN))
}
function open(on) {
  el('dispatchButton').setAttribute('aria-expanded', String(on))
  el('dispatchPanel').hidden = !on
  if (on) display()
}
export function wireReceipt() {
  liveBed=bedProfile(el('bedLive'))
  tabs=docks.map(({model},i)=>{
    const tab=el('dispatchDocks').querySelector('[data-door="'+model.door+'"]')
    tab.onclick=()=>{
      selected=i
      display()
    }
    return tab
  })
  levels=Array.from({length:chepManifest().levels},(_,i)=>{
    const tile=document.createElement('span')
    tile.textContent=i+1
    el('chepLevels').appendChild(tile)
    return tile
  })
  el('dispatchButton').onclick=()=>open(el('dispatchPanel').hidden)
  document.addEventListener('pointerdown',e=>{
    if (!el('dispatchPanel').hidden && !e.target.closest('#dispatch')) open(false)
  })
  document.addEventListener('keydown',e=>{if(e.code==='Escape') open(false)})
}

// The 24 original footprint IDs never change when pallets tip or move.
// Display the original layers of one stack to keep every pallet traceable.
function showStack(i) {
  stack=i
  for(const [j,cell] of cells.entries())cell.setAttribute('aria-pressed',String(i===j))
  setText('chepStackName','Stack '+two(i+1))
  for(const [k,tile] of levels.entries()){
    const state=ledgers[selected].state[i*levels.length+k]
    tile.dataset.state=state
    tile.title='Layer '+(k+1)+' · '+title[state]
  }
}

function drawManifest(dock,m,r) {
  const chep=dock.model===chepVan
  const map=el('dispatchMap')
  if (!cells || map.classList.contains('chep')!==chep) {
    map.classList.toggle('chep',chep)
    map.replaceChildren()
    cells=Array.from({length:van.rows*2},(_,i)=>{
      const tile=document.createElement(chep?'button':'span')
      if(chep){
        tile.type='button'
        tile.onclick=()=>showStack(i)
      }
      map.appendChild(tile)
      return tile
    })
  }
  if(chep) {
    for(const [i,cell] of cells.entries()){
      const group=r.state.slice(i*m.levels,(i+1)*m.levels)
      const inside=group.filter(state=>state==='inside').length
      const received=group.filter(state=>state==='received').length
      const moving=m.levels-inside-received
      cell.textContent=inside
      cell.dataset.state=moving?'moving':inside?'inside':'received'
      cell.title='Stack '+two(i+1)+' · '+inside+' inside · '+moving+' in transit · '+received+' received'
      cell.setAttribute('aria-label',cell.title)
    }
    showStack(stack)
    return
  }
  for (const [i,cell] of cells.entries()){
    const item=m.items?.[i]
    cell.textContent=two(i+1)
    cell.dataset.state=r.state[i]
    cell.dataset.kind=item?.kind || 'salt'
    const fill=item?.kind==='ibc'?' · '+item.fill+'% full':''
    const cargo=item?cargoName(item)+fill+' · '+kg.format(item.mass)+' kg':dock.name
    cell.title='Pallet '+two(i+1)+' · '+cargo+' · '+title[r.state[i]]
  }
}

// No assigned slots in an outbound van. Project actual freight onto its
// deck, with the doors on the left and the operator's left lane at the top.
function drawOutbound(model,r) {
  const canvas=el('outboundDeck'), g=canvas.getContext('2d')
  const sx=canvas.width/model.length, sy=canvas.height/model.inside
  canvas.setAttribute('aria-label','Dock '+two(model.door)+' · '+r.count+' aboard · '+kg.format(r.total)+' kg')
  g.clearRect(0,0,canvas.width,canvas.height)
  g.fillStyle='#466175'
  for(let i=0;i<canvas.width;i+=22)g.fillRect(i,canvas.height/2,12,1)
  if(!r.count){
    g.font='500 22px Inter, sans-serif'
    g.fillStyle='#172531'
    g.fillRect(208,34,184,32)
    g.fillStyle='#afc2ce'
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillText('Empty deck',300,50)
  }
  for(const b of r.boxes){
    const x=(model.mouth-b.o.x)*sx, y=(model.centre-b.o.z)*sy+canvas.height/2
    g.save()
    g.translate(x,y)
    g.fillStyle=b.p.kind==='chep'?'#70acff':'#7ce0ce'
    g.strokeStyle='#172531'
    g.lineWidth=2/sx
    // Account for all three axes when a tipped pallet rests on its side.
    let up=0
    for(let i=1;i<3;i++)if(Math.abs(b.e[i].y)>Math.abs(b.e[up].y))up=i
    const a=(up+1)%3, c=(up+2)%3
    g.transform(-b.e[a].x*sx,-b.e[a].z*sy,-b.e[c].x*sx,-b.e[c].z*sy,0,0)
    const w=b.l[a],h=b.l[c]
    g.fillRect(-w,-h,2*w,2*h)
    g.strokeRect(-w,-h,2*w,2*h)
    g.restore()
  }
}

export const selectedDoor=()=>docks[selected]?.model.door ?? 2
function display() {
  const dock=docks[selected], m=loads[selected], r=ledgers[selected]
  const chep=dock.model===chepVan
  showBed(run[dock.model.bedKey])
  const panel=!el('dispatchPanel').hidden
  const counts=ledgers.map((l,i)=>loads[i]?l.received+'/'+loads[i].count:l.count?l.count+' in':'Empty')
  const signature=[selected,nearby,panel,counts.join(),panel && (m?r.state.join():run.motion),r.total].join('|')
  if(signature===last) return
  last=signature
  if(panel)el('lampPanel')?.dispatchEvent(new Event('doorselect'))

  const away=nearby<0
  let received=0,total=0
  for(const [i,l] of loads.entries())if(l && (away || selected===i)){
    received+=ledgers[i].received
    total+=l.count
  }
  el('dispatchButton').classList.toggle('allIn',total>0 && received===total)
  el('dispatchCount').textContent=m?r.received+' / '+m.count:r.count?r.count+' aboard':'Empty'
  el('dispatchBar').style.width=(total?100*received/total:0)+'%'
  el('dispatchStatus').textContent=dock.label
  el('dispatchOther').hidden=!away
  el('dispatchOtherCount').textContent=received+' / '+total
  el('dispatchHeight').hidden=away

  if(!panel) return
  for (const [i,tab] of tabs.entries()) {
    tab.setAttribute('aria-pressed', String(i===selected))
    tab.lastElementChild.textContent=counts[i]
    tab.title=docks[i].name+' · '+(loads[i]?counts[i]+' received':ledgers[i].count+' aboard')
  }
  el('dispatchName').textContent=dock.name
  el('dispatchTotal').textContent=kg.format(m?m.total:r.total)+' kg gross'
  el('dispatchKinds').hidden=!m?.items
  el('chepDetails').hidden=!chep
  el('dispatchAxis').textContent=chep?'PALLETS LEFT PER STACK':''
  el('outboundDeck').hidden=!!m
  for(const id of ['dispatchMap','dispatchNumbers','dispatchSummary'])el(id).hidden=!m
  if(!m){
    el('dispatchLots').textContent=r.count+' aboard'
    el('dispatchUnit').textContent='Live deck plan'
    el('dispatchInfo').textContent='The trailer starts empty. Cargo appears here once it is fully inside and off the forks.'
    drawOutbound(dock.model,r)
    return
  }
  el('dispatchLots').textContent=chep?m.stacks+' stacks × '+m.levels+' pallets':r.active?'On forks · '+two(r.active):m.count+' pallets'
  el('dispatchUnit').textContent=m.items?'Hover for pallet weights':kg.format(chep?m.pallet:m.gross)+' kg each'
  el('dispatchInside').textContent=r.inside
  el('dispatchMoving').textContent=r.moving
  el('dispatchReceived').textContent=r.received
  el('dispatchBags').textContent=dock.model===van?kg.format(r.bags)+' bags':'Received'
  el('dispatchWeight').textContent=dock.model===van?kg.format(r.net)+' kg net':kg.format(r.gross)+' kg gross'
  el('dispatchInfo').textContent=chep?
    'Select a stack to see the original layers. Blue is aboard, amber is in transit and green is received.':
    'Set each pallet upright inside the warehouse, clear of the plate. The numbered staging bays are optional.'
  drawManifest(dock,m,r)
}

export function showReceipt(s, toast, walker) {
  // A change of cab retains the same trailers, cargo and selected manifest.
  if (!run || run.dockBed!==s.dockBed) {
    selected=stack=0
    nearby=-1
    last=''
    time=-1
    open(false)
    el('dispatch').hidden=false
    el('bedMode').textContent=(s.cfg.suspension!==false?'Suspension on':'Fixed bed')+
      (s.cfg.dockJoints!==false?' · Gaps on':' · Smooth')+(s.cfg.snow?' · Snow':' · Dry')
    loads=docks.map(d=>d.manifest?.(s.cfg))
    ledgers=[]
  }
  if (s===run && s.clock>=time && s.clock-time<1/24) return
  run=s
  time=s.clock
  // Follow the operator on approach. Never switch a panel under the reader,
  // or override a manual selection until the next approach.
  const {x,z}=walker || s.o
  const next=docks.findIndex(({model})=>x<model.mouth+10 && Math.abs(z-model.centre)<3)
  if (next!==nearby && next>=0 && el('dispatchPanel').hidden) selected=next
  nearby=next
  for (const [i,dock] of docks.entries()){
    const r=loads[i]?receipt(s,dock.model):aboard(s,dock.model)
    if (loads[i] && r.received===loads[i].count && ledgers[i]?.received<r.received) {
      const received=dock.model===van?kg.format(r.net)+' kg of salt':kg.format(r.gross)+' kg gross'
      toast('Dock '+dock.label+' complete · '+r.received+' pallets · '+received+' received')
    }
    ledgers[i]=r
  }
  display()
}
