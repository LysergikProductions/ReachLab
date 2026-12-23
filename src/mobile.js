import { TouchHolds } from './touchInput.js'
import skin from './mobile.css'
import dialogs from './mobileDialogs.css'
import markup from './mobile.html'

const el = id => document.getElementById(id)
const text = (id, value) => {
  if (el(id).textContent !== value) el(id).textContent = value
}
const pressed = (id, on) => el(id).setAttribute('aria-pressed', String(!!on))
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
  el('touchTruck').prepend(document.querySelector('.brand svg').cloneNode(true))
  el('controls').insertAdjacentHTML('afterbegin', `
    <section id="touchHelp">
      <h3>Touch controls</h3>
      <p>Use your left thumb to steer and your right to drive. Hold a travel button to move. Release to coast, or hold Brake to stop. Tap the angle to centre the wheels. Fine slows travel, steering and lift. Turn it on while driving to coast down to the lower speed. Press the opposite direction for a light plug with Fine on or a full plug with Fine off. Keep holding to reverse.</p>
      <p>Drag the scene to look around. Pinch to zoom. Drag two fingers together to lean in the cab. Use the camera button for views and the truck number for Setup. Tap the speed or lift reading for instruments.</p>
      <p class="pickerHelp">Tap Wire in Order run to follow the aisle. Tap again for manual steering. Hold Raise until the prompt asks for the gates. Stop and open the gates to face the shelf. Tap Pick once per carton, twice per stop, then close the gates. Truck travels power unit first. Forks takes you to the next bay.</p>
      <p class="pickerHelp">If a light pallet slides away, hold the pedal with your left thumb and drive Forks with your right. Lift your thumb to grip the runner. To leave a pallet behind, set it down and hold the pedal while driving Truck until the runner clears.</p>
      <p class="tiltHelp">Forks drives towards the load. Truck moves the power unit first. Hold Shift or Tilt on the tool strip to position your forks. The 7500 also has Reach. Use Menu for levelling or drum controls.</p>
      <p>Stop and choose Menu → Exit cab to walk. Drag to look, hold Move or Back to walk, and use the side arrows to sidestep. Tap Board truck at a cab step. The keyboard guide follows below.</p>
    </section>`)
  el('bootHelp').textContent = 'Open the downloaded file in a WebGL 2 browser. Some file preview apps cannot run the simulator.'
}

// Own touch contacts on the canvas only. A second thumb on a travel button
// is never mistaken for a pinch. Positions for ray casts are canvas-local.
function wireGestures(view, blocked) {
  const canvas = view.el, points = new Map()
  let moved = false
  function distance() {
    const [a,b] = points.values()
    return Math.max(10, Math.hypot(a.x-b.x, a.y-b.y))
  }
  function listen(name, fn) {
    canvas.addEventListener(name, e => {
      if (e.pointerType === 'mouse') return
      e.stopImmediatePropagation()
      if (e.cancelable) e.preventDefault()
      fn(e)
    }, {capture:true, passive:false})
  }
  listen('pointerdown', e => {
    if (blocked() || points.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    moved = points.size > 0
    points.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY})
  })
  listen('pointermove', e => {
    const point = points.get(e.pointerId)
    if (!point || blocked()) return
    if (!moved && Math.hypot(e.clientX-point.ox, e.clientY-point.oy) < 4) return
    moved = true
    const dx = e.clientX-point.x, dy = e.clientY-point.y
    const before = points.size === 2 ? distance() : 0
    point.x = e.clientX
    point.y = e.clientY
    if (view.walker) view.walker.look(dx,dy)
    else if (before) {
      view.cabTurn.cancel()
      view.zoom = Math.max(.28, Math.min(3.4, view.zoom*before/distance()))
      if (view.mode === 'Cab' || view.detail >= 0) view.dragBy(dx/2,dy/2,true)
    } else view.dragBy(dx,dy)
    view.dirty = true
  })
  listen('pointerup', e => {
    if (!points.delete(e.pointerId) || moved || blocked() || view.walker) return
    const rect = canvas.getBoundingClientRect(), x=e.clientX-rect.left, y=e.clientY-rect.top
    if (view.monitor.hit(x,y)) view.monitor.cycle(true)
    else if (view.showCargoCog && view.detail<0 && ['Orbit','Overhead'].includes(view.mode))
      view.loadMarker.pick(view,x,y)
  })
  for (const name of ['pointercancel','lostpointercapture'])
    listen(name, e=>points.delete(e.pointerId))
  return () => points.clear()
}

