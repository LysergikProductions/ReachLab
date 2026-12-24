import {barSample, direct, resultant, separated} from './barLoad.js'
import {pickerStress} from './pickerStress.js'
import {stressField} from './strainField.js'
import {dockStress, tiltHold} from './dockStress.js'
// Reduced local crossbar field. This module never changes the truck,
// forecast or controls. The overlay and bar mesh colours share one sample.
let owner, field = null, revision = 0
export function activeStress(s) {
  return owner === s ? field : null
}
const palette = [0x3b77c5, 0x32bec5, 0x86d7a9, 0xffd16a, 0xfa8e4f, 0xef525c, 0xd33372]
export function stressColour(mpa) {
  const t = Math.min(6, Math.max(0, mpa / 50))
  const i = Math.min(5, Math.floor(t)), f = t-i, a = palette[i], b = palette[i+1]
  function mix(s) {
    return Math.round(((a >> s) & 255) * (1-f) + ((b >> s) & 255) * f) << s
  }
  return mix(16) | mix(8) | mix(0)
}

const swatch = mpa => '#' + stressColour(mpa).toString(16).padStart(6,'0')
const colourTable = Array.from({length:301}, (_,i)=>swatch(i))
const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8h20v4H2zM5 3v5m14-5v5M5 12v9m14-9v9M2 16h20"/><path d="M7.5 12h9" stroke-width="2.6"/></svg>'
const barRow = (name,id) => `
 <div class="strainLine"><strong>${name}</strong>
  <b id="${id}Peak"></b><span>Twist <b id="${id}Twist"></b></span>
 </div>
 <div class="strainBand" id="${id}Field"><i></i></div>`
