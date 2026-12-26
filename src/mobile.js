import { rackCaseAt } from './caseTap.js'
import { TouchLever, TouchHolds } from './touchInput.js'
import skin from './mobile.css'
import dialogs from './mobileDialogs.css'
import markup from './mobile.html'

const el = id => document.getElementById(id)
const text = (id, value) => {
  if (el(id).textContent !== value) el(id).textContent = value
}
function pressed(id,on) {
  const b=el(id), value=String(!!on)
  if (b.getAttribute('aria-pressed')!==value) b.setAttribute('aria-pressed',value)
}
const send = (code, down) => window.dispatchEvent(new KeyboardEvent(
  down ? 'keydown' : 'keyup', { code, key: code, bubbles:true, cancelable:true }
))
function tap(code) {
  send(code, true)
  send(code, false)
}

// Install before View measures the canvas and before the shared icon pass.
// No extra controls, stylesheet, event handlers or viewport edits on desktop.
export function mountTouch() {
  document.body.classList.add('rlTouch')
  document.title = document.title.replace(/· [0-9]+ TPS/, '· Touch')
  document.querySelector('meta[name=viewport]').content += ',viewport-fit=cover'
  const style = document.createElement('style')
  style.textContent = dialogs + '\n' + skin
  document.head.append(style)
  document.body.insertAdjacentHTML('beforeend', markup)
  el('wheelMount').append(el('disc'))
  el('disc').title='Turn in circles to steer'
  el('touchTruck').prepend(document.querySelector('.brand svg').cloneNode(true))
  el('controls').insertAdjacentHTML('afterbegin', `
    <section id="touchHelp">
      <h3>Touch controls</h3>
      <p>Turn the wheel on the left with your thumb. Tap Centre to straighten. Drag up or down on the right side of the scene or on the travel control. The first touch is neutral. Drag farther to go faster. Lift your thumb to coast. Pull past neutral to plug, and keep holding to reverse. Hold Brake to stop.</p>
      <p>Fine reduces travel and lift speeds. Menu → Use buttons switches to steering arrows and travel buttons. Drag in the centre of the scene to look around. Pinch to zoom. Drag two fingers together to lean in the cab. Tap the camera for views, the truck number for Setup or the speed for instruments.</p>
      <p class="pickerHelp">Tap Wire to follow the aisle. Tap again for manual steering. Hold Raise until the prompt asks for the gates. Stop and open the gates to face the shelf. Tap two cartons at the requested location, then close the gates. Up leads with the truck. Drag down to go forks first towards the next bay.</p>
      <p class="pickerHelp">If a light pallet slides away, hold the pedal with your left thumb and drag towards Forks with your right. Lift your thumb to grip the runner. To leave a pallet behind, set it down and hold the pedal while driving towards Truck until the runner clears.</p>
      <p class="tiltHelp">Drag up to go forks first, down to go truck first. Hold Shift or Tilt on the tool strip to position your forks. The 7500 also has Reach. Use Menu for levelling or drum controls.</p>
      <p>Stop and choose Menu → Exit cab to walk. Drag to look, hold Move or Back to walk, and use the side arrows to sidestep. Tap Board truck at a cab step. The keyboard guide follows below.</p>
    </section>`)
  el('bootHelp').textContent = 'Use a browser with WebGL 2. Some in-app previews cannot run the simulator.'
}

