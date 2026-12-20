import { manifest, receipt } from './shipment.js'
import { bedProfile } from './bedprofile.js'
const el = id => document.getElementById(id)
const kg = new Intl.NumberFormat('en-CA',{maximumFractionDigits:2})
const two = n => String(n).padStart(2,'0')
const title = {
  received:'Received', inside:'In trailer', lifting:'On forks', moving:'In transit'
}
let cells, run, last, time, liveBed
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
  if (on) showBed(run?.dockBed)
}
export function wireReceipt() {
  const button=el('dispatchButton')
  liveBed=bedProfile(el('bedLive'))
  cells=Array.from({length:24},(_,i)=>{
    const tile = document.createElement('span')
    tile.textContent=two(i+1)
    el('dispatchMap').appendChild(tile)
    return tile
  })
  button.onclick=()=>open(el('dispatchPanel').hidden)
  document.addEventListener('pointerdown',e=>{
    if (!el('dispatchPanel').hidden && !e.target.closest('#dispatch')) open(false)
  })
  document.addEventListener('keydown',e=>{if(e.code==='Escape') open(false)})
}
export function showReceipt(s, toast) {
  if (run !== s) {
    run=s
    last=''
    time=-1
    open(false)
    const active=s.cfg.spawn==='trailer'
    el('dispatch').hidden=!active
    if (!active) return
    el('bedMode').textContent=(s.cfg.suspension?'Suspension on':'Fixed bed')+
      (s.cfg.dockJoints?' · Gaps on':' · Smooth')+(s.cfg.snow?' · Snow':' · Dry')
    const m=manifest(s.cfg)
    el('dispatchUnit').textContent=kg.format(m.gross)+' kg each'
    el('dispatchTotal').textContent=kg.format(m.total)+' kg gross'
  }
  if (s.cfg.spawn!=='trailer' || (s.clock>=time && s.clock-time<1/24)) return
  time=s.clock
  showBed(s.dockBed)
  const r=receipt(s)
  const signature=r.state.join()
  if(signature===last) return
  last=signature
  const complete=r.received===24
  el('dispatchButton').classList.toggle('allIn',complete)
  el('dispatchCount').textContent=r.received+' / 24'
  el('dispatchBar').style.width=(100*r.received/24)+'%'
  el('dispatchStatus').textContent=complete?'Received':r.active?'Lift '+two(r.active):'Dock 02'
  el('dispatchInside').textContent=r.inside
  el('dispatchMoving').textContent=r.moving
  el('dispatchReceived').textContent=r.received
  el('dispatchBags').textContent=kg.format(r.bags)+' bags'
  el('dispatchWeight').textContent=kg.format(r.net)+' kg net'
  for(let i=0;i<24;i++){
    cells[i].dataset.state=r.state[i]
    cells[i].title='Pallet '+two(i+1)+' · '+title[r.state[i]]
  }
  if (complete) toast('Dock 02 complete · 24 pallets · 28,800 kg of salt received')
}
