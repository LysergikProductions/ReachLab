import { guidePaths } from './guidePaths.js'
import { orderStatus, orderLines, orderSize } from './picker.js'
const byId=k=>document.getElementById(k)
const write=(k,text)=>{const e=byId(k);if(e.textContent!==text)e.textContent=text}
let last
export function pickerPanel(s){
  if(!s.picker)return
  const g=s.guidance, aisle=guidePaths[g.path]?.id
  const wire=byId('wireButton')
  const state=g.mode==='off' && g.detected?'sensed':g.mode
  if(wire.dataset.state!==state){
    wire.dataset.state=state
    wire.setAttribute('aria-pressed',String(g.mode!=='off'))
  }
  write('wireState',state==='off'?'Manual':state==='sensed'?'Sensed · '+aisle:
    state==='search'?'Seeking':state==='acquiring'?'Aligning · '+aisle:
    state==='lost'?'Lost · K for manual':(g.end?'End slow':g.slow?'Slow':'Locked')+' · '+aisle)
  const t=orderStatus(s), line=t?.target
  const key=[line?.uid,t?.count,t?.msg,s.gateOpen,s.tethered,s.palletGripped,s.releaseActive,!!s.entryN,s.releaseTravel===1,s.groundSpeed>.025,s.gateFraction<1,
    !!s.load,!!s.pickup?.airborne,s.supportedKg>4,s.h.toFixed(2),s.powerLoss,s.gateFraction===0].join('|')
  if(key===last)return
  last=key
  const panel=byId('pickPanel')
  write('pickTitle',t?'Aisle A  /  Order 01':'Operator platform')
  write('pickCount',t?((t.count??0)+' / '+orderSize):(s.h+.114).toFixed(2)+' m')
  byId('pickTask').hidden=!t
  write('pickSKU',line?line.bin+'   '+line.sku+'  ·  '+line.kg+' kg':t?.done?'12 cases collected':'Order pallet')
  const progress=byId('pickProgress')
  if(!progress.children.length)for(const l of orderLines)for(let i=0;i<l.quantity;i++){
    const el=document.createElement('i')
    el.title='Case '+(progress.children.length+1)
    progress.append(el)
  }
  for(const [i,el] of [...progress.children].entries())
    el.className=i<t?.count?'complete':i===t?.count?'due':''
  const gripping=s.palletGripped,release=gripping&&!s.load&&!s.pickup?.airborne&&!(s.supportedKg>4)
  const move=s.gateOpen&&!t?.ready
  const cue=s.powerLoss?'Power off':!s.tethered?'X  ·  Connect tether':s.gateOpen&&s.gateFraction<1?'Opening gates…':
    move?'Q  ·  Close gates to move':s.releaseActive?(s.releaseTravel===1?'Pedal down  ·  Grippers open':'Opening grippers…'):
    s.entryN?'Hold L to slide forks in':release?(s.groundSpeed>.025?'Hold L to release':'W  ·  Pull    Hold L  ·  Release'):
    t?.msg??(s.h>.19?'Lower to step off':'Tab  ·  Step off')
  write('pickCue',cue)
  panel.dataset.ready=t?.ready||t?.done?'yes':'no'
  byId('gateState').hidden=!s.gateOpen && !s.gateFraction
  write('gateState',s.gateOpen?(s.gateFraction===1?'Gates open':'Gates opening'):'Gates closing')
  write('pickGate',s.gateOpen?'Close':'Open')
  write('pickTether',s.tethered?'Tether on':'Tether off')
  write('pickLock',gripping?'Gripping':s.releaseActive?'Released':s.entryN?'Entering':'Ready')
  const collect=panel.querySelector('[data-picker=collect]')
  collect.hidden=!t
  collect.disabled=!t?.ready
  for(const [k,on] of [['gate',s.gateOpen],['release',s.releaseActive],['tether',s.tethered]])
    panel.querySelector('[data-picker='+k+']').setAttribute('aria-pressed',String(on))
}