// A tap never drives. Each contact keeps its original job until release.
// A two-finger camera gesture may straddle the travel boundary. Once the
// lever has moved, another thumb can look around without stealing it.
function wireGestures(view, blocked, canDrive, takeTravel, pick) {
  const canvas = view.el, rail = el('travelRail')
  const points = new Map(), lever = new TouchLever()
  const buttons = () => document.body.classList.contains('rlButtons')
  function paint() {
    rail.classList.toggle('driving', lever.on)
    rail.style.setProperty('--lever', String(lever.pos))
    text('leverThumb', lever.on ? Math.round(Math.abs(lever.command) * 100) + '%' : 'Drag')
  }
  function cancelTravel() {
    if (lever.on) {
      lever.clear()
      paint()
    }
    for (const p of points.values()) p.drive = false
  }
  function clear() {
    points.clear()
    cancelTravel()
  }
  function distance() {
    const [a,b] = points.values()
    return Math.max(10, Math.hypot(a.x-b.x, a.y-b.y))
  }
  function listen(name, fn) {
    for (const surface of [canvas,rail]) surface.addEventListener(name, e => {
      if (e.pointerType==='mouse' && e.button>0) return
      e.stopImmediatePropagation()
      if (e.cancelable) e.preventDefault()
      fn(e, surface===rail)
    }, {capture:true, passive:false})
  }
  listen('pointerdown', (e, onRail) => {
    if (blocked() || points.size>=2) return
    const drive = !buttons() && !lever.on && !points.size && canDrive() &&
      (onRail || (view.detail<0 && e.clientX>=innerWidth*.60))
    if (onRail && !drive) return
    e.currentTarget.setPointerCapture(e.pointerId)
    for (const p of points.values()) {
      p.drive=false
      p.moved=true
    }
    points.set(e.pointerId, {x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,
      drive, onRail, moved:points.size>0})
  })
  listen('pointermove', e => {
    const id=e.pointerId
    if (blocked()) return clear()
    if (lever.id===id) {
      if (!canDrive()) return cancelTravel()
      lever.move(id,e.clientY)
      paint()
      return
    }
    const p=points.get(id)
    if (!p) return
    const dx=e.clientX-p.x, dy=e.clientY-p.y
    if (!p.moved) {
      if (Math.hypot(dx,dy)<8) return
      p.moved=true
      if (p.drive && canDrive() && (p.onRail || Math.abs(dy)>=Math.abs(dx))) {
        points.delete(id)
        takeTravel()
        lever.grab(id,p.oy,Math.min(innerWidth,innerHeight))
        lever.move(id,e.clientY)
        paint()
        return
      }
    }
    if (p.onRail) return
    const before=points.size===2 ? distance() : 0
    p.x=e.clientX
    p.y=e.clientY
    if (view.walker) view.walker.look(dx,dy)
    else if (before) {
      view.cabTurn.cancel()
      view.releaseOrbit()
      view.zoom=Math.max(.28, Math.min(3.4, view.zoom*before/distance()))
      if (view.mode==='Cab' || view.detail>=0) view.dragBy(dx/2,dy/2,true)
    } else view.dragBy(dx,dy)
    view.dirty=true
  })
  function finish(e) {
    const p=points.get(e.pointerId)
    points.delete(e.pointerId)
    if (lever.id===e.pointerId) {
      lever.release(e.pointerId)
      paint()
    }
    if (!p || p.moved || p.onRail || e.type!=='pointerup' || blocked() || view.walker ||
        Math.hypot(e.clientX-p.ox,e.clientY-p.oy)>=8) return
    const rect=canvas.getBoundingClientRect(), x=p.ox-rect.left, y=p.oy-rect.top
    if (view.monitor.hit(x,y)) return view.monitor.cycle(true)
    if (view.current?.picker && view.current.cfg.spawn==='order') {
      const id=rackCaseAt(view,p.ox,p.oy)
      if (id!=null) return pick(id)
    }
    if (view.showCargoCog && view.detail<0 && ['Orbit','Overhead'].includes(view.mode))
      view.loadMarker.pick(view,x,y)
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) listen(name,finish)
  // Touch double taps are two possible picks. Reset view lives in Camera.
  canvas.addEventListener('dblclick',e=>e.stopImmediatePropagation(),true)
  return {lever, clear, cancelTravel}
}

const cues = [
  [/^W\s*·\s*Pull\s+Hold L\s*·\s*Release/, 'Truck to pull · Hold pedal to release'],
  [/Hold L\b/g, 'Hold pedal'],
  [/^S\s*·\s*Forks first/, 'Forks'], [/^W\s*·\s*Truck first/, 'Truck'],
  [/^↑\s+Raise/, 'Raise'], [/^↓\s+Lower/, 'Lower'], [/^Lift or L\s*·\s*/, 'Lift or '],
  [/^Tab\s*·\s*Step off/, 'Menu → Exit cab'], [/^[QEX]\s*·\s*/, ''],
  [/Raise gates/, 'Open gates'], [/Collect .*×2/, 'Tap 2 boxes'], [/Collect .+/, 'Tap 1 box'],
  [/W to withdraw/, 'Drive truck first to withdraw'], [/F to centre/, 'Tap Centre'],
  [/Release Space to lower/, 'Release Brake to lower'], [/Hold Space/, 'Hold Brake'],
  [/↓ to lower/, 'Hold Lower'], [/F8 to recover/, 'Menu / Recover'],
  [/with F8/, 'from the menu'], [/Click a load/, 'Tap a load'],
  [/Press P to resume first/, 'Tap Resume first'], [/P to resume/, 'Tap Resume'],
  [/Use F11 for fullscreen\./, 'Fullscreen unavailable in this browser.']
]
function touchCue(source) {
  return cues.reduce((s,[pattern,word])=>s.replace(pattern,word),source)
}

