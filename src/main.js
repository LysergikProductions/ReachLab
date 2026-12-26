import { warmShaders, waitForGPU } from './hdWarmup.js'
import { beaconOutput } from './pickerBeacon.js'
import { touchDevice } from './touchInput.js'
import { mountTouch, wireTouch } from './mobile.js'
import { wireSupport } from './donate.js'
import {pickerSwitch,collectCase} from './picker.js'
import {toggleGuidance} from './wireGuidance.js'
import {pickerPanel} from './pickerPanel.js'
import { quickStart } from './launch.js'
import {brokenPair} from './flex.js'
import { Fleet } from './fleet.js'
import { Walker } from './walking.js'
import { PushReadout } from './pushReadout.js'
import { Wayfinding } from './wayfinding.js'
import { SteeringKeys, resetSteeringRamp } from './steeringKeys.js'
import { ReachButtons } from './reachButtons.js'
import { setDetail } from './walkaround.js'
import { advanceFixed, maxElapsed } from './frameClock.js'
import { wireComparison } from './compare.js'
import { circuitConfig, settleStart } from './circuit.js'
import { wireStrain } from './strain.js'
import { wireUSB } from './usb.js'
import { wirePerformance } from './performanceMeter.js'
import { bedKeys } from './shipment.js'
import { wireReceipt, showReceipt, selectedDoor } from './receiving.js'
import { chepStack } from './loadScale.js'
import { LoadDisplay } from './loadDisplay.js'
import { Travel, travelInput } from './travel.js'
import { wireDisc } from './tiller.js'
import { driveIndex } from './wheels.js'
import { wireAudio } from './sound.js'
import { Inspector } from './inspector.js'
import { View } from './view.js'
import { Sim, levelTilt } from './physics.js'
import { ForecastBridge } from './forecastBridge.js'
import { assess } from './forecast.js'
import { def, specFor, dockTruck, DT, TPS, setPhysicsRate } from './spec.js'
import { inputsAt, phase, scriptLength } from './testdrive.js'
import { icons, $, hud, ico, toast } from './hud.js'
import { setup, savedTillerRatio, savedCoast, rememberCoast, coastSelector } from './settings.js'
import { save, completePrediction, runSample as sample, accumulate, interval } from './telemetry.js'
const touch = touchDevice(navigator, query => matchMedia(query), window.screen, location.hash)
let touchControls
if (touch) mountTouch()
const initialHz = typeof __INITIAL_TPS__ === 'number' ? __INITIAL_TPS__ : 240
setPhysicsRate(touch ? Math.min(120, initialHz) : initialHz)
let usb, comparison, displayStrain, applyReadouts, keyboardLift=0, pulseLeft=0
let predictor = new ForecastBridge()
let gauges = new LoadDisplay()
let gripPending = false
const steeringKeys = new SteeringKeys()
const keys = new Set(),
  reachButtons = new ReachButtons(keys),
  cameraButtons = Array.from(document.querySelectorAll('#cameras [data-cam]')),
  cams = cameraButtons.map(button => button.dataset.cam),
  rates = [1, 0.5, 0.25, 0.1]
const driveKeys = [
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyQ',
  'KeyE',
  'KeyZ',
  'KeyX',
  'Space',
  'KeyF',
  'KeyL',
]
let windowStats = interval()
let lastInput = {},
  preview = null,
  alertRed = false,
  trailStart = 0,
  predicting = true
function forecast() {
  return predicting ? predictor.read(sim, lastInput) : null
}
function resetForecast() {
  predictor.reset()
  lastInput = {}
  alertRed = false
  trailStart = sim.clock
  preview = forecast()
}
let fleet, runConfig, walker, wayfinding, pushReadout
let sim,
  view,
  inspector,
  travel,
  disc,
  lastSteer = 0,
  brakePending = false,
  audio,
  cfg,
  paused = false,
  scripted = false,
  rate = 0,
  previous = 0,
  bank = 0,
  tick = 0,
  history = [],
  summary = false,
  showSetup,
  showCoast,
  manualLevel = false