const cues = [
  [/^W\s*·\s*Pull\s+Hold L\s*·\s*Release/, 'Truck to pull · Hold pedal to release'],
  [/Hold L\b/g, 'Hold pedal'],
  [/^S\s*·\s*Forks first/, 'Forks'], [/^W\s*·\s*Truck first/, 'Truck'],
  [/^↑\s+Raise/, 'Raise'], [/^↓\s+Lower/, 'Lower'], [/^Lift or L\s*·\s*/, 'Lift or '],
  [/^Tab\s*·\s*Step off/, 'Menu → Exit cab'], [/^[QEX]\s*·\s*/, ''],
  [/Raise gates/, 'Open gates'], [/Collect .*×2/, 'Tap Pick twice'], [/Collect .+/, 'Tap Pick'],
  [/W to withdraw/, 'Hold Truck to withdraw'], [/F to centre/, 'Tap Centre'],
  [/Release Space to lower/, 'Release Brake to lower'], [/Hold Space/, 'Hold Brake'],
  [/↓ to lower/, 'Hold Lower'], [/F8 to recover/, 'Menu / Recover'],
  [/with F8/, 'from the menu'], [/Click a load/, 'Tap a load'],
  [/Press P to resume first/, 'Tap Resume first'], [/P to resume/, 'Tap Resume'],
  [/Use F11 for fullscreen\./, 'Fullscreen unavailable in this browser.']
]
function touchCue(source) {
  return cues.reduce((s,[pattern,word])=>s.replace(pattern,word),source)
}

export function wireTouch({view, inspector, gauges, state, blocked, release, pedal, icon}) {
  const menu=el('touchMenu'), hud=el('touchHud')
  // Keep an external keyboard's L independent of the thumb on the pedal.
  const holds=new TouchHolds((code,down)=>code==='KeyL'?pedal(down):send(code,down))
  const clearGestures=wireGestures(view, blocked)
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
    clearGestures()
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
    if (section==='cargo') {
      if (el('dispatchPanel').hidden) el('dispatchButton').click()
      dispatchHint()
    }
    text('touchTitle',headings[section])
    text('touchExit',walker?'Board truck':'Exit cab')
    text('touchClock',el('clockButton').textContent)
    text('touchRate','Speed · '+el('rate').textContent)
    text('touchSound',el('mute').getAttribute('aria-pressed')==='true'?'Unmute':'Mute')
    text('touchAssist','Auto-centre · '+(sim.cfg.assist?'On':'Off'))
    text('touchTether',sim.tethered?'Disconnect tether':'Connect tether')
    text('touchGrip',el('gripAction').textContent)
    text('touchSeeLoad',el('loadToggleLabel').textContent)
    el('touchGrip').hidden=el('gripButton').hidden
    el('touchSeeLoad').hidden=view.mode!=='Blades' || el('seeLoad').disabled
    el('touchMonitor').hidden=view.mode!=='Cab'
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
      text('touchFine',walker?'Jog':'Fine')
      el('touchCamera').hidden=walking
      el('touchCentre').disabled=walking
      el('touchGate').title='Open or close both gates'
      el('touchMeters').setAttribute('aria-label',walker?'Warehouse map':'Speed, lift and instruments')
      for (const b of hud.querySelectorAll('[data-hold="KeyA"],[data-hold="KeyD"]'))
        b.setAttribute('aria-label',(walking?'Step ':'Steer ')+(b.dataset.hold==='KeyA'?'left':'right'))
    }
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
  return {clear,update}
}
