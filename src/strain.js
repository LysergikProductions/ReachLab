import {barSample, direct, resultant, separated} from './barLoad.js'
import {bladeStress} from './pickerStress.js'
import {stressField} from './strainField.js'
import {dockStress, tiltHold} from './dockStress.js'
// All instruments and their meshes use the same sample. Bars run across
// the carriage, blades from heel to tip and shanks from heel to top.
let owner, field = null, blades = null, revision = 0
export function activeStress(s) {
  return owner === s ? field : null
}
export function activeBladeStress(s) {
  return owner === s ? blades : null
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
const barRow = (name,id,measure='Twist') => `
 <div class="strainLine"><strong>${name}</strong>
  <b id="${id}Peak"></b><span>${measure} <b id="${id}Twist"></b></span>
 </div>
 <div class="strainBand" id="${id}Field"><i></i></div>`
const shankRow = side => `
 <div class="shankRow"><strong>${side}</strong>
  <div class="strainBand" id="strainShank${side}Field"><i></i></div>
  <b id="strainShank${side}Peak"></b>
 </div>`
const hookedTitle='Blade, shank and bar stress with tilt pressure · standard forks (R)'
export function wireStrain() {
  const $ = id=>document.getElementById(id)
  const button = document.createElement('button')
  button.id = 'strainToggle'
  button.type='button'
  button.title=hookedTitle
  button.setAttribute('aria-label','Fork stress')
  button.setAttribute('aria-controls','strainPanel')
  button.setAttribute('aria-keyshortcuts','R')
  button.setAttribute('aria-expanded','false')
  button.innerHTML = icon + '<span>Stress</span>'
  $('massView').after(button)
  const panel = document.createElement('section')
  panel.id='strainPanel'
  panel.className='panel'
  panel.hidden=true
  panel.setAttribute('aria-label','Fork stress estimates')
  panel.innerHTML=`
   <div class="strainLine strainHead" title="Drag to move · Double-click to reset">
    <h2>Fork bending</h2><em>Estimate</em>
    <span id="strainQuickRead" aria-hidden="true"></span>
    <button id="strainClose" title="Hide stress (R)" aria-label="Hide stress">
     <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m4 4 10 10M4 14 14 4"/></svg>
    </button>
   </div>
   <div class="strainFigures">
    <div title="Left fork reaction">Left fork<b id="strainLeft"></b></div>
    <div title="Right fork reaction">Right fork<b id="strainRight"></b></div>
    <div title="Larger of the two absolute bending moments at the heel">Root moment<b id="strainRoot"></b></div>
   </div>
   <div id="strainBlades" class="strainGroup" title="Bending stress from heel to tip. Click to pin a section.">
    ${barRow('Left','strainBladeLeft','Slope')}${barRow('Right','strainBladeRight','Slope')}
   </div>
   <div id="strainShanks" class="strainGroup" title="Peak von Mises stress up each shank. Click to pin a height.">
    <div class="strainLine"><strong>Vertical shanks</strong><span>Heel → top</span></div>
    ${shankRow('Left')}${shankRow('Right')}
   </div>
   <div id="holdDetails" class="strainLine" title="Ideal static tilt cylinder pressure to hold this pose. Assumes a 76.2 mm bore.">
    <strong>Fork bars</strong><span id="holdLabel">Tilt hold</span><b id="strainHold"></b>
   </div>
   <div id="strainBars" class="strainGroup" title="Peak von Mises stress from left to right. Click to pin a section.">
    ${barRow('Upper','strainUpper')}${barRow('Lower','strainLower')}
   </div>
   <div class="strainLine strainLegend"><span>0</span><i></i><span>300+ MPa</span></div>
   <div id="strainRead" class="strainLine"></div>
   <div id="strainFlag" hidden></div>
   <details id="strainNotes"><summary>How this estimate works</summary>
    <p>The left and right bands show estimated bending stress from heel to tip. Each uses the blade’s taper and weight, deck pressure and direct contact forces. Upward support opposes a downward load. Slope is the elastic change in tip angle. The larger root moment appears above.</p>
    <p id="shankEstimate">The shank bands run from the heel to the top of each upright. Each colour shows the estimated peak von Mises stress across that section from bending, axial load and shear. The model assumes seated hooks and excludes local stresses in the hooks and welds.</p>
    <p id="barEstimate">The upper and lower bands show peak von Mises stress across each carriage bar from the operator’s left to right. Twist is the spread of section angles. The bar model includes vertical and fore-and-aft forces and heel moments.</p>
    <p>Each fork reading combines deck pressure and direct contact on the attached blade. The arrow shows the dominant direction. Side force counts in this reading but is excluded from stress. Direct contact and fractured forks use live inputs. Cargo weight stays separate.</p>
    <p>Hover to compare both readings at a section. Click to pin it and click again to release.</p>
    <p>Drag the title to move the panel, or double-click it to reset.</p>
    <p id="reachEstimate">CarriageLab 02.1 elastic responses use 542 mm fork spacing here. The estimate combines the current force readouts and pressure centres with steel weight. Tilt hold assumes a 76.2 mm bore and zero return pressure.</p>
    <p id="dockEstimate" hidden>The 4250 uses separate 804 mm solid models for the two bars. The load estimate combines the measured fork forces and pressure centres with the weight of the steel. The model omits local stresses around the locking slots.</p>
    <p id="dockPressure" hidden>Tilt hold balances the weight of the mast, carriage, forks and supported cargo and direct blade reactions at the trunnions. Both cylinders share the load. The estimate assumes a 60 mm bore, 35 mm rod and zero opposing pressure. Rod pressure pulls the mast back. Cap pressure pushes it forward.</p>
    <p>These elastic estimates exclude impact waves, stress concentrations and local clamp forces. Never use these values for load limits or hydraulic adjustments.</p>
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
  let hover, pin, key='', last=-Infinity, supported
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
      pin=hover=null
      $('strainNotes').open=false
    }
  }
  button.onclick=()=>toggle(panel.hidden)
  $('strainClose').onclick=()=>toggle(false)
  for (const id of ['massView','wheelView','batteryTab','dismissInspect']) {
    $(id).addEventListener('click',()=>{if(!panel.hidden)toggle(false)})
  }
  const bars=$('strainBars'), forks=$('strainBlades'), shanks=$('strainShanks')
  const groups=[forks,shanks,bars]
  const read=()=>{
    const probe=pin||hover
    const current=probe?.node===forks?blades:probe?.node===shanks?blades?.shanks:field
    for(const group of groups)group.classList.toggle('strainProbe',!!current && probe?.node===group)
    if (!probe || !current) {
      set('strainRead',picker?'Bending stress · Heel to tip':'Hover a band · Click to pin')
      return
    }
    const {node,j}=probe
    node.style.setProperty('--probe',100*j/32+'%')
    const pos=Math.round((j-(node===bars?16:0))*(current.spanMM??864)/32)
    const label=node===bars?'U/L ':node===shanks?'L/R ↑':'L/R '
    const reading=(pin?'◆ ':'')+label+(pos>0 && node===bars?'+':'')+pos+
      ' mm · '+Math.round(current.upper[j])+' / '+Math.round(current.lower[j])+' MPa'
    set('strainRead',reading)
    set('strainQuickRead',reading)
  }
  for(const node of groups){
    const band=node.querySelector('.strainBand')
    const pick=e=>{
      const rect=band.getBoundingClientRect()
      return {node,j:Math.max(0,Math.min(32,Math.round(32*(e.clientX-rect.x)/rect.width)))}
    }
    node.onpointermove=e=>{
      const next=pick(e)
      if(hover?.node!==node || next.j!==hover.j){hover=next;read()}
    }
    node.onpointerleave=()=>{hover=null;read()}
    node.onclick=e=>{pin=pin?.node===node?null:pick(e);read()}
  }

  function paint(id,values,twist) {
    const bar=$(id+'Field')
    set(id+'Peak',values ? Math.round(Math.max(...values))+' MPa' : '—')
    if($(id+'Twist'))set(id+'Twist',values ? twist.toFixed(2)+'°' : '—')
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
    node.parentNode.title=
      [component(y,'up','down'),component(z,'towards heel','towards tip'),
       component(x,'right','left')].join(' · ')
    set('strain'+side,(resultant(b)*.001).toFixed(2)+' kN')
  }
  const loadKey=b=>[b.force.toFixed(0),b.at.toFixed(4),b.contactFx||0,b.contactFy||0,
    b.contactFz||0,b.contactMx||0,separated(b)?b.plastic.fracture.at:'',
    b.contactLoads?.map(c=>[c.u,c.fy,c.mx].join(',')).join(';')].join('/')
  let dock,picker
  const reachTip=$('holdDetails').title
  return (s,gauges)=>{
    // Off costs one visibility check and, on truck changes, a button toggle.
    const allow=!s.flex.extended && !s.flex.clamp
    if(dock!==!!s.dock || picker!==!!s.picker){
      picker=!!s.picker
      bars.hidden=$('holdDetails').hidden=$('barEstimate').hidden=picker
      shanks.hidden=$('shankEstimate').hidden=picker
      button.title=picker?'5500 fork bending stress (R)':hookedTitle
      dock=!!s.dock
      $('reachEstimate').hidden=dock||picker
      $('dockEstimate').hidden=$('dockPressure').hidden=!dock
      $('holdDetails').title=dock?'Ideal static hold pressure for two cylinders with 60 mm bores and 35 mm rods.':reachTip
      set('holdLabel','Tilt hold')
      last=-Infinity
      key=''
      pin=hover=null
    }
    if (supported!==allow) {
      supported=allow
      button.hidden=!allow
      if (!allow) toggle(false)
    }
    if (panel.hidden || (replay && !replay.hidden) || document.body.classList.contains('clean')) {
      if (!owner) return false
      owner=blades=field=null
      return true
    }
    const now=performance.now()
    const changed=owner!==s
    if (!changed && now-last<65) return false
    last=now
    const sample=barSample(gauges,s)
    const {left:l,right:r}=sample.flex
    const contact=direct(l)||direct(r)
    const blocked=s.tip?'Truck tipped':s.underForce>25 && !contact?'Unresolved support':
      sample.backrestKg>5?'Backrest load bypasses forks':''
    const hold=dock&&!blocked?tiltHold(sample,s):null
    const next=[hold?.chamber,hold?.tiltMPa.toFixed(2),loadKey(l),loadKey(r),
        sample.shift.toFixed(4),sample.tilt.toFixed(2),blocked].join('|')
    if (!changed && next===key) return false
    key=next
    owner=s
    blades=blocked?null:bladeStress(sample,s)
    field=blocked||picker?null:dock?dockStress(sample,s,hold):stressField(sample,s.cfg.carriage)
    if (field) field.revision=++revision
    paint('strainBladeLeft',blades?.upper,blades?.upperTwist)
    paint('strainBladeRight',blades?.lower,blades?.lowerTwist)
    set('strainRoot',blades?(blades.root/1000).toFixed(2)+' kN·m':'—')
    if(!picker){
      paint('strainShankLeft',blades?.shanks?.upper)
      paint('strainShankRight',blades?.shanks?.lower)
      paint('strainUpper',field?.upper,field?.upperTwist)
      paint('strainLower',field?.lower,field?.lowerTwist)
      if(dock)set('holdLabel',hold?'Tilt · '+hold.chamber.toLowerCase():'Tilt hold')
      else set('holdLabel',field?.load.tiltMPa<0?'Tilt · reverse':'Tilt hold')
      set('strainHold',field?Math.abs(field.load.tiltMPa).toFixed(2)+' MPa':'—')
    }
    showReaction('Left',l)
    showReaction('Right',r)
    const notes=[]
    if(blocked)notes.push(blocked+' · estimate unavailable')
    else {
      if(contact)notes.push('Direct blade contact')
      if(contact && Math.max(Math.abs(l.contactFx||0),Math.abs(r.contactFx||0))>50)
        notes.push('Side force excluded from stress')
      if(separated(l)||separated(r))notes.push('Attached sections only')
      if(field?.unseated)notes.push('Guide may unload · fixed contact assumed')
      if(field?.upperPeak>300 || field?.lowerPeak>300 || Math.max(...blades.upper,...blades.lower)>300 ||
          (blades.shanks && Math.max(...blades.shanks.upper,...blades.shanks.lower)>300))
        notes.push('Elastic estimate above colour scale')
    }
    const flag=notes.join(' · ')
    $('strainFlag').hidden=!flag
    set('strainFlag',flag)
    read()
    return true
  }
}
