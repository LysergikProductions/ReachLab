import { orderStatus, orderLines } from './picker.js'
const byId=k=>document.getElementById(k)
const write=(k,text)=>{const e=byId(k);if(e.textContent!==text)e.textContent=text}
let last
export function pickerPanel(s){
  if(!s.picker)return
  const t=orderStatus(s), line=t?.target
  const key=[line?.uid,t?.count,t?.msg,s.gateOpen,s.tethered,s.palletLocked,s.gateFraction<1,
    !!s.load,!!s.pickup?.airborne,s.supportedKg>4,s.h.toFixed(2),s.powerLoss,s.gateFraction===0].join('|')
  if(key===last)return
  last=key
  const panel=byId('pickPanel')
  write('pickTitle',t?'Aisle A  /  Order 01':'Operator platform')
  write('pickCount',t?((t.count??0)+' / 6'):(s.h+.114).toFixed(2)+' m')
  byId('pickTask').hidden=!t
  write('pickSKU',line?line.bin+'   '+line.sku+'  ·  '+line.kg+' kg':t?.done?'Six cases collected':'Order pallet')
  const progress=byId('pickProgress')
  if(!progress.children.length)for(const l of orderLines){
    const el=document.createElement('i')
    el.title=l.bin+' · '+l.sku+' · '+l.kg+' kg'
    progress.append(el)
  }
  for(const [i,el] of [...progress.children].entries())
    el.className=i<t?.count?'complete':i===t?.count?'due':''
  const locked=s.palletLocked,release=locked&&!s.load&&!s.pickup?.airborne&&!(s.supportedKg>4)
  const move=s.gateOpen&&!t?.ready
  const cue=s.powerLoss?'Power off':!s.tethered?'X  ·  Connect tether':s.gateOpen&&s.gateFraction<1?'Opening gates…':
    move?'Q  ·  Close gates to move':release?'Lift or L  ·  Release pallet':
    t?.msg??(s.h>.19?'Lower to step off':'Tab  ·  Step off')
  write('pickCue',cue)
  panel.dataset.ready=t?.ready||t?.done?'yes':'no'
  write('pickGate',s.gateOpen?'Close':'Open')
  write('pickTether',s.tethered?'Tether on':'Tether off')
  write('pickLock',locked?'Locked':s.releasedUID?'Released':'Clamp open')
  const collect=panel.querySelector('[data-picker=collect]')
  collect.hidden=!t
  collect.disabled=!t?.ready
  for(const [k,on] of [['gate',s.gateOpen],['release',locked],['tether',s.tethered]])
    panel.querySelector('[data-picker='+k+']').setAttribute('aria-pressed',String(on))
}