export function wireTouch({view, inspector, gauges, state, blocked, release, pedal, icon, pick, showGraphs, cancelWheel, canDrive, takeTravel}) {
  const menu=el('touchMenu'), hud=el('touchHud')
  // Keep an external keyboard's L independent of the thumb on the pedal.
  const holds=new TouchHolds((code,down)=>code==='KeyL'?pedal(down):send(code,down))
  const gestures=wireGestures(view, blocked, canDrive, takeTravel, pick)
  function toggleLayout() {
    clear()
    const buttons=document.body.classList.toggle('rlButtons')
    el('disc').hidden=buttons
    text('touchLayout',buttons?'Use wheel':'Use buttons')
    view.resize()
    view.dirty=true
  }
  let fine=false, truck=null, walking=false
  function precision(on) {
    if (fine === on) return
    fine=on
    send('ShiftLeft',on)
    pressed('touchFine',on)
  }
  function clear() {
    holds.clear()
    precision(false)
    gestures.clear()
    cancelWheel()
  }
  for (const evt of ['blur','pagehide','orientationchange','resize'])
    window.addEventListener(evt,clear)
  document.addEventListener('visibilitychange',clear)
  hud.addEventListener('contextmenu',e=>e.preventDefault())
  hud.addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-hold]')
    if (!b || e.button!==0 || blocked()) return
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    holds.press(e.pointerId,b.dataset.hold,b)
  })
  for (const evt of ['pointerup','lostpointercapture','pointercancel'])
    hud.addEventListener(evt,e=>holds.release(e.pointerId))
  el('touchFine').onclick=()=>{ if (!blocked()) precision(!fine) }

  // Use the live instruments and their existing formatters, without a
  // permanent telemetry column covering the truck on a narrow display.
  // The same notices also appear outside the order banner, e.g. after
  // releasing a pallet. Translate keyboard hints only on the touch HUD.
  new MutationObserver(()=>text('toast',touchCue(el('toast').textContent)))
    .observe(el('toast'), {childList:true})
  el('touchReadings').append(el('telemetry'))
  el('touchCargo').append(el('dispatch'))
  // Keep the manifest open when a swipe starts in the sheet margin.
  menu.addEventListener('pointerdown',e=>{
    if (!el('touchCargo').hidden) e.stopPropagation()
  })
  el('dispatchPanel').addEventListener('click', e=>{
    const tile=e.target.closest('#dispatchMap [title],#chepLevels [title]')
    if (tile) text('dispatchUnit',tile.title)
    else if (e.target.closest('#dispatchDocks')) dispatchHint()
  })
  function dispatchHint(){
    if (!el('dispatchKinds').hidden) text('dispatchUnit','Tap a pallet for its weight')
  }
  el('touchInspector').append(el('inspector'))
  el('touchFull').hidden = !document.fullscreenEnabled || !document.documentElement.requestFullscreen
  el('touchTurn').onchange=e=>{
    if (el('autoLookQuick').checked!==e.target.checked) el('autoLookQuick').click()
  }
  el('touchFov').oninput=e=>{
    el('fovQuick').value=e.target.value
    el('fovQuick').dispatchEvent(new Event('input'))
    text('touchFovValue',view.cabFov+'°')
  }
  const headings={camera:'Camera',menu:'Menu',instruments:'Instruments',cargo:'Trailers'}
  function sheet(section) {
    if (!menu.open) {
      clear()
      release()
      if (el('fleetMap').classList.contains('fullPlan')) el('planClose').click()
    }
    const {sim,walker}=state()
    if (walker && section==='instruments') return el('planToggle').click()
    for (const panel of menu.querySelectorAll('[data-section]'))
      panel.hidden=panel.dataset.section!==section
    if (section==='instruments') showGraphs()
    if (section==='cargo') {
      if (el('dispatchPanel').hidden) el('dispatchButton').click()
      dispatchHint()
    }
    if (section==='menu') text('touchTip',walker?'Hold Move or Back to walk. Drag the scene to look around.':
      document.body.classList.contains('rlButtons')?'Hold an arrow and a travel button together.':
      'Turn the wheel on the left. Drag up or down anywhere on the right side of the scene to drive. Lift your thumb to coast.')
    text('touchTitle',headings[section])
    text('touchExit',walker?'Board truck':'Exit cab')
    text('touchClock',el('clockButton').textContent)
    text('touchRate','Speed · '+el('rate').textContent)
    text('touchSound',el('mute').getAttribute('aria-pressed')==='true'?'Unmute':'Mute')
    text('touchAssist','Auto-centre · '+(sim.cfg.assist?'On':'Off'))
    text('touchTether',sim.tethered?'Disconnect tether':'Connect tether')
    text('touchGrip',el('gripAction').textContent)
    text('touchSeeLoad',el('loadToggleLabel').textContent)
    el('touchSeeLoad').setAttribute('aria-pressed',el('seeLoad').getAttribute('aria-pressed'))
    el('touchGrip').hidden=el('gripButton').hidden
    el('touchSeeLoad').hidden=view.mode!=='Blades' || el('seeLoad').disabled
    el('touchMonitor').hidden=view.mode!=='Cab'
    el('touchLights').hidden=!view.hd || !sim.dock || !!walker
    text('touchLights','Work lights · '+(view.workLights?'On':'Off'))
    pressed('touchLights',!!view.workLights)
    el('touchStep').hidden=el('step').hidden
    el('touchTurn').checked=view.autoLook
    el('touchFov').value=view.cabFov
    text('touchFovValue',view.cabFov+'°')
    pressed('touchCog',view.mark)
    pressed('touchLoadCog',view.showCargoCog)
    for (const b of menu.querySelectorAll('[data-view]'))
      b.setAttribute('aria-pressed',String(view.mode===b.dataset.view))
    if (!menu.open) menu.showModal()
    menu.querySelector('.body').scrollTop=0
  }
  menu.addEventListener('close',()=>{
    if (!el('dispatchPanel').hidden) el('dispatchButton').click()
    if (inspector.mode) inspector.open('')
    for (const tab of menu.querySelectorAll('[data-reading]')) tab.setAttribute('aria-pressed','false')
    view.dirty=true
  })
  function activate(e) {
    const b=e.target.closest('button')
    if (!b || b.disabled) return
    const {click,sheet:page,view:camera,pick,tap:code,action,reading}=b.dataset
    if (page) return sheet(page)
    if (reading) {
      inspector.open(inspector.mode===reading?'':reading)
      for (const tab of menu.querySelectorAll('[data-reading]'))
        tab.setAttribute('aria-pressed',String(inspector.mode===tab.dataset.reading))
      if (inspector.mode) {
        inspector.update(state().sim,gauges())
        el('touchInspector').querySelector('.inspectBody').scrollLeft=0
        b.parentNode.scrollIntoView({block:'start'})
      }
      return
    }
    if (!(click||camera||pick||code||action)) return
    if (menu.open) menu.close()
    if (camera) document.querySelector('#cameras [data-cam="'+camera+'"]').click()
    if (click) {
      if (['pause','setup','help','changeCab','reset','recover','planToggle'].includes(click)) clear()
      el(click).click()
    }
    if (code) tap(code)
    if (pick) {
      const original=document.querySelector('#pickPanel [data-picker="'+pick+'"]')
      if (original) original.click()
      else if (pick==='opposite') tap('ArrowLeft')
    }
    if (action==='turn') {
      if (view.mode!=='Cab') tap('Digit1')
      tap('End')
    }
    if (action==='resetView') {
      view.cabTurn.cancel()
      view.sight.reset()
      view.reset()
    }
  }
  hud.addEventListener('click',activate)
  menu.addEventListener('click',activate)
  el('touchInspector').addEventListener('click',()=>{
    if (inspector.mode) inspector.update(state().sim,gauges())
  })

  function update() {
    const {sim:s, walker, paused} = state()
    if (s!==truck || !!walker!==walking) {
      clear()
      truck=s
      walking=!!walker
      document.body.classList.toggle('rlDock',s.dock)
      text('touchModel',walker?'Walk':s.cfg.truck)
      text('touchForward',walker?'Move':s.picker?'Truck':'Forks')
      text('touchReverse',walker?'Back':s.picker?'Forks':'Truck')
      text('driveUp',s.picker?'Truck':'Forks')
      text('driveDown',s.picker?'Forks':'Truck')
      text('touchFine',walker?'Jog':'Fine')
      el('touchCamera').hidden=walking
      el('touchCentre').disabled=walking
      el('touchGate').title='Open or close both gates'
      el('touchMeters').setAttribute('aria-label',walker?'Warehouse map':'Speed, lift and instruments')
      for (const b of hud.querySelectorAll('[data-hold="KeyA"],[data-hold="KeyD"]'))
        b.setAttribute('aria-label',(walking?'Step ':'Steer ')+(b.dataset.hold==='KeyA'?'left':'right'))
    }
    const locked = !walking && (paused || !canDrive())
    if (gestures.lever.on && locked) gestures.cancelTravel()
    el('travelRail').classList.toggle('blocked',locked)
    if (!gestures.lever.on) text('leverThumb',locked?'Locked':'Drag')
    const pause=el('touchPause')
    if (pause.dataset.state!==String(paused)) {
      pause.dataset.state=String(paused)
      pause.innerHTML=icon(paused?'play':'pause')
      pause.setAttribute('aria-label',paused?'Resume':'Pause')
    }
    text('touchGear',walker?'↗':el('direction').textContent)
    text('touchSpeed',walker?(walker.speed*3.6).toFixed(1):el('speed').textContent)
    text('touchLift',walker?'Map':el('lift').textContent)
    text('touchAngle',walker?'Walk':Math.round(s.steer*180/Math.PI)+'°')
    text('touchWeight',walker?'':el('kg').textContent)
    text('touchState',walker?el('baysRange').textContent:el('status').textContent.trim())
    const status=walker?'':el('status').className
    if (el('touchState').className!==status) el('touchState').className=status
    text('touchBattery',walker?'':Math.round(s.pack.charge)+'%')
    const order=el('touchOrder')
    order.hidden=walking || !s.picker || view.detail>=0
    if (!walking && s.picker) {
      const run=s.cfg.spawn==='order'
      text('touchOrderInfo',run?el('pickCount').textContent+'   '+el('pickSKU').textContent:s.palletGripped?'Gripping pallet':s.releaseActive?'Released':s.tethered?'Tether on':'Tether off')
      text('touchCue',touchCue(el('pickCue').textContent))
      el('touchGates').hidden=el('gateState').hidden
      text('touchGates',el('gateState').textContent)
      text('touchGate',s.gateOpen?'Close gates':'Open gates')
      el('touchPick').hidden=!run
      el('touchPick').disabled=document.querySelector('[data-picker=collect]').disabled
      const g=s.guidance
      text('touchWire',g.mode==='off'?'Wire':g.mode==='search'?'Seek':g.mode==='acquiring'?'Align':
        g.mode==='lost'?'Lost':g.slow||g.end?'Slow':'Locked')
      pressed('touchWire',g.mode!=='off')
      pressed('touchRelease',s.releaseHeld)
    }
    else text('touchCue','')
    const alert=!walker && !el('advisory').hidden
    const hint=!walker && !el('hint').hidden
    const msg=paused?'Paused · Tap Resume':alert?el('alertTitle').textContent:
      hint?el('hint').textContent:!el('runNotice').hidden?el('runNotice').textContent:''
    el('touchWarning').hidden=!msg
    if (msg) text('touchWarning',touchCue(msg))
    if (walking) text('touchBoard',el('boardPrompt').hidden?'Board truck':'Board '+el('boardId').textContent.split(' ')[0])
  }
  return {clear,update,toggleLayout,lever:gestures.lever,cancelTravel:gestures.cancelTravel}
}