let preparingHD=false
const modal = () => preparingHD || (touch && $('touchMenu').open) || $('config').open || $('manual').open || $('supportDialog').open || $('compare').open || $('usbDialog').open
function steerDirection() {
  return keys.has('KeyA') ? (keys.has('KeyD') ? lastSteer : -1) : +keys.has('KeyD')
}
function fineSteering() {
  return keys.has('ShiftLeft') || keys.has('ShiftRight')
}
// A keyboard, a pointer and a thumb can overlap. Only the last release
// takes the foot off the pedal. The command is part of the forecast
// snapshot, so invalidate the old trajectory only when it changes.
const pedalHolds = new Set()
function holdPedal(source, down = false) {
  if (down && (!sim?.picker || walker || paused || modal() || comparison?.active || document.hidden || sim.tip)) return
  if (source === undefined) pedalHolds.clear()
  else if (down) pedalHolds.add(source)
  else pedalHolds.delete(source)
  const held = pedalHolds.size > 0
  if (sim?.picker && sim.releaseHeld !== held) {
    sim.releaseHeld = held
    predictor.reset()
  }
}
function clearKeys() {
  touchControls?.clear()
  holdPedal()
  keys.clear()
  reachButtons.reset()
  steeringKeys.reset()
  lastSteer = 0
  if (sim) resetSteeringRamp(sim)
}
function recordSteering(e) {
  if (e.code !== 'KeyA' && e.code !== 'KeyD' && !e.code.startsWith('Shift')) return
  // Match the fixed-step accumulator, including slow motion and paused stepping.
  const elapsed = previous && !paused ? Math.max(0, (e.timeStamp - previous) / 1000) : 0
  const ahead = paused ? 0 : Math.min(maxElapsed, bank + Math.min(maxElapsed,elapsed)*rates[rate])
  steeringKeys.change(tick / TPS + ahead, steerDirection(), fineSteering())
}
function pause(value) {
  gripPending = false
  paused = value
  if (paused) {
    touchControls?.clear()
    holdPedal()
    if(walker) clearKeys()
    steeringKeys.reset(steerDirection(), fineSteering())
    if (sim && Math.sign(sim.steerHold) !== steerDirection()) resetSteeringRamp(sim)
    usb?.hush()
    pulseLeft=0
    brakePending = false
    travel?.off()
    audio?.hush()
    disc?.cancel()
  }
  document.body.classList.toggle('paused', paused)
  $('pause').innerHTML = ico(paused ? 'play' : 'pause')
  $('pause').title = paused ? 'Resume (P)' : 'Pause (P)'
  $('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause')
  $('step').hidden = !paused
  previous = 0
  bank = 0
}
function updateSteering() {
  $('steerMode').setAttribute('aria-pressed', String(cfg.assist))
  $('steerMode').title =
    'Auto-centre ' + (cfg.assist ? 'on' : 'off') + ' · click or press Y to toggle · F centres'
  $('assistLabel').textContent = cfg.assist ? 'Auto-centre' : 'Hold'
}
function refreshModel() {
  $('cameras').dataset.cabModel = sim.cfg.truck
  showCoast(cfg.coast)
  updateSteering()
  const t = sim.spec
  $('modelTitle').textContent = 'ReachWorks ' + t.name
  $('modelSub').innerHTML = (sim.picker?'Order picker':sim.dock ? 'Dockstocker' : 'Single reach') + ' <span> / </span> '+fleet.active.id+' <span> / </span> '+(t.volts||36)+' V'
  $('pickPanel').hidden=!sim.picker
  $('forkTiltRow').hidden=sim.picker
  $('sideKey').innerHTML='<kbd class="keyLeft">←</kbd><kbd class="keyRight">→</kbd> '+(sim.picker?'Look':'Shift')
  $('tiltKey').innerHTML=sim.picker?'<kbd>L</kbd> Hold pedal':'<kbd>Z</kbd><kbd>X</kbd> Tilt'
  $('readRear').previousElementSibling.textContent=sim.picker?'Centre drive':'Rear L / R'
  $('autoSightQuick').closest('label').hidden=sim.picker
  document.body.classList.toggle('pickerActive',!!sim.picker)
  for(const button of cameraButtons)if(button.dataset.cam==='Forks')button.hidden=sim.picker
  $('direction').title=sim.picker?'F · power unit first   /   R · forks first   /   N · no longitudinal motion':'F · forks first   /   R · power unit first   /   N · no longitudinal motion'
  $('travelKeys').title=sim.picker?'W · power unit first    S · forks first':'W · forks first    S · power unit first'
  $('travelKeys').innerHTML=sim.picker?'<kbd>W</kbd> Truck <kbd>S</kbd> Forks':'<kbd>W</kbd> <kbd>S</kbd> Travel'
  $('centreEye').title = sim.picker ? 'Restore tractor view (Home)' : 'Lean with right drag or Alt + middle drag in mouse mode · Alt + wheel for height · Centre the view (Home)'
  $('centreEye').setAttribute('aria-label', sim.picker ? 'Restore tractor view' : 'Centre eyes')
  $('fovButton').title=sim.picker?'Cab field of view and automatic turns':'Cab field of view, automatic sightlines, head turns and fork camera'
  $('readFwd').previousElementSibling.textContent=sim.picker?'CoG toward forks':'CoG forward'
  $('readAccel').previousElementSibling.textContent=sim.picker?'Forks-first accel.':'Forward accel.'
  $('sightStatus').hidden=sim.picker
  $('reachMeter').hidden = sim.dock||sim.picker
  $('reachAction').textContent = sim.picker?'Pick / gates':sim.dock ? 'Buttons' : 'Reach'
  $('reachKeys').title = sim.picker?'E collects an order case · Q opens or closes the gates':sim.dock ? 'Press the red finger switches · no reach mechanism' : 'Extend or retract the fork carriage'
  $('driveLabel').textContent = sim.dock ? 'Drive L' : 'Drive wheel'
  $('wheelView').title = (sim.picker?'Centre':sim.dock ? 'Left front' : 'Left rear') + ' drive tread speed and signed rpm · V for all wheels and the A/D steering curve'
  $('liftMeter').style.setProperty('--free-lift', (t.free / t.lift) * 100 + '%')
  $('liftMeter').title = 'Free lift ends at ' + t.free.toFixed(3) + ' m · maximum lift ' + t.lift.toFixed(3) + ' m'
  if(sim.dock||sim.picker) $('liftMeter').title+=' · estimated rail changeover at '+t.handoff.toFixed(3)+' m'
  $('gripButton').hidden = cfg.attachment !== 'clamp'
}
function start(conf, camera = cams[0]) {
  usb?.hush()
  pulseLeft=0
  travel?.off()
  audio?.hush()
  disc?.cancel()
  walker=view.walker=null
  wayfinding.mode(false)
  const wasWalking = document.body.classList.contains('walking')
  document.body.classList.remove('walking')
  cfg = runConfig = {...conf}
  sim = new Sim(cfg)
  if(sim.picker)cfg=runConfig={...sim.cfg}
  settleStart(sim)
  fleet=view.fleet=new Fleet(sim,savedTillerRatio)
  view.cabTurn.reset()
  refreshModel()
  gauges.reset(sim)
  applyReadouts()
  view.setHD(!!conf.hd && !conf.low, conf.hdPixels)
  view.workLights = false
  if (!!conf.low !== view.low || (touch && wasWalking)) {
    view.low = !!conf.low
    view.resize()
  }
  resetForecast()
  windowStats = interval()
  history = [sample(sim, {}, preview)]
  if (predictor.pending) {
    const first = history[0]
    predictor.record(sim, p => completePrediction(first,p))
  }
  tick = 0
  clearKeys()
  brakePending = false
  manualLevel = false
  scripted = cfg.spawn === 'turn'
  $('restart').hidden = true
  summary = false
  $('toast').hidden = true
  $('gripButton').hidden = cfg.attachment !== 'clamp'
  view.cabPose = null
  chooseCam(camera)
  if (cfg.spawn === 'pick' && cfg.testSide) {
    chooseCam('Blades')
    view.showLoad = true
    view.az = cfg.testSide === 'right' ? -2.07 : 2.07
    // From a shallow angle the other blade can hide the fallen steel.
    view.elv = cfg.crackMM>0 ? .73 : .26
    view.zoom = cfg.crackMM>0 ? 1.32 : 1.26
  }
  pause(false)
}
function changeCab(){
  if (modal() || comparison.active) return
  if (paused) return toast('Press P to resume first')
  if (!walker) {
    const reason=fleet.blocked()
    if (reason) return toast(reason)
    const next=new Walker()
    if(!next.exit(sim,fleet.active.id))return toast('Cab step is blocked · move the truck clear')
    const captured=document.pointerLockElement===view.el
    fleet.active.log=history
    releaseControls(captured)
    if (!fleet.park()) return
    scripted=manualLevel=summary=false
    predictor.reset()
    view.cabTurn.reset()
    view.sight.reset()
    view.drag=view.clickedMonitor=view.cargoClick=false
    view.cabPose=null
    $('dismissInspect').click()
    chooseCam('Cab')
    walker=view.walker=next
    document.body.classList.add('walking')
    $('modelTitle').textContent='On foot'
    $('headPosition').hidden=$('runNotice').hidden=$('toast').hidden=$('restart').hidden=true
    wayfinding.mode(true)
    wayfinding.prompt=null
    // Preserve drag and keyboard look in previews without pointer lock.
    if (!captured) captureLook()
  } else {
    const unit=walker.nearest(fleet.units)
    if(!unit) return toast('Move beside the cab step to board')
    if(!fleet.canBoard(unit))return toast('Wait for the truck to stop and settle')
    releaseControls()
    sim=fleet.board(unit)
    cfg=sim.cfg
    walker=view.walker=null
    document.body.classList.remove('walking')
    wayfinding.mode(false)
    view.cabTurn.reset()
    view.sight.reset()
    view.cabPose=null
    view.loadMarker.pin=null
    refreshModel()
    chooseCam('Cab')
    gauges.reset(sim)
    applyReadouts()
    resetForecast()
    windowStats=interval()
    // Telemetry for a machine resumes on the same warehouse clock.
    history=unit.log ||= [sample(sim,{},preview)]
    toast(unit.id+' · '+sim.spec.name+' · '+Math.round(sim.pack.charge)+'% charge · '+sim.pack.health+'% health')
  }
  bank=previous=0
  if (touch) view.resize()
  view.dirty=true
  lastVisual=''
}
function captureLook(){
  if (touch) return
  if (!walker || paused || modal() || document.pointerLockElement || !view.el.requestPointerLock) return
  try { view.el.requestPointerLock()?.catch(()=>{}) } catch {}
}
function wireWalking(){
  wayfinding=new Wayfinding()
  pushReadout=new PushReadout()
  $('changeCab').onclick=$('walkBoard').onclick=$('boardPrompt').onclick=changeCab
  $('walkMap').onclick=()=>wayfinding.toggle()
  const c=view.el
  let drag=null
  c.addEventListener('pointerdown',e=>{
    if(!walker || paused || document.pointerLockElement || e.button!==0)return
    c.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,moved:false}
  })
  c.addEventListener('pointermove',e=>{
    if(!walker || paused || !drag || document.pointerLockElement || !(e.buttons&1))return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(dx||dy) {
      walker.look(dx,dy)
      drag={x:e.clientX,y:e.clientY,moved:true}
    }
  })
  c.addEventListener('pointerup',()=>{
    if(walker && drag && !drag.moved)captureLook()
    drag=null
  })
  c.addEventListener('lostpointercapture',()=>{drag=null})
  document.addEventListener('pointerlockchange',()=>{
    $('lookHint').textContent=document.pointerLockElement===c?'Mouse to look · Esc to release':'Click or drag to look'
    drag=null
  })
  document.addEventListener('mousemove',e=>{
    if(walker && !paused && !modal() && document.pointerLockElement===c)
      walker.look(e.movementX,e.movementY)
  })
}
function orbitPreset() {
  if(view.batteryBayOrbit(sim)) return
  if(sim.picker){
    view.az=cfg.spawn==='order'?2.94:2.41
    view.elv=.175
    view.zoom=.955
    return
  }
  switch (cfg.spawn) {
    case 'mixed':
    case 'drum':
      view.az = cfg.spawn === 'drum' ? 1.32 : 2.04
      view.elv = 0.31
      view.zoom = 0.95
      break
    case 'rack':
      view.az = 0.71
      break
    case 'dock':
      view.az = 0.7
      break
    case 'trailer':
      view.az = cfg.lane === 'right' ? -0.33 : 0.33
      view.elv = 0.30
      view.zoom = 1.27
      break
    case 'drain':
      view.elv = 0.47
      break
    case 'push':
      view.az = 1.05
      view.elv = 0.52
      view.zoom = 1.17
      break
    case 'open':
      if (!sim.dock) {
        view.az = -1.055
        view.elv = 0.178
        view.zoom = 0.942
      }
      break
    case 'pick':
      view.az = 1.3
      view.elv = 0.29
      break
  }
}
// Inspecting a blade should leave a carefully aligned cab sight line intact.
let returnView
function switchBlades() {
  if (view.mode !== 'Blades') return chooseCam('Blades')
  if(!returnView || (sim.picker && returnView.mode==='Forks'))return chooseCam('Cab')
  chooseCam(returnView.mode)
  // setMode restores the independent cab pose, including any FOV edits.
  if (returnView.mode !== 'Cab') Object.assign(view, returnView)
  view.dirty = true
}
function chooseCam(mode) {
  if(sim.picker && mode==='Forks'){
    if(view.current===sim)return
    mode='Cab'
  }
  // Pick the new truck's eye point before resetting the camera. A
  // shoulder position from a different vehicle cannot be reused.
  const changed=view.current!==sim
  if(changed){
    view.current=sim
    view.cabProfiles.activate(sim.cfg.truck)
    view.stableYaw=sim.yaw()
    view.cabPose=null
  }
  view.inspectPicker=!!sim.picker
  view.inspectDock=sim.dock
  setDetail(view,-1,mode==='Orbit')
  if (mode === 'Blades' && view.mode !== 'Blades') {
    const { mode: previous, az, elv, look, tilt, zoom, eye, orbitHome } = view
    returnView = { mode: previous, az, elv, look, tilt, zoom, eye: eye.clone(), orbitHome }
  }
  $('bendView').setAttribute('aria-pressed', String(mode === 'Blades'))
  $('bladeTools').hidden = mode !== 'Blades'
  disc?.cancel()
  view.setMode(mode)
  if(changed)view.cabPose=null
  if (mode === 'Orbit') orbitPreset()
  for (const b of cameraButtons) {
    const active = b.dataset.cam === mode
    b.classList.toggle('active', active)
    b.setAttribute('aria-pressed', String(active))
  }
}
function help() {
  releaseControls()
  // Decode each self-contained guide once, only when Help is first opened.
  for (const link of document.querySelectorAll('.pickerGuide a[data-embedded]')) {
    const bytes=Uint8Array.from(atob(link.dataset.embedded),c=>c.charCodeAt(0))
    link.href=URL.createObjectURL(new Blob([bytes],{type:'text/html;charset=utf-8'}))
    delete link.dataset.embedded
  }
  for (const link of document.querySelectorAll('.pickerGuide a')) {
    if (link.id === 'guide' + sim.cfg.truck) link.setAttribute('aria-current','true')
    else link.removeAttribute('aria-current')
  }
  $('manual').showModal()
  $('manual').querySelector('.body').scrollTop = 0
}
function controls() {
  const k = (key) => +keys.has(key)
  const h=usb.input
  const tilt = h?.tilt || (k('KeyZ') - k('KeyX'))
  const lift = h?.lift ?? travel.lift(k('ArrowUp'), k('ArrowDown'))
  if (h || (travel.buttons & 3) || (k('ArrowUp') && k('ArrowDown'))) pulseLeft=0
  const pulse = pulseLeft>0 ? keyboardLift : 0
  if (pulseLeft) pulseLeft--
  if (tilt) manualLevel = false
  const requestTilt = manualLevel ? levelTilt(sim) : tilt
  if (!requestTilt) manualLevel = false
  return steeringKeys.sample({
    ...travelInput(sim,k('KeyW') - k('KeyS'),touchControls?.lever.on ? touchControls.lever : travel,h),
    usb:!!h,
    mouse: travel.on,
    steer: h?.steer,
    encoder: disc.take(),
    brake: !!h?.brake || brakePending || k('Space'),
    fine: k('ShiftLeft') || k('ShiftRight'),
    lift: lift || pulse,
    extend: reachButtons.command(sim, h),
    side: h?.side || k('ArrowRight') - k('ArrowLeft'),
    center: h?.steer === 0 || k('KeyF'),
    tilt: requestTilt,
    level: manualLevel,
  }, tick / TPS, DT)
}
function finish(title) {
  summary = true
  $('endTitle').textContent = title
  $('endMsg').textContent =
    (sim.firstLift === null
      ? 'No sustained wheel lift.'
      : 'First wheel lift at ' + sim.firstLift.toFixed(2) + ' s.') +
    (sim.tip ? ' Crossed 22° at ' + sim.cutoffAt.toFixed(2) + ' s.' : ' Truck stayed upright.') +
    ' Peak lean ' +
    sim.peak.toFixed(1) +
    '°.'
  $('restart').hidden = false
}
function step(forced) {
  if (walker) {
    fleet.idle()
    walker.step(sim,keys,DT)
    tick++
    return
  }
  const u = forced ?? (scripted ? inputsAt(tick / TPS) : controls())
  const beforeLift = sim.h
  const brakeTap = !scripted && brakePending && !keys.has('Space') && !usb.input?.brake
  brakePending = false
  if (gripPending) {
    fleet.step({ ...u, grip: true })
    gripPending = false
    predictor.reset()
  } else fleet.step(u)
  view.sampleBladeContact?.(sim)
  sim.operatorInput = u
  if (!sim.picker && !scripted && !forced && view.autoSight && u.lift && view.sight.manual)
    view.sight.operatorLift(sim, u.lift, beforeLift)
  if (view.autoLook && !sim.tip) view.cabTurn.observe(sim.speed,sim,u.fine)
  gauges.tick(sim)
  // Record the held command after consuming one-shot inputs exactly once.
  lastInput = u.keyParts ? { ...u, keyParts: null } : u
  if (u.encoder && !disc.held) lastInput = { ...lastInput, encoder: null }
  if (brakeTap) lastInput = { ...lastInput, brake: false }
  if (!forced && !scripted && !usb.input && u.lift && !(travel.buttons & 3) && !keys.has('ArrowUp') && !keys.has('ArrowDown')) {
    lastInput = { ...lastInput, liftTicks: Math.max(pulseLeft,travel.remaining) }
  }
  if (predicting) predictor.track(sim, lastInput)
  accumulate(windowStats, sim)
  tick++
  if (tick % (TPS/20) === 0) {
    const row = sample(sim, u, forecast(), windowStats)
    history.push(row)
    if (predictor.pending) predictor.record(sim, p => completePrediction(row,p))
    windowStats = interval()
    if (history.length > 12000) history.shift()
  }
  if (sim.tip && sim.clock > sim.cutoffAt + 2.45 && !summary && !scripted)
    finish(sim.fallen ? 'Overturn' : 'High lean · controls off')
  if (scripted && tick >= scriptLength / DT) {
    scripted = false
    pause(true)
    finish(sim.fallen ? 'Turn test · overturn' : sim.tip ? 'Turn test · high lean' : 'Turn test complete')
  }
}
let lastVisual = '', framesDrawn = 0, samplePerformance
function draw() {
  wayfinding.update(fleet,walker)
  pushReadout.update(sim,walker)
  if (walker) {
    showReceipt(sim,toast,walker)
    $('runNotice').hidden=!paused
    $('runNotice').textContent='Paused · P to resume'
    const key=[walker.x,walker.z,walker.floor,walker.yaw,walker.pitch,walker.gait,walker.phase,fleet.chargeRevision,sim.motion,...bedKeys.flatMap(k=>[sim[k].y,sim[k].frontY])].map(v=>(v||0).toFixed(5)).join('|')
    if (lastVisual!==key || view.dirty || view.adapting) {
      view.keepLightMaps=view.adapting && lastVisual===key && !view.dirty
      lastVisual=key
      view.dirty=false
      view.walkFrame(sim)
      framesDrawn++
    }
    return
  }
  if(sim.picker)pickerPanel(sim)
  reachButtons.display(sim, usb.input)
  // Skip identical 3D frames while stopped or paused. UI and telemetry
  // still track the fixed-step solver independently of graphics speed.
  const key =
    [
      sim.jawLeft||0,sim.jawRight||0,sim.releaseTravel||0,sim.clampZ||0,beaconOutput(sim), sim.mastDX||0, sim.mastDZ||0,sim.gateFraction||0,+!!sim.tethered,+!!sim.palletGripped,sim.revision,
      sim.travelFine ?? 0, sim.liftFine ?? 0, +!!sim.operatorInput?.fine, sim.operatorInput?.lift||0, sim.operatorInput?.extend||0, sim.operatorInput?.side||0, sim.operatorInput?.tilt||0, sim.operatorInput?.joystick ?? 0,
      +!!sim.deadmanTime, +$('horn').classList.contains('active'),
      sim.o.x,
      sim.o.y,
      sim.o.z,
      ...bedKeys.flatMap(k=>[sim[k].y,sim[k].frontY]),
      ...sim.q.toArray(),
      sim.h,
      sim.slack,
      sim.liftFlow,
      sim.stageProgress,
      sim.shift,
      sim.reach,
      sim.tilt,
      sim.steer,
      sim.discAngle,
      sim.load?.depth || 0,
      sim.load?.cargoY || 0,
      sim.load?.lateral || 0,
      sim.load?.slopeX || 0,
      sim.load?.slopeZ || 0,
      sim.jaws?.left ?? 0,
      sim.jaws?.right ?? 0,
      sim.jaws?.z ?? 0,
      Math.round(gauges.netKg),
      Math.round(gauges.h * 100),
      ...(view.mode === 'Blades' ? [
        gauges.flex.left.tip, gauges.flex.right.tip,
        gauges.flex.left.force, gauges.flex.right.force,
        gauges.flex.left.at, gauges.flex.right.at,
      ] : []),
      Math.round(sim.pack.volts * 10),
      Math.round(sim.pack.charge),
      +sim.powerLoss, +!!sim.operatorInput?.powerLoss, +!!sim.pack.depleted,
      sim.groundSpeed, sim.speed,
      view.mode === 'Blades' ? sim.clock : 0,
      sim.flex.left.contactX?.at(-1) || 0,
      sim.flex.right.contactX?.at(-1) || 0,
      sim.flex.left.contactZ?.at(-1) || 0,
      sim.flex.right.contactZ?.at(-1) || 0,
      sim.flex.left.tip,
      sim.flex.right.tip,
      sim.flex.left.plastic?.version || 0,
      sim.flex.right.plastic?.version || 0,
      sim.flex.left.at,
      sim.flex.right.at,
      sim.handle,
      sim.wheels[driveIndex(sim)].spin,
      sim.dock ? sim.wheels[1].spin : 0,
      view.depot.docks?.fading ? Math.floor(sim.clock * 8) : 0,
      +sim.dock, +sim.cfg.snow,
      view.az,
      view.elv,
      view.zoom,
      view.look,
      view.tilt,
    ]
      .map((x) => x.toFixed(5))
      .join('|') +
    [
      view.mode,
      view.mark,
      view.showCargoCog,
      sim.guidance?.mode,
      sim.guidance?.mode==='search'||sim.guidance?.mode==='acquiring'?Math.floor(sim.guidance.elapsed*3):0,
      sim.revision,
      sim.motion,
      fleet.chargeRevision,
      sim.focusBox?.p.id,
      view.w,
      view.h,
      view.low,
      document.body.classList.contains('clean'),
    ].join('|')
  showReceipt(sim, toast)
  travel.draw(sim)
  inspector.update(sim, gauges)
  if (displayStrain(sim, gauges)) view.dirty = true
  if (lastVisual !== key || view.current !== sim || view.dirty || view.adapting) {
    view.keepLightMaps=view.adapting && lastVisual===key && view.current===sim && !view.dirty
    lastVisual = key
    view.dirty = false
    view.draw(sim, gauges)
    framesDrawn++
  }
  preview = forecast()
  const pending = predicting && predictor.pending
  if ($('forecast').classList.contains('computing') !== pending)
    $('forecast').classList.toggle('computing', pending)
  const warning = assess(sim, preview)
  alertRed = warning.level === 'red' && $('warnings').checked
  hud(sim, history, preview, warning, trailStart, gauges, !touch || $('touchMenu').open)
  const blades = view.mode === 'Blades'
  if (blades) {
    const inspected = sim.load || sim.focusBox
    $('seeLoad').disabled = !inspected
    $('forkForces').hidden = !inspected || !view.showLoad
    if (view.showLoad && inspected) {
      const flex=brokenPair(sim.flex)?sim.flex:gauges.flex
      for (const [id, b] of [
        ['forceL', flex.left],
        ['forceR', flex.right],
      ]) {
        const value = (b.force * 0.001).toFixed(1)
        if ($(id).textContent !== value) $(id).textContent = value
      }
    }
    $('seeLoad').setAttribute('aria-pressed', String(!!inspected && view.showLoad))
    const noun = sim.flex.clamp ? 'drum' : chepStack(sim) ? 'stack' : 'pallet'
    const name = (!inspected ? 'No ' : view.showLoad ? 'Hide ' : 'Show ') + noun
    if ($('loadToggleLabel').textContent !== name) $('loadToggleLabel').textContent = name
  }
  const msg = scripted
    ? 'Turn test   /   ' + phase(sim.clock,sim) + '   ·   ' + Math.min(10, sim.clock).toFixed(1) + ' / 10 s'
    : !cfg.limits
      ? sim.dock ? 'Test mode   ·   Height and steering limits off' : 'Test mode   ·   Height and reach limits off'
      : ''
  const str = paused ? 'Paused   ·   P to resume' + (msg ? '    /    ' + msg : '') : msg
  $('runNotice').hidden = !str || !$('restart').hidden
  $('runNotice').textContent = str
}
function advance() {
  if (!paused) pause(true)
  for (let i = 0; i < TPS/30; i++) step()
  gauges.publish(sim)
  draw()
}
function error(e) {
  console.error(e)
  $('boot').hidden = true
  const message = String(e?.message || e)
  const graphics = /webgl|graphics context/i.test(message)
  $('error').textContent =
    (graphics ? '3D graphics unavailable' : 'ReachLab stopped') +
    '\n\n' +
    message +
    '\n\n' +
    (window.self !== window.top ? 'Download the HTML and open it directly in Chrome or Edge. ' : '') +
    (graphics
      ? 'This simulator needs WebGL 2. Check graphics acceleration and restart the browser.'
      : 'If this repeats, share this message with the simulator version (3.1.0).')
  $('error').hidden = false
}
function frame(now) {
  try {
    if(preparingHD){requestAnimationFrame(frame);return}
    if(view.scalePending){view.scalePending=false;view.applyScale()}
    if(comparison.active) {
      comparison.frame(now)
      requestAnimationFrame(frame)
      return
    }
    const dialogOpen = modal()
    const beforeDraw=framesDrawn
    usb.poll(!walker && !paused && !dialogOpen && !document.hidden && !sim.tip)
    if (!dialogOpen) {
      const elapsed = previous ? Math.min(maxElapsed, (now - previous) / 1000) : 0
      if (!paused) {
        bank = advanceFixed(bank + elapsed*rates[rate], () => { step(); return !paused })
      }
      if(!walker){
      if (sim.tip) view.cabTurn.cancel()
      const turned = !sim.tip && view.cabTurn.advance(view, elapsed)
      if (turned) $('headPosition').hidden = true
      if(!sim.picker)view.sight.tick(view, sim, elapsed, turned, !!(travel.buttons & 4))
      }
      draw()
      touchControls?.update()
    }
    if (modal() && view.mode === 'Cab' && view.dirty) draw()
    audio.update(sim, alertRed, walker)
    // Count only completed live steps and actual 3D draws. A cab monitor,
    // prediction or HUD update is never a second frame.
    samplePerformance(now, framesDrawn, tick, rates[rate], !paused && !dialogOpen && !document.hidden, !previous)
    if(view.hd && view.resolution.observe(now-previous,previous && !paused && !dialogOpen &&
      !document.hidden && framesDrawn>beforeDraw)) view.scalePending=true
    previous = now
    if (!$('boot').hidden) $('boot').hidden = true
    requestAnimationFrame(frame)
  } catch (e) {
    error(e)
  }
}
function releaseControls(keepLook=false){
  usb?.hush()
  travel.off(keepLook===true)
  audio.hush()
  disc.cancel()
  clearKeys()
  pulseLeft=0
  brakePending=gripPending=false
}
function benchmarkAPI(){
  let saved
  // Each HD pass starts with the same five dock lamps and a neutral eye.
  // A disabled lamp would otherwise remove a shadow pass from the replay.
  function setLighting(snapshot){
    if(!view.hd)return
    const light=view.lighting
    for(const [i,lamp] of light.states.entries()){
      const {on,angle}=snapshot?.lamps[i] ?? {on:true,angle:0}
      if(lamp.on!==on)light.adjust(lamp,null)
      if(lamp.angle!==angle)light.adjust(lamp,angle)
    }
    light.uniforms.rlExposure.value=snapshot?.exposure ?? 1
    light.last=null
  }
  return {
    view,
    release:releaseControls,
    disablePrediction:()=>predictor.disable(),
    state:()=>sim,
    change(hz){
      predictor.disable()
      setPhysicsRate(hz)
      predictor=new ForecastBridge()
      predictor.setSync($('syncForecast').checked)
      start({...runConfig})
      toast('Physics · '+hz+' TPS')
    },
    save(){
      predictor.disable()
      const {mode,az,elv,zoom,tilt,look,cabPose,pickerTrack,orbitHome,stableYaw,
        workLights,separateForkMonitor,autoLook,cabFov}=view
      const {separateSize,enlarged}=view.monitor
      saved={sim,cfg,fleet,runConfig,history,windowStats,scripted,paused,rate,manualLevel,summary,tick,gauges,
        predicting,hz:TPS,returnView,trailStart,lastInput,
        lighting:view.hd ? {lamps:view.lighting.states.map(({on,angle})=>({on,angle})),
          exposure:view.lighting.uniforms.rlExposure.value} : null,
        restart:$('restart').hidden,monitor:{separateSize,enlarged},
        pose:{mode,az,elv,zoom,tilt,look,cabPose,pickerTrack,orbitHome,stableYaw,eye:view.eye.clone(),
          workLights,separateForkMonitor,autoLook,cabFov},
        turn:{...view.cabTurn}}
      predicting=false
      gauges=new LoadDisplay()
      rate=0
      $('rate').textContent='1×'
      $('performanceMeter').hidden=true
    },
    prepare(hz,route){
      setPhysicsRate(hz)
      const config=route.config ? route.config() : circuitConfig()
      start({...config,hd:view.hd,low:view.low},route.camera)
      setLighting()
      if(route.camera==='Cab'){
        // Reproduce the same view across machines without saving preferences.
        view.workLights=true
        view.separateForkMonitor=true
        view.monitor.size=1
        view.autoLook=true
        view.cabTurn.configure(1.5,3,.8)
        view.setCabFov(90)
        view.reset()
      }else{
        view.az=1.98
        view.elv=.29
        view.zoom=.96
      }
      view.dirty=true
    },
    render(warm=false){
      const before=framesDrawn
      if(warm)view.dirty=true
      draw()
      return framesDrawn-before
    },
    step(input){
      step(input)
      // In a replay the shoulder turn follows simulated time, even if
      // several fixed steps are completed in one animation frame.
      if(view.mode==='Cab')view.cabTurn.advance(view,DT)
    },
    restore(){
      setPhysicsRate(saved.hz)
      ;({sim,cfg,fleet,runConfig,history,windowStats,scripted,rate,manualLevel,summary,tick,gauges,
          predicting,returnView,trailStart,lastInput}=saved)
      view.fleet=fleet
      pause(saved.paused)
      refreshModel()
      applyReadouts()
      $('rate').textContent=rates[rate]+'×'
      $('performanceMeter').hidden=!$('showPerformance').checked
      $('restart').hidden=saved.restart
      chooseCam(saved.pose.mode)
      returnView=saved.returnView
      Object.assign(view,saved.pose)
      Object.assign(view.cabTurn,saved.turn)
      setLighting(saved.lighting)
      view.current=sim
      // Reattach the original receiver before restoring an enlarged feed.
      // place() resets the enlargement on a change of truck.
      view.monitor.size=saved.monitor.separateSize
      view.monitor.place(sim)
      view.monitor.enlarged=saved.monitor.enlarged
      view.monitor.state()
      view.dirty=true
      predictor=new ForecastBridge()
      predictor.setSync($('syncForecast').checked)
      saved=null
      draw()
    },
  }
}
function pickerAction(action, caseId){
  if(!sim?.picker||walker||modal())return
  if(['rack','opposite','console'].includes(action)){
    if(view.mode!=='Cab')chooseCam('Cab')
    view.pickerGlance(action)
    return
  }
  if(paused)return toast('Press P to resume first')
  if(action==='collect'||action==='gate')reachButtons.pulse(sim,action==='collect'?1:-1)
  const result=action==='wire'?toggleGuidance(sim):action==='collect'?collectCase(sim, caseId):pickerSwitch(sim,action)
  if(action==='gate' || action==='tether')touchControls?.cancelTravel()
  if(action==='gate' && sim.gateOpen)view.cabTurn.throughGate(view)
  if(result)toast(result)
  view.dirty=true
  resetForecast()
}
function wire() {
  icons()
  wireWalking()
  wireReceipt()
  view.installLampControls(toast,selectedDoor,()=>modal()||comparison?.active)
  samplePerformance = wirePerformance($)
  const period = $('loadSamples'), fast = $('loadEveryFrame')
  try {
    const saved = localStorage.getItem('reachlab.loadSamples')
    if (Array.from(period.options).some(o => o.value === saved)) period.value = saved
    fast.checked = localStorage.getItem('reachlab.loadEveryFrame') === 'true'
  } catch {}
  applyReadouts = () => {
    for (const option of period.options) {
      if (+option.value === 1) continue
      const n = Math.round(+option.value * TPS / 240)
      option.textContent = 'SMA ' + n + ' · ' + Math.round(1000 * n / TPS) + ' ms'
    }
    gauges.configure(Math.max(1,Math.round(+period.value * TPS / 240)), fast.checked, sim)
    $('averageLabel').textContent = gauges.window === 1 ? 'Raw' : 'SMA ' + gauges.window
    $('loadForce').title = (gauges.window === 1 ? 'Latest force sample' :
      'Mean vertical force over the last ' + gauges.window + ' ticks') +
      '. Divide by 9.80665 m/s² for kg. H → Readouts to adjust.'
    view.dirty = true
  }
  period.onchange = fast.onchange = () => {
    applyReadouts()
    try {
      localStorage.setItem('reachlab.loadSamples', period.value)
      localStorage.setItem('reachlab.loadEveryFrame', String(fast.checked))
    } catch {}
  }
  applyReadouts()
  for (const id of ['trail', 'warnings', 'warningSound']) {
    try {
      $(id).checked = localStorage.getItem('reachlab.' + id) !== 'off'
    } catch {}
    $(id).onchange = () => {
      try {
        localStorage.setItem('reachlab.' + id, $(id).checked ? 'on' : 'off')
      } catch {}
    }
  }
  try {
    predicting = localStorage.getItem('reachlab.forecast') !== 'off'
    $('syncForecast').checked = localStorage.getItem('reachlab.syncForecast') === 'on'
  } catch {}
  predictor.setSync($('syncForecast').checked)
  $('syncForecast').onchange = () => {
    predictor.setSync($('syncForecast').checked)
    try { localStorage.setItem('reachlab.syncForecast',predictor.sync?'on':'off') } catch {}
  }
  const toggle = $('forecast')
  const paint = () => {
    toggle.setAttribute('aria-pressed', String(predicting))
    toggle.title = predicting
      ? 'Edge margin in 0.50 s with current controls · Click to hide prediction'
      : 'Show the half-second prediction'
    $('forecastLabel').textContent = predicting ? 'Edge at +0.50 s' : 'Prediction off'
  }
  toggle.onclick = () => {
    predicting = !predicting
    predictor.disable()
    paint()
    try {
      localStorage.setItem('reachlab.forecast', predicting ? 'on' : 'off')
    } catch {}
    draw()
  }
  paint()
  inspector = new Inspector(view)
  displayStrain=wireStrain()
  audio = wireAudio(() => !paused && !modal() && !comparison?.active && !document.hidden, view)
  showSetup = setup(startFromSetup, view.cabProfiles.showSetup)
  showCoast = coastSelector('liveCoast', (value) => {
    runConfig.coast = cfg.coast = sim.cfg.coast = value
    rememberCoast(value)
  })
  travel = new Travel(
    view,
    keys,
    () => !walker && !modal() && !paused && !sim.tip,
    () => {
      usb?.off()
      if (scripted) scripted = false
      disc?.cancel()
      keys.delete('KeyW')
      keys.delete('KeyS')
    },
  )
  disc = wireDisc(
    () => !walker && !modal() && !paused && (touch || view.mode === 'Cab'),
    () => {
      if (scripted) {
        scripted = false
        toast('Manual control')
      }
    },
  )
  usb=wireUSB({keys,toast,pause,modal,beforeOpen:releaseControls,
    takeover:()=>{scripted=false},horn:on=>audio.usbHorn(on)})
  comparison=wireComparison(benchmarkAPI())
  $('discToggle').onclick = () => {
    if (touchControls) return touchControls.toggleLayout()
    disc.cancel()
    $('disc').hidden = !$('disc').hidden
    $('discToggle').classList.toggle('on', !$('disc').hidden)
    $('discToggle').setAttribute('aria-pressed', String(!$('disc').hidden))
  }
  $('monitor').onclick = () => {
    if (!sim.picker && view.monitor.canOperate()) view.monitor.cycle()
  }
  $('centreEye').onclick = () => {
    if (view.mode === 'Cab') view.resetEye()
  }
  $('steerMode').onclick = () => {
    runConfig.assist = sim.cfg.assist = cfg.assist = !cfg.assist
    updateSteering()
    toast(cfg.assist ? 'Steering · Auto-centre on' : 'Steering · Hold angle  /  F to centre')
  }
  $('pause').onclick = () => pause(!paused)
  $('step').onclick = advance
  $('reset').onclick = $('retry').onclick = () => start(runConfig)
  $('recover').onclick = () => {
    if (!sim.recover()) {
      toast('No clear position available')
      return
    }
    releaseControls()
    scripted = manualLevel = brakePending = summary = false
    $('restart').hidden = true
    previous = bank = 0
    view.cabTurn.reset()
    view.sight.reset()
    if (view.autoLook || view.autoSight) {
      view.cabPose = null
      if (view.mode === 'Cab') view.reset()
    }
    view.dirty = true
    gauges.reset(sim)
    resetForecast()
    toast('Truck recovered · Pallets and history kept')
    draw()
  }
  $('closeEnd').onclick = () => ($('restart').hidden = true)
  $('rate').onclick = () => {
    rate = (rate + 1) % rates.length
    $('rate').textContent = rates[rate] + '×'
  }
  $('bendView').onclick = switchBlades
  $('seeLoad').onclick = () => {
    view.showLoad = !view.showLoad
    view.dirty = true
  }
  $('setup').onclick = () => {
    releaseControls()
    showSetup(runConfig)
  }
  $('help').onclick = $('keys').onclick = help
  wireSupport(releaseControls)
  $('mark').onclick = () => {
    $('mark').classList.toggle('on', (view.mark = !view.mark))
  }
  try {
    view.showCargoCog = localStorage.getItem('reachlab.cargoCog') !== 'off'
  } catch {}
  $('cargoCog').classList.toggle('on', view.showCargoCog)
  $('cargoCog').setAttribute('aria-pressed', String(view.showCargoCog))
  $('cargoCog').onclick = () => {
    view.showCargoCog = !view.showCargoCog
    try {
      localStorage.setItem('reachlab.cargoCog', view.showCargoCog ? 'on' : 'off')
    } catch {}
    $('cargoCog').classList.toggle('on', view.showCargoCog)
    $('cargoCog').setAttribute('aria-pressed', String(view.showCargoCog))
    view.dirty = true
    toast(view.showCargoCog ? 'Load CoG · Click a load to pin' : 'Load CoG hidden')
  }
  $('gripButton').onclick = () => {
    if (paused || modal() || sim.tip || !sim.flex.clamp) return
    if (keys.has('Space') || sim.powerLoss) return toast('Gripper control unavailable')
    gripPending = true
  }
  $('numbers').onclick = () => {
    const enabled = $('readingsTable').hidden
    $('numbers').setAttribute('aria-pressed', String(enabled))
    $('map').hidden = enabled
    $('readingsTable').hidden = !enabled
    $('balance').classList.toggle('tableMode', enabled)
    if (touch && $('touchMenu').open) hud(sim,history,preview,assess(sim,preview),trailStart,gauges)
    $('numbers').title = enabled ? 'Show wheel diagram (I)' : 'Detailed measurements (I)'
  }
  $('download').onclick = $('downloadEnd').onclick = () => save(history, cfg)
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast('Use F11 for fullscreen.')
    }
  }
  for (const el of document.querySelectorAll('.exit')) el.onclick = () => el.closest('dialog').close()
  $('inspectModel').onclick=()=>{
    if(view.mode!=='Orbit')chooseCam('Orbit')
    setDetail(view,view.detail>=0?-1:0)
  }
  for(const el of document.querySelectorAll('[data-detail]')) el.onclick=()=>setDetail(view,+el.dataset.detail)
  for (const el of cameraButtons) el.onclick = () => chooseCam(el.dataset.cam)
  for (const el of document.querySelectorAll('[data-page]'))
    el.onclick = () => {
      document.querySelectorAll('[data-page]').forEach((b) => b.classList.toggle('active', b === el))
      document.querySelectorAll('.page').forEach((p) => (p.hidden = p.id !== el.dataset.page))
    }
  for (const el of document.querySelectorAll('dialog')) {
    el.addEventListener('close', () => {
      previous = 0
      clearKeys()
      // A nested dialog returns focus to its launcher in the field guide.
      if (!modal()) document.activeElement?.blur()
    })
    el.addEventListener('click', (e) => {
      if (e.target === el) {
        const r = el.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) el.close()
      }
    })
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('button') && !modal()) document.activeElement?.blur()
  })
  for(const el of document.querySelectorAll('[data-picker]:not([data-picker=release])'))el.onclick=()=>pickerAction(el.dataset.picker)
  const pedal = $('pickLock').closest('button')
  pedal.style.touchAction = 'none'
  pedal.addEventListener('contextmenu', e => e.preventDefault())
  pedal.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    e.preventDefault()
    pedal.setPointerCapture(e.pointerId)
    holdPedal(e.pointerId, true)
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    pedal.addEventListener(event, e => holdPedal(e.pointerId))
  window.addEventListener('pagehide', () => holdPedal())
  window.addEventListener('keydown', (e) => {
    if (!modal() && view.mode === 'Cab' && (e.key === 'Alt' || e.code === 'AltLeft')) e.preventDefault()
    if (
      modal() ||
      e.ctrlKey ||
      e.metaKey ||
      (e.altKey &&
        ![
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'KeyA',
          'KeyD',
          'KeyW',
          'KeyS',
          'Space',
          'KeyQ',
          'KeyE',
          'KeyZ',
          'KeyX',
        ].includes(e.code))
    )
      return
    // The numeric keypad also reports Delete with Num Lock off.
    const k = e.key === 'Delete' ? 'Delete' : e.code
    if(view.hd && view.lighting.key(k,e.repeat)) {e.preventDefault();return}
    if(k==='F4') {
      e.preventDefault()
      if(!e.repeat) pushReadout.toggle()
      return
    }
    if(k==='Tab' || k==='F2') {
      e.preventDefault()
      if(!e.repeat) k==='Tab'?changeCab():wayfinding.toggle()
      return
    }
    if (walker) {
      const bind={KeyP:'pause',KeyH:'help',KeyO:'setup',KeyM:'mute',KeyT:'rate',F3:'showPerformance',
        Backspace:'reset', Delete:'reset'}
      if (k==='Escape' && wayfinding.expanded) wayfinding.toggle()
      if (bind[k] || k==='KeyU' || k==='Space' || k.startsWith('Arrow') || k.startsWith('Shift') || ['KeyW','KeyA','KeyS','KeyD'].includes(k)) {
        e.preventDefault()
        if (!e.repeat) {
          if(bind[k]) $(bind[k]).click()
          else if(k==='KeyU') document.body.classList.toggle('clean')
          else if(!paused) keys.add(k)
        }
      }
      return
    }
    if(k==='Escape' && wayfinding.expanded){wayfinding.toggle();return}
    if(sim.picker&&!e.altKey){
      if (k === 'KeyL') {
        e.preventDefault()
        if (!e.repeat) holdPedal('keyboard', true)
        return
      }
      const a={KeyK:'wire',KeyQ:'gate',KeyE:'collect',KeyX:'tether',KeyZ:'console',ArrowLeft:'opposite',ArrowRight:'rack'}[k]
      if(a){
        e.preventDefault()
        if(!e.repeat){
          if(!paused && (a==='gate'||a==='collect'))reachButtons.press(sim,k,false)
          pickerAction(a)
        }
        return
      }
    }
    // A held look, pedal or strafe key must be released before it can
    // operate the hydraulics or steer a different truck after boarding.
    if (e.repeat && !keys.has(k) && (k.startsWith('Arrow') || k==='KeyA' || k==='KeyD' || k==='KeyL')) {e.preventDefault();return}
    if (k === 'End' && view.mode === 'Cab') {
      e.preventDefault()
      if (!e.repeat && !sim.tip) view.cabTurn.flip(view)
      return
    }
    if (k === 'F3') {
      e.preventDefault()
      if (!e.repeat) $('showPerformance').click()
      return
    }
    if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault()
      if (!e.repeat) $('reset').click()
      return
    }
    if (k === 'Space') {
      // A brief tap can arrive entirely between two rendered frames.
      touchControls?.cancelTravel()
      brakePending = !paused
      travel.tare(travel.y)
      travel.draw(sim)
    }
    if(usb.input && ['KeyW','KeyS','ArrowUp','ArrowDown'].includes(k)){
      e.preventDefault()
      return
    }
    if(!e.repeat && (k==='ArrowUp'||k==='ArrowDown')){
      keyboardLift=k==='ArrowUp'?1:-1
      pulseLeft=TPS/15
    }
    if (k === 'KeyW' || k === 'KeyS') {
      // Only a fresh keydown in keyboard mode may take the travel handle.
      // Ignore repeats even if J or Esc released capture with W/S still down.
      e.preventDefault()
      if (travel.on || e.repeat) return
    }
    if (k === 'Escape' && travel.on && !e.repeat) travel.off()
    if (driveKeys.includes(k) || k.startsWith('Shift')) {
      e.preventDefault()
      if (reachButtons.press(sim, k, e.repeat)) return
      if (scripted && !k.startsWith('Shift')) {
        scripted = false
        toast('Manual control')
      }
      if (!e.repeat && (k === 'KeyD' || k === 'KeyA')) lastSteer = k === 'KeyD' ? 1 : -1
      keys.add(k)
      if (!e.repeat) recordSteering(e)
      if (k === 'KeyF') sim.centring = true
      if (k === 'KeyL') manualLevel = true
    }
    if (e.repeat) return
    if (k === 'Digit6' || k === 'Numpad6') {
      if (view.mode !== 'Orbit') chooseCam('Orbit')
      setDetail(view,view.detail===(sim.picker?12:10)?0:!sim.dock&&!sim.picker&&view.detail===7?10:view.detail+1)
    }
    if (k==='Escape' && view.detail>=0) setDetail(view,-1)
    if (k === 'Digit5' || k === 'Numpad5') switchBlades()
    if (k === 'KeyC') {
      const available = sim.picker ? cams.filter(c=>c!=='Forks') : cams
      chooseCam(available[(available.indexOf(view.mode)+1)%available.length])
    }
    if (/^(Digit|Numpad)[1-4]$/.test(k)) chooseCam(cams[Number(k.at(-1)) - 1])
    if (k === 'KeyU') document.body.classList.toggle('clean')
    const bind = {
      F6:'clockButton',
      F9:'usbToggle',
      KeyR:'strainToggle',
      KeyP: 'pause',
      KeyY: 'steerMode',
      KeyK: sim.picker ? '' : 'monitor',
      KeyN: 'discToggle',
      Home: 'centreEye',
      Period: 'step',
      F8: 'recover',
      KeyG: e.shiftKey ? 'cargoCog' : 'mark',
      Enter: sim.flex.clamp ? 'gripButton' : '',
      NumpadEnter: sim.flex.clamp ? 'gripButton' : '',
      KeyO: 'setup',
      KeyI: e.shiftKey ? 'massView' : 'numbers',
      KeyM: 'mute',
      KeyV: e.shiftKey ? 'batteryTab' : 'wheelView',
      KeyJ: 'mouseDrive',
      Escape: 'dismissInspect',
      KeyH: 'help',
      KeyT: 'rate',
    }
    if (bind[k]) {
      e.preventDefault()
      $(bind[k]).click()
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyL') holdPedal('keyboard')
    if (keys.delete(e.code) && !walker) recordSteering(e)
  })
  window.addEventListener('blur', () => {
    clearKeys()
    if(comparison?.active) comparison.abort()
    if (!modal() && sim) pause(true)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(true)
  })
}
const loader = text=>{ $('bootStep').textContent=text }
const stage = async text=>{
  loader(text)
  await new Promise(resolve=>setTimeout(resolve,20))
}
let hdStartTime
function showHDStart(){
  hdStartTime=performance.now()
  preparingHD=true
  $('boot').hidden=false
  $('bootHelp').textContent='The clock is stopped while the warehouse loads. Six hidden camera views help smooth out your first look around.'
}
async function prepareHD(){
  const depot=view.depot
  if(depot.sim?.stock!==sim.stock){
    await stage('Stacking pallets…')
    let last=performance.now()
    for(const part of depot.stockBatches(sim)){
      if(performance.now()-last<32)continue
      loader(part===1?'Grouping visible freight…':'Stacking pallets · '+Math.round(100*part)+'%')
      await new Promise(resolve=>setTimeout(resolve,0))
      last=performance.now()
    }
    depot.rev=sim.revision
    depot.motion=undefined
  }
  if(view.fleet?.active){
    await stage('Filling the parking spots…')
    view.parked.update(view.fleet.units,view.fleet.active,sim.o)
  }
  await stage('Positioning the cameras…')
  view.draw(sim,gauges,true)
  await warmShaders(view,loader)
  await stage('Drawing your first view…')
  // Draw before starting the clock. A slow initial upload must never
  // become the first half-second of vehicle motion.
  view.dirty=true
  draw()
  loader('Waiting for the GPU to finish that first view…')
  await waitForGPU(view.ren)
  view.hdPreparationMs=Math.round(performance.now()-hdStartTime)
  clearKeys()
  bank=previous=0
  preparingHD=false
}
async function startFromSetup(conf) {
  // New docks, attachments and spawn points can reveal previously culled
  // surfaces even when Setup keeps the truck and graphics preset.
  const unchanged=view.hd && view.current?.cfg.truck===conf.truck &&
    ['spawn','dockDoor','attachment','kind'].every(key=>runConfig?.[key]===conf[key])
  if(!conf.hd || conf.low || unchanged)return start(conf)
  showHDStart()
  try {
    await stage('Setting up the warehouse…')
    start(conf)
    await prepareHD()
  } catch(e){preparingHD=false;error(e)}
}
// A preview can start in a small or hidden frame. Pick graphics quality
// before constructing any of the large textures or initial drawing buffers.
const startLow =
  touch || window.self !== window.top || location.hash === '#low' || /-Low\.html$/i.test(location.pathname)
