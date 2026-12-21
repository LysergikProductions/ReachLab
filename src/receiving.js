import { manifest, mixedManifest, receipt, van, mixedVan } from './shipment.js'
import { cargoName } from './freight.js'
import { bedProfile } from './bedprofile.js'
const el = id => document.getElementById(id)
const kg = new Intl.NumberFormat('en-CA',{maximumFractionDigits:2})
const two = n => String(n).padStart(2,'0')
const title = {
  received:'Received', inside:'In trailer', lifting:'On forks', moving:'In transit'
}
const docks = [
  {model:van, label:'02 Salt', name:'Fine salt', bed:'dockBed', manifest},
  {model:mixedVan, label:'05 Mixed', name:'Mixed freight', bed:'mixedBed', manifest:mixedManifest},
]
let cells, run, last, time, liveBed, selected, nearby, loads, ledgers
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
  if (on) showBed(run[docks[selected].bed])
}
export function wireReceipt() {
  const button=el('dispatchButton')
  liveBed=bedProfile(el('bedLive'))
  cells=Array.from({length:van.rows*2},(_,i)=>{
    const tile = document.createElement('span')
    tile.textContent=two(i+1)
    el('dispatchMap').appendChild(tile)
    return tile
  })
  button.onclick=()=>open(el('dispatchPanel').hidden)
  for (const [i,tab] of [...el('dispatchDocks').children].entries()) {
    tab.onclick=()=>{
      selected=i
      display()
    }
  }
  document.addEventListener('pointerdown',e=>{
    if (!el('dispatchPanel').hidden && !e.target.closest('#dispatch')) open(false)
  })
  document.addEventListener('keydown',e=>{if(e.code==='Escape') open(false)})
}

function display() {
  const dock=docks[selected], m=loads[selected], r=ledgers[selected]
  showBed(run[dock.bed])
  const signature=selected+'|'+nearby+'|'+ledgers.map(l=>l.state.join()).join('|')
  if(signature===last) return
  last=signature

  const both=nearby<0, other=1-selected
  const count=i=>ledgers[i].received+' / '+loads[i].count
  const received=r.received+(both?ledgers[other].received:0)
  const total=m.count+(both?loads[other].count:0)
  el('dispatchButton').classList.toggle('allIn',received===total)
  el('dispatchCount').textContent=count(selected)
  el('dispatchBar').style.width=(100*received/total)+'%'
  el('dispatchStatus').textContent=dock.label
  el('dispatchOther').hidden=!both
  el('dispatchOtherDock').textContent=docks[other].label
  el('dispatchOtherCount').textContent=count(other)
  el('dispatchHeight').hidden=both

  for (const [i,tab] of [...el('dispatchDocks').children].entries()) {
    tab.setAttribute('aria-pressed', String(i===selected))
    tab.lastElementChild.textContent=count(i)
  }
  el('dispatchName').textContent=dock.name
  el('dispatchTotal').textContent=kg.format(m.total)+' kg gross'
  el('dispatchLots').textContent=r.active?'On forks · '+two(r.active):m.count+' pallets'
  el('dispatchUnit').textContent=m.items?'Hover for pallet weights':kg.format(m.gross)+' kg each'
  el('dispatchKinds').hidden=!m.items
  el('dispatchInside').textContent=r.inside
  el('dispatchMoving').textContent=r.moving
  el('dispatchReceived').textContent=r.received
  el('dispatchBags').textContent=m.items?'Received':kg.format(r.bags)+' bags'
  el('dispatchWeight').textContent=m.items?kg.format(r.gross)+' kg gross':kg.format(r.net)+' kg net'
  for (const [i,cell] of cells.entries()){
    const item=m.items?.[i]
    cell.dataset.state=r.state[i]
    cell.dataset.kind=item?.kind || 'salt'
    const fill=item?.kind==='ibc'?' · '+item.fill+'% full':''
    const cargo=item?cargoName(item)+fill+' · '+kg.format(item.mass)+' kg':dock.name
    cell.title='Pallet '+two(i+1)+' · '+cargo+' · '+title[r.state[i]]
  }
}

export function showReceipt(s, toast, walker) {
  // A change of cab retains the same trailers, cargo and selected manifest.
  if (!run || run.dockBed!==s.dockBed) {
    selected=0
    nearby=-1
    last=''
    time=-1
    open(false)
    el('dispatch').hidden=false
    el('bedMode').textContent=(s.cfg.suspension!==false?'Suspension on':'Fixed bed')+
      (s.cfg.dockJoints!==false?' · Gaps on':' · Smooth')+(s.cfg.snow?' · Snow':' · Dry')
    loads=docks.map(d=>d.manifest(s.cfg))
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
    const r=receipt(s,dock.model)
    if (r.received===loads[i].count && ledgers[i]?.received<r.received) {
      const received=i===0?kg.format(r.net)+' kg of salt':kg.format(r.gross)+' kg gross'
      toast('Dock '+dock.label+' complete · '+r.received+' pallets · '+received+' received')
    }
    ledgers[i]=r
  }
  display()
}