export function wireStrain() {
  const $ = id=>document.getElementById(id)
  const button = document.createElement('button')
  button.id = 'strainToggle'
  button.type='button'
  button.title='Fork bar stress and tilt pressure · standard forks (R)'
  button.setAttribute('aria-label','Fork bar stress')
  button.setAttribute('aria-controls','strainPanel')
  button.setAttribute('aria-keyshortcuts','R')
  button.setAttribute('aria-expanded','false')
  button.innerHTML = icon + '<span>Stress</span>'
  $('massView').after(button)
  const panel = document.createElement('section')
  panel.id='strainPanel'
  panel.className='panel'
  panel.hidden=true
  panel.setAttribute('aria-label','Fork bar stress estimates')
  panel.innerHTML=`
   <div class="strainLine strainHead" title="Drag to move · Double-click to reset">
    <h2>Fork bar stress</h2><em>Estimate</em>
    <button id="strainClose" title="Hide stress (R)" aria-label="Hide stress">
     <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m4 4 10 10M4 14 14 4"/></svg>
    </button>
   </div>
   <div class="strainFigures">
    <div title="Left fork reaction">Left fork<b id="strainLeft"></b></div>
    <div title="Right fork reaction">Right fork<b id="strainRight"></b></div>
    <div id="holdDetails" title="Ideal static tilt cylinder pressure to hold this pose. Assumes a 76.2 mm bore."><span id="holdLabel">Tilt hold</span><b id="strainHold"></b></div>
   </div>
   <div id="strainBars" title="Move across a bar to probe either field. Click to pin the section, click again to release.">
    ${barRow('Upper','strainUpper')}${barRow('Lower','strainLower')}
   </div>
   <div class="strainLine strainLegend"><span>0</span><i></i><span>300+ MPa</span></div>
   <div id="strainRead" class="strainLine"></div>
   <div id="strainFlag" hidden></div>
   <details id="strainNotes"><summary>How this estimate works</summary>
    <p id="pickerEstimate" hidden>Each band shows bending stress from the heel to the tip of one 5500 fork. The calculation uses the measured load and centre of pressure, the weight of the tapered blade and a fixed root. Slope estimates the elastic change in angle at the tip. The larger of the two root moments appears above. Local clamp forces and stress concentrations are excluded.</p>
    <p id="barEstimate">Colours show peak von Mises stress across each of 33 bands, from the operator’s left to right. Hover to read a section or click to pin it. Twist is the spread of section angles.</p>
    <p id="reactionEstimate">Each fork reading combines deck pressure with direct contact on the attached blade. Arrows indicate the dominant direction. The bar colours use the signed vertical force, fore-and-aft force and moment about the heel. Side force counts in the reading but is outside the bar model. Direct contact and fractured forks use live inputs. Cargo weight stays separate.</p>
    <p>Drag the title to move the panel, or double-click it to reset.</p>
    <p id="reachEstimate">CarriageLab 02.1 elastic responses use 542 mm fork spacing here. The estimate combines the current force readouts and pressure centres with steel weight. Tilt hold assumes a 76.2 mm bore and zero return pressure.</p>
    <p id="dockEstimate" hidden>The 4250 uses separate 804 mm solid models for the two bars. The load estimate combines the measured fork forces and pressure centres with the weight of the steel. The model omits local stresses around the locking slots.</p>
    <p id="dockPressure" hidden>Tilt hold balances the weight of the mast, carriage, forks and supported cargo and direct blade reactions at the trunnions. Both cylinders share the load. The estimate assumes a 60 mm bore, 35 mm rod and zero opposing pressure. Rod pressure pulls the mast back. Cap pressure pushes it forward.</p>
    <p>The bars use a linear elastic estimate. Impact waves, permanent bar deformation and local weld stresses are outside this model. Never use these values for load limits or hydraulic adjustments.</p>
   </details>`
  $('bladeTools').after(panel)
  // Keep the plot movable so it can be pulled clear of the heel in
  // a close inspection. No layout reads are needed by the simulation.
  const head=panel.querySelector('.strainHead')
  let drag
  function resetPanel() {
    drag=null
    panel.style.removeProperty('--stressX')
    panel.style.removeProperty('--stressY')
  }
  head.ondblclick=resetPanel
  head.onpointerdown=e=>{
    if (e.button!==0 || e.target.closest('button')) return
    const r=panel.getBoundingClientRect()
    const matrix=new DOMMatrixReadOnly(getComputedStyle(panel).transform)
    const margin=12, stick=$('stick')
    drag={x:e.clientX,y:e.clientY,dx:matrix.e,dy:matrix.f,
      right:Math.max(0,(stick.hidden?$('telemetry'):stick).getBoundingClientRect().left-r.right-margin),
      bottom:Math.max(0,$('drive').getBoundingClientRect().top-r.bottom-margin)}
    head.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  head.onpointermove=e=>{
    if (!drag || !head.hasPointerCapture(e.pointerId)) return
    const x=Math.max(0,drag.dx+Math.min(drag.right,e.clientX-drag.x))
    const y=Math.max(0,drag.dy+Math.min(drag.bottom,e.clientY-drag.y))
    panel.style.setProperty('--stressX',x+'px')
    panel.style.setProperty('--stressY',y+'px')
  }
  head.onlostpointercapture=()=>{drag=null}
  window.addEventListener('resize',resetPanel)
  // Reset the offset if the panel switches camera or grows. The new
  // position then follows the cab steering disc and Blade tools again.
  $('strainNotes').ontoggle=resetPanel
  new MutationObserver(resetPanel).observe(document.body, {attributes:true,attributeFilter:['class']})
  for (const control of document.querySelectorAll('[data-cam],#bendView,#discToggle,#mouseDrive')) {
    control.addEventListener('click',resetPanel)
  }
  const replay=$('replayShade')
  let hover=-1, pin=-1, key='', last=-Infinity, current=null, supported
  function set(id,value) {
    const node=$(id)
    if (node.textContent!==value) node.textContent=value
  }
  function toggle(show) {
    if (show && !supported) return
    if (show && !$('inspector').hidden) $('dismissInspect').click()
    button.setAttribute('aria-expanded',String(show))
    button.classList.toggle('on',show)
    panel.hidden=!show
    key=''
    last=-Infinity
    if (!show) {
      resetPanel()
      pin=hover=-1
      $('strainNotes').open=false
    }
  }
  button.onclick=()=>toggle(panel.hidden)
  $('strainClose').onclick=()=>toggle(false)
  for (const id of ['massView','wheelView','batteryTab','dismissInspect']) {
    $(id).addEventListener('click',()=>{if(!panel.hidden)toggle(false)})
  }
  const bars=$('strainBars')
  const read=()=>{
    const j=pin>=0?pin:hover
    bars.classList.toggle('strainProbe',j>=0 && !!current)
    if (j<0 || !current) {
      set('strainRead',picker?'Bending stress · Heel to tip':'Peak von Mises · Hover to inspect')
      return
    }
    bars.style.setProperty('--probe',100*j/32+'%')
    const pos=Math.round((j-(picker?0:16))*(current.spanMM??864)/32)
    set('strainRead', (pin>=0?'◆ ':'')+(pos>0?'+':'')+pos+' mm  ·  '+Math.round(current.upper[j])+
      ' / '+Math.round(current.lower[j])+' MPa')
  }
  const pick=e=>{
    const rect=bars.getBoundingClientRect()
    return Math.max(0,Math.min(32,Math.round(32*(e.clientX-rect.x)/rect.width)))
  }
  bars.onpointermove=e=>{const j=pick(e);if(j!==hover){hover=j;read()}}
  bars.onpointerleave=()=>{hover=-1;read()}
  bars.onclick=e=>{pin=pin<0?pick(e):-1;read()}

  function paint(id,values,twist) {
    const bar=$(id+'Field')
    set(id+'Peak',values ? Math.round(Math.max(...values))+' MPa' : '—')
    set(id+'Twist',values ? twist.toFixed(2)+'°' : '—')
    bar.style.background=values?'linear-gradient(90deg,'+Array.from(values,v=>
       colourTable[Math.min(300,Math.round(v))]).join(',')+')':'#40505f'
  }
  // Keep direction in the label so the numeric field remains compact.
  function component(force,positive,negative) {
    return (Math.abs(force)/1000).toFixed(2)+' kN '+(force<0?negative:positive)
  }
  function showReaction(side,b) {
    const node=$('strain'+side)
    const x=b.contactFx||0, y=(b.contactFy||0)-b.force, z=b.contactFz||0
    const arrow=!direct(b) || resultant(b)<5 ? '' :
      Math.abs(x)>Math.max(Math.abs(y),Math.abs(z)) ? (x>0?' →':' ←') :
      Math.abs(y)>=Math.abs(z) ? (y>0?' ↑':' ↓') : (z>0?' heel':' tip')
    node.parentNode.firstChild.data=side+' fork'+arrow
    node.parentNode.title=picker ? 'Blade normal force from cargo' :
      [component(y,'up','down'),component(z,'towards heel','towards tip'),
       component(x,'right','left')].join(' · ')
    set('strain'+side,(resultant(b)*.001).toFixed(2)+' kN')
  }
  const loadKey=b=>[b.force.toFixed(0),b.at.toFixed(4),b.contactFx||0,b.contactFy||0,
    b.contactFz||0,b.contactMx||0,separated(b)?b.plastic.fracture.at:''].join('/')
  let dock,picker
  const reachTip=$('holdDetails').title
  return (s,gauges)=>{
    // Off costs one visibility check and, on truck changes, a button toggle.
    const allow=!s.flex.extended && !s.flex.clamp
    if(dock!==!!s.dock || picker!==!!s.picker){
      picker=!!s.picker
      $('pickerEstimate').hidden=!picker
      $('barEstimate').hidden=$('reactionEstimate').hidden=picker
      panel.querySelector('h2').textContent=picker?'Fork bending':'Fork bar stress'
      button.title=picker?'5500 fork bending stress (R)':'Fork bar stress and tilt pressure · standard forks (R)'
      for(const [i,line] of [...bars.querySelectorAll('.strainLine')].entries()){
        line.querySelector('strong').textContent=(picker?['Left','Right']:['Upper','Lower'])[i]
        line.querySelector('span').firstChild.data=picker?'Slope ':'Twist '
      }
      dock=!!s.dock
      $('reachEstimate').hidden=dock||picker
      $('dockEstimate').hidden=$('dockPressure').hidden=!dock
      $('holdDetails').title=picker?'Largest bending moment at a fork root':dock?'Ideal static hold pressure for two cylinders with 60 mm bores and 35 mm rods.':reachTip
      set('holdLabel',picker?'Root moment':'Tilt hold')
      last=-Infinity
      key=''
      pin=hover=-1
    }
    if (supported!==allow) {
      supported=allow
      button.hidden=!allow
      if (!allow) toggle(false)
    }
    if (panel.hidden || (replay && !replay.hidden) || document.body.classList.contains('clean')) {
      if (!owner) return false
      owner=current=field=null
      return true
    }
    const now=performance.now()
    const changed=owner!==s
    if (!changed && now-last<65) return false
    last=now
    const sample=picker?gauges:barSample(gauges,s)
    const {left:l,right:r}=sample.flex
    const contact=!picker && (direct(l)||direct(r))
    const blocked=picker&&(separated(s.flex.left)||separated(s.flex.right))?'Fork separated':
      s.tip?'Truck tipped':s.underForce>25 && !contact?'Support under forks':
      sample.backrestKg>5?'Backrest load bypasses forks':''
    const hold=dock&&!blocked?tiltHold(sample,s):null
    const next=[hold?.chamber,hold?.tiltMPa.toFixed(2),loadKey(l),loadKey(r),
        sample.shift.toFixed(4),sample.tilt.toFixed(2),blocked].join('|')
    if (!changed && next===key) return false
    key=next
    owner=s
    const result=blocked?null:picker?pickerStress(sample):dock?dockStress(sample,s,hold):stressField(sample,s.cfg.carriage)
    current=result
    field=current
    if (field) field.revision=++revision
    paint('strainUpper',current?.upper,current?.upperTwist)
    paint('strainLower',current?.lower,current?.lowerTwist)
    showReaction('Left',l)
    showReaction('Right',r)
    if(dock)set('holdLabel',hold?'Tilt · '+hold.chamber.toLowerCase():'Tilt hold')
    else if(!picker)set('holdLabel',current?.load.tiltMPa<0?'Tilt · reverse':'Tilt hold')
    set('strainHold',current ? picker?(current.root/1000).toFixed(2)+' kN·m':Math.abs(current.load.tiltMPa).toFixed(2)+' MPa' : '—')
    const notes=[]
    if(blocked)notes.push(blocked+' · estimate unavailable')
    else {
      if(contact)notes.push('Direct blade contact')
      if(contact && Math.max(Math.abs(l.contactFx||0),Math.abs(r.contactFx||0))>50)
        notes.push('Side force excluded from bar stress')
      if(current.unseated)notes.push('Guide may unload · fixed contact assumed')
      if(current.upperPeak>300||current.lowerPeak>300)notes.push('Elastic estimate above colour scale')
    }
    const flag=notes.join(' · ')
    $('strainFlag').hidden=!flag
    set('strainFlag',flag)
    read()
    return true
  }
}