quickStart(({truck, mass, spawn, snow, autoLook, graphics, dockDoor, hdPixels}) => {
  const low=graphics==='low', hd=graphics==='hd'
  $('bootStep').textContent = low ? 'Heating up the CPU · Building the warehouse in Low…' : 'Heating up the CPU · Building the warehouse…'
  if(hd)showHDStart()
  setTimeout(async () => {
    try {
      const scene = $('scene')
      view = hd ? await View.startHD(scene, $('marks'), touch, stage, hdPixels) : new View(scene, $('marks'), low, touch)
      if(hd)await stage('Preparing controls and instruments…')
      scene.addEventListener('webglcontextlost', () => {
        pause(true)
        $('error').textContent =
          'The graphics context was lost. The simulator is paused while the browser restores it. If this persists, reopen the downloaded file in Low graphics.'
        $('error').hidden = false
      })
      scene.addEventListener('webglcontextrestored', () => {
        view.dirty = true
        $('error').hidden = true
        $('error').textContent = ''
        toast('Graphics restored · P to resume')
      })
      wire()
      if (touch) touchControls = wireTouch({
        view, inspector, gauges:()=>gauges, icon:ico, release:releaseControls,
        pedal:down=>holdPedal('touch',down),
        pick:id=>pickerAction('collect',id),
        showGraphs:()=>hud(sim,history,preview,assess(sim,preview),trailStart,gauges),
        cancelWheel:()=>disc.cancel(),
        takeTravel:()=>{ if (scripted) { scripted=false; toast('Manual control') } },
        canDrive:()=>!walker && !sim.tip && !usb.input && !travel.on && !keys.has('Space') &&
          !(sim.picker && (sim.gateOpen || sim.gateFraction || !sim.tethered)),
        blocked:()=>paused || modal() || comparison.active,
        state:()=>({sim, walker, paused})
      })
      document.fonts.ready.then(() => (view.dirty = true))
      const spec = specFor({truck})
      view.cabProfiles.setLaunchLook(truck, autoLook)
      if(hd)await stage('Starting the truck and setting up the lights…')
      start({
        ...def,
        truck, spawn, mass, snow,
        low, hd, dockDoor, hdPixels,
        battery: spec.battery,
        carriage: spec.carriage,
        height: mass > def.palletKg ? 0.34 : 0.17,
        deadman: 'immediate',
        coast: savedCoast(),
        tillerRatio: savedTillerRatio(truck),
      })
      if(hd)await prepareHD()
      else loader('Drawing the first frame…')
      document.body.dataset.ready = 'yes'
      requestAnimationFrame(frame)
    } catch (e) {
      error(e)
    }
  }, 35)
}, startLow ? 'low' : 'standard')
