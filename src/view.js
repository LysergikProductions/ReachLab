import { HDResolution } from './hdResolution.js'
import { HDLighting } from './hdLighting.js'
import { wireCabProfiles } from './cabProfiles.js'
import { aisleOrbit } from './aisleOrbit.js'
import { bayLocal, bayWorld, bayYaw, cabinetCentre, bankLength, bankDepth } from './bayLayout.js'
import { fragmentMesh } from './crackArt.js'
import { setDetail, panDetail, aimDetail, drawDetail, surfaceFinish, updateFinish } from './walkaround.js'
import { floorHeight } from './dockSurface.js'
import { CabTurn, travelPose, rearEye, rearPitch, pickerTipPitch, pickerPose } from './cabTurn.js'
import { mastExtension } from './mast.js'
import { CabMonitor, homeEye, lean, forkCamera, forkLens, emptyForks, placeInCab } from './cab.js'
import { CabSight } from './cabSight.js'
import * as T from 'three'
import { V, pi } from './art.js'
import { Depot } from './depot.js'
import { DockSpot } from './dockSpot.js'
import { Vehicle } from './truck.js'
import { ParkedArt } from './parked.js'
import { chargerArt } from './chargerArt.js'
import { truck as spec, clamp, DEG, rackRuns, rackRows, warehouse } from './spec.js'
import { face, forkRot } from './inertia.js'
import { tipLocal, drop, sideBend, shortening, bladeEnd, bladeStation } from './flex.js'
import { chepStack } from './loadScale.js'
import { LoadMarker } from './loadMarker.js'
import { captureContact, drawContact, setMark, station } from './bladeReadout.js'
const up = new V(0, 1, 0),
  ahead = new V(0, 0, -1)
// Side-on from the aisle, clear of the other mast and the charger.
const lateral=bayWorld(13.95,14.50), rear=bayWorld(3.25,13.85)
const endLiftView = s => s?.cfg?.spawn === 'endLift' && !s.dock &&
  Math.hypot(s.o.x-lateral.x, s.o.z-lateral.z) < 1.2 && Math.sin(s.yaw()-bayYaw) > .92
const rearLiftView = s => s?.cfg?.spawn === 'endLift' && !s.dock &&
  Math.hypot(s.o.x-rear.x, s.o.z-rear.z) < 1.55 && Math.cos(s.yaw()-bayYaw) > .92
export class View {
  static async startHD(canvas, overlay, touch, stage, hdPixels) {
    const scene=new T.Scene()
    const depot=new Depot(scene,false,touch,true)
    await stage('Bolting the truck together…')
    const truck=new Vehicle(scene)
    await stage('Connecting the cameras…')
    return new View(canvas,overlay,false,touch,{scene,depot,truck,hdPixels})
  }
  constructor(canvas, overlay, low = false, touch = false, prepared = null) {
    this.touch = touch
    this.el = canvas
    this.over = overlay
    this.g = overlay.getContext('2d')
    const ren = (this.ren = new T.WebGLRenderer({
      canvas,
      antialias: !low,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    ren.shadowMap.enabled = !low
    ren.shadowMap.type = T.PCFSoftShadowMap
    const scene = (this.scene = prepared?.scene ?? new T.Scene())
    scene.background = new T.Color(0xd3dfe9)
    scene.fog = new T.FogExp2(0xd4dfeb, 0.0095)
    const hemi = new T.HemisphereLight(0xe6eeff, 0xbfc3bc, 1.95)
    scene.add(hemi)
    const sun = (this.sun = new T.DirectionalLight(0xfff5df, 2.46))
    sun.castShadow = true
    scene.add(sun, sun.target)
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.011
    sun.shadow.bias = -0.00017
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 48 })
    sun.shadow.camera.updateProjectionMatrix()
    const fill = new T.DirectionalLight(0xe1edff, 0.86)
    fill.position.set(-5, 4, 6)
    scene.add(fill)
    this.hemi=hemi
    this.fill=fill
    this.hd=!!prepared
    this.hdPixels=prepared?.hdPixels || 'native'
    this.resolution=new HDResolution()
    this.workLights=false
    this.cam = new T.PerspectiveCamera(42, 1, 0.026, 185)
    this.depot = prepared?.depot ?? new Depot(scene, low, touch)
    this.truck = prepared?.truck ?? new Vehicle(scene)
    this.parked = new ParkedArt(scene,this.truck)
    this.chargers = chargerArt(scene, touch)
    this.detail = -1
    surfaceFinish(this)
    this.mode = 'Cab'
    this.mark = true
    this.showCargoCog = true
    this.loadMarker = new LoadMarker()
    this.showLoad = true
    this.cabTurn = new CabTurn()
    this.sight = new CabSight()
    this.cabProfiles = wireCabProfiles(this)
    this.wireFov()
    this.wireCabOption('autoSight', () => {
      this.sight.reset()
      this.sight.status(this)
    }, true)
    this.wireCabOption('followForkTilt')
    this.wireCabOption('showForkZero')
    this.wireForkMonitor()
    this.low = low
    this.reset()
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.monitor = new CabMonitor(this)
    canvas.addEventListener('contextmenu', (e) => {
      if (this.mode === 'Cab' || this.detail>=0) e.preventDefault()
    })
    canvas.addEventListener('pointerdown', (e) => {
      if (this.walker || this.mouseTravel || document.pointerLockElement === canvas) return
      if (e.button !== 0 && !((this.mode === 'Cab' || this.detail>=0) && e.button === 2)) return
      canvas.setPointerCapture(e.pointerId)
      this.drag = e.button === 2 ? 'head' : 'look'
      this.px = e.clientX
      this.py = e.clientY
      this.clickedMonitor = e.button === 0 && this.monitor.hit(this.px, this.py)
      this.cargoClick = this.detail<0 && this.showCargoCog && (this.mode === 'Orbit' || this.mode === 'Overhead')
    })
    canvas.addEventListener('pointermove', (e) => {
      if (this.walker || this.mouseTravel || document.pointerLockElement === canvas) return
      if (!this.drag) {
        canvas.style.cursor = this.monitor.hit(e.clientX, e.clientY) || (this.hd&&this.lighting.hit(e.clientX,e.clientY)) ? 'pointer' : ''
        return
      }
      const x = e.clientX - this.px,
        y = e.clientY - this.py
      // Ignore small finger movements while tapping the in-world camera.
      if (this.clickedMonitor && x * x + y * y < 36) return
      if (this.cargoClick && x * x + y * y < 9) return
      this.cargoClick = false
      this.px = e.clientX
      this.py = e.clientY
      if (x || y) this.clickedMonitor = false
      this.dragBy(x, y, this.drag === 'head')
    })
    canvas.addEventListener('pointerup', (e) => {
      if (this.walker || this.mouseTravel) return
      if (this.clickedMonitor && this.monitor.hit(e.clientX, e.clientY)) this.monitor.cycle(true)
      if (
        this.cargoClick &&
        this.current &&
        this.showCargoCog &&
        this.drag === 'look' &&
        e.button === 0 &&
        Math.hypot(e.clientX - this.px, e.clientY - this.py) < 3
      ) {
        this.loadMarker.pick(this, e.clientX, e.clientY)
      }
      this.cargoClick = false
      this.clickedMonitor = false
    })
    canvas.addEventListener('lostpointercapture', () => {
      this.drag = false
      this.clickedMonitor = false
      this.cargoClick = false
    })
    canvas.addEventListener('dblclick', (e) => {
      if (!this.walker && !this.mouseTravel && !this.monitor.hit(e.clientX, e.clientY)) {
        this.loadMarker.pin = null
        if (this.detail>=0) return setDetail(this,this.detail)
        if (this.mode === 'Cab') {
          this.cabTurn.cancel()
          this.sight.reset()
        }
        this.reset()
      }
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        if (this.walker) return
        if (this.mode === 'Cab') {
          this.cabTurn.cancel()
          if (e.altKey && this.autoSight && e.deltaY) this.sight.release()
        }
        if (this.mode === 'Cab' && e.altKey) {
          lean(this.eye, 0, -e.deltaY * 0.00026, 0, 0)
          this.showEye()
          return
        }
        if (e.deltaY) this.releaseOrbit()
        this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.001), 0.28, 3.4)
      },
      { passive: false },
    )
  }
  setHD(enabled,mode=this.hdPixels){
    const changed=mode!==this.hdPixels
    this.hdPixels=mode
    if(this.hd===enabled && (!enabled || this.lighting)){
      if(enabled && changed)this.configureHD()
      return
    }
    if(enabled&&this.low){
      this.low=false
      this.resize()
    }
    this.hd=enabled
    this.lighting??=new HDLighting(this)
    this.lighting.enable(enabled)
    this.configureHD()
  }
  configureHD(){
    this.scalePending=false
    this.resolution.configure(this.w*this.dpr,this.h*this.dpr,this.hd ? this.hdPixels : 'native')
    this.applyScale()
  }
  applyScale(){
    const factor=this.resolution.scale
    const ratio=this.dpr*factor
    if(this.ren.getPixelRatio()!==ratio || this.el.width!==Math.floor(this.w*ratio) || this.el.height!==Math.floor(this.h*ratio))
      this.ren.setDrawingBufferSize(this.w,this.h,ratio)
    const label=document.getElementById('hdScale')
    label.hidden=!this.hd
    label.textContent='HD '+Math.round(factor*100)+'%'
    label.title=this.el.width+' × '+this.el.height+' pixels'
    this.dirty=true
  }
  toggleWork(){
    if(!this.hd||!this.current?.dock||this.walker||this.lampUI.blocked())return
    this.workLights=!this.workLights
    this.lampUI.toast('Work lights · '+(this.workLights?'On':'Off'))
    this.dirty=true
  }
  installLampControls(toast,selectedDoor,blocked){
    this.lampUI={toast,selectedDoor,blocked}
    const el=id=>document.getElementById(id)
    el('workLamp').onclick=()=>this.toggleWork()
    el('lampPanel').addEventListener('doorselect',()=>{if(this.hd)this.lighting.sync()})
    el('dockPower').onclick=()=>this.lighting.adjust(this.lighting.activeDoor(),null)
    el('dockAim').oninput=e=>this.lighting.adjust(this.lighting.activeDoor(),e.target.valueAsNumber)
    this.el.addEventListener('pointerdown',e=>{
      if(!this.hd||e.button!==0||this.mouseTravel||document.pointerLockElement||blocked())return
      if(!this.lighting.hit(e.clientX,e.clientY))return
      e.stopImmediatePropagation()
      e.preventDefault()
      this.toggleWork()
    },true)
  }
  wireCabOption(name, changed, initial = false) {
    const key = 'reachlab.' + name
    const controls = [name, name + 'Quick'].map((id) => document.getElementById(id))
    const apply = (enabled) => {
      this[name] = enabled
      changed?.(enabled)
      for (const box of controls) box.checked = enabled
      this.dirty = true
    }
    let enabled = initial
    try {
      const stored = localStorage.getItem(key)
      if (stored !== null) enabled = stored === 'true'
    } catch {}
    apply(enabled)
    for (const box of controls) {
      box.onchange = () => {
        apply(box.checked)
        try {
          localStorage.setItem(key, String(box.checked))
        } catch {}
      }
    }
  }
  wireForkMonitor() {
    const key = 'reachlab.forkPreviewLimit'
    const sliders = ['forkPreviewLimit', 'forkPreviewLimitQuick'].map(id => document.getElementById(id))
    const apply = (speed) => {
      this.forkPreviewLimit = speed
      const label = speed.toFixed(1) + ' km/h'
      for (const field of sliders) {
        field.value = speed
        field.setAttribute('aria-valuetext', label)
        document.getElementById(field.id + 'Value').textContent = label
      }
      this.monitor?.preferencesChanged?.()
      this.dirty = true
    }
    const [first] = sliders
    try {
      const saved = Number(localStorage.getItem(key))
      if (saved >= +first.min && saved <= +first.max) first.value = saved
    } catch {}
    apply(first.valueAsNumber)
    for (const field of sliders) {
      field.oninput = () => {
        apply(field.valueAsNumber)
        try {
          localStorage.setItem(key, field.value)
        } catch {}
      }
    }
    this.wireCabOption('separateForkMonitor', separate => {
      for (const field of sliders) field.disabled = separate
      this.monitor?.preferencesChanged?.()
    })
  }
  setCabFov(value) {
    const picker = this.current?.picker
    const pose = this.mode === 'Cab' ? this : this.cabPose
    const rest = !picker && travelPose(this.current, this.cabFov)
    const tips = picker && this.mode === 'Cab' && this.look === 0 && this.tilt === pickerTipPitch(this.cabFov, this.h)
    const rear = !picker && this.mode === 'Cab' && this.look === Math.PI && this.tilt === rearPitch(this.cabFov)
    this.cabFov = clamp(Math.round(value), 40, 105)
    if (this.mode === 'Cab') this.zoom = 1
    if (rest && pose?.look === rest.look && pose.tilt === rest.tilt)
      pose.tilt = travelPose(this.current, this.cabFov).tilt
    if (rear) this.tilt = rearPitch(this.cabFov)
    if (tips) {
      this.tilt = pickerTipPitch(this.cabFov, this.h)
      if (this.pickerTrack) this.pickerTrack.tilt = this.tilt
    }
    if (this.cabTurn.motion) {
      this.cabTurn.motion.zoom = 1
      const motion = this.cabTurn.motion
      if (!picker && motion.direction > 0) motion.pitch = travelPose(this.current, this.cabFov).tilt
      if (!picker && motion.direction < 0) motion.pitch = rearPitch(this.cabFov)
      if (picker && motion.direction > 0 && !motion.manual) motion.pitch = pickerTipPitch(this.cabFov, this.h)
    }
    if (this.cabPose) this.cabPose.zoom = 1
    this.dirty = true
  }
  wireFov() {
    const el = (id) => document.getElementById(id)
    this.showFov = (open) => {
      el('fovPanel').hidden = !open
      if (open && !this.current?.picker) this.sight.status(this)
      el('fovButton').setAttribute('aria-expanded', String(open))
    }
    el('fovButton').onclick = () => this.showFov(el('fovPanel').hidden)
    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#fovButton,#fovPanel')) this.showFov(false)
    })
    document.addEventListener('keydown', (e) => {
      if (['Escape', 'KeyJ', 'KeyO', 'KeyH'].includes(e.code)) this.showFov(false)
    })
  }
  releaseOrbit() {
    if (this.mode === 'Orbit' && this.detail < 0) this.orbitHome = false
  }
  dragBy(x, y, head = false) {
    if (this.mode === 'Cab' && (x || y)) {
      this.cabTurn.cancel()
      if (this.autoSight) this.sight?.release()
    }
    if (head && this.detail>=0) return panDetail(this,x,y)
    if (head && this.mode === 'Cab') {
      lean(this.eye, x * 0.0013, -y * 0.0013, this.tilt, this.look)
      this.showEye()
    } else if (this.mode === 'Cab' || this.mode === 'Forks') {
      this.look -= x * 0.005
      this.tilt = clamp(this.tilt - y * 0.005, -1.48, 1.554)
    } else {
      if (x || y) this.releaseOrbit()
      this.az -= x * 0.007
      this.elv = clamp(this.elv + y * 0.005, this.detail>=0 ? -1.563 : 0.035, this.detail>=0 ? 1.563 : 1.53)
    }
  }
  showEye() {
    const note = document.getElementById('headPosition'),
      d = this.eye.clone().sub(homeEye())
    // Report the lean in the same axes as the operator's travel controls.
    if (this.current?.picker) { d.x = -d.x; d.z = -d.z }
    const mm = (n) => Math.round(Math.abs(n) * 1000)
    note.textContent =
      'Eye ' +
      (this.current ? placeInCab(this.eye.clone(), this.current) : this.eye).y.toFixed(2) +
      ' m   ·   ' +
      mm(d.x) +
      ' mm ' +
      (d.x < 0 ? 'left' : 'right') +
      '   ·   ' +
      mm(d.z) +
      ' mm ' +
      (d.z < 0 ? 'forward' : 'back')
    note.hidden = false
    clearTimeout(this.timeout)
    this.timeout = setTimeout(() => (note.hidden = true), 1350)
    this.dirty = true
  }
  resetPickerEye() {
    Object.assign(this, pickerPose(this, -1))
    this.trackPicker(-1)
    this.zoom = 1
    this.cabTurn.reset(0, -1)
  }
  trackPicker(direction, manual = false) {
    this.pickerTrack = manual && direction < 0 ? null :
      {direction, manual, look:this.look, tilt:this.tilt, eye:this.eye.clone()}
  }
  followPicker(s) {
    const prior = this.pickerTrack
    if (!prior || this.cabTurn.motion || s.tip || s.gateOpen || !this.autoLook) return
    // A manual pan or lean owns the view until the next travel turn or Home.
    if (this.look !== prior.look || this.tilt !== prior.tilt || !this.eye.equals(prior.eye)) {
      this.pickerTrack = null
      return
    }
    // The rack can change at constant lift, even with wire guidance off.
    const pose = pickerPose(this, prior.direction, prior.manual)
    if (pose.look === prior.look && pose.tilt === prior.tilt && pose.eye.equals(prior.eye)) return
    Object.assign(this, pose)
    this.trackPicker(prior.direction, prior.manual)
  }
  pickerGlance(action) {
    // Leave the travel lean for the centred detail views. Keep a lean
    // that the operator has set manually.
    if (this.eye.equals(this.pickerTrack?.eye ?? travelPose(this.current).eye)) this.eye = homeEye()
    this.pickerTrack = null
    if (action === 'console') this.cabTurn.reset(0, -1)
    else this.cabTurn.glance(this.current)
    this.look = action === 'console' ? Math.PI : action === 'rack' ? Math.PI / 2 : -Math.PI / 2
    this.tilt = action === 'console' ? -.66 : -.32
    this.dirty = true
  }
  resetEye() {
    this.cabTurn.cancel()
    const above = this.sight.weight > 0
    this.sight.reset()
    if (this.current?.picker) this.resetPickerEye()
    else {
      const pose = travelPose(this.current, this.cabFov)
      this.eye = pose.eye
      if (!this.autoSight || !above || Math.cos(this.look) < 0) {
        this.look = pose.look
        this.tilt = pose.tilt
      } else this.look = Math.atan2(Math.sin(this.look), Math.cos(this.look))
      this.cabTurn.reset()
    }
    if (this.autoSight) {
      this.dirty = true
      document.getElementById('headPosition').hidden = true
    } else this.showEye()
  }
  reset() {
    this.dirty = true
    document.getElementById('headPosition').hidden = true
    this.az = this.mode === 'Overhead' ? 0 : 0.95
    this.elv = this.mode === 'Overhead' ? 1.566 : 0.226
    if (this.mode === 'Cab' && this.current?.picker) this.resetPickerEye()
    else {
      const rear = this.mode === 'Cab' && this.autoLook && this.cabTurn.direction < 0
      if (rear) Object.assign(this, {eye:rearEye(), look:Math.PI, tilt:rearPitch(this.cabFov)})
      else if (this.mode === 'Cab') Object.assign(this, travelPose(this.current, this.cabFov))
      else Object.assign(this, {eye:homeEye(), look:0, tilt:this.mode === 'Forks' ? 0 : -.055})
      this.zoom = 1
    }
    if (this.mode === 'Orbit') {
      this.orbitHome = null
      this.batteryBayOrbit(this.current)
    }
    if (this.mode === 'Blades') {
      const side = endLiftView(this.current)
      const rearLift = rearLiftView(this.current)
      this.az = rearLift ? -1.40 : side ? 1.40 : 2.16
      this.elv = side || rearLift ? .17 : .215
      this.zoom = side || rearLift ? 1.15 : 1
    }
  }
  batteryBayOrbit(s) {
    if (endLiftView(s) || rearLiftView(s)) {
      this.az = (rearLiftView(s) ? -1.42 : 2.903) + bayYaw - s.yaw()
      this.elv = .065
      this.zoom = .84
      return true
    }
    const pos=s?.o && bayLocal(s.o.x,s.o.z)
    if(pos && pos.x > 1.8 && pos.x < 14.7 && pos.z > 12 && pos.z < 16.1){
      // The standard rear three-quarter angle points through the charger.
      // Start outside the row, looking back down the forks at the cab.
      this.az = (pos.x < 8.25 ? -2.63 : 2.63) + bayYaw - s.yaw()
      this.elv = .38
      return true
    }
    return false
  }
  setMode(n) {
    this.cargoClick = false
    if (this.mode === 'Cab' && n === 'Cab') this.cabTurn.cancel()
    if (this.mode === 'Cab' && n !== 'Cab') {
      this.cabPose = { eye: this.eye.clone(), look: this.look, tilt: this.tilt, zoom: this.zoom, pickerTrack: this.pickerTrack }
    }
    this.mode = n
    // Hide measurement overlays immediately when returning to a live camera.
    this.over.hidden = n === 'Cab' || n === 'Forks'
    document.body.classList.toggle('bladeView', n === 'Blades')
    document.body.classList.toggle('cabview', n === 'Cab')
    this.showFov(false)
    document.getElementById('fovButton').hidden = n !== 'Cab'
    document.getElementById('discToggle').hidden = n !== 'Cab'
    const picker = !!this.current?.picker
    document.getElementById('monitor').hidden = n !== 'Cab' || picker
    document.getElementById('forkMonitorQuick').hidden = picker
    for (const id of ['followForkTiltQuick', 'showForkZeroQuick'])
      document.getElementById(id).closest('label').hidden = picker
    document.getElementById('centreEye').hidden = n !== 'Cab'
    this.el.style.cursor = ''
    // A saved cab already has a direction latch. Resetting it here would
    // discard a step in progress or restart a turn after a manual glance.
    if (n === 'Cab' && this.cabPose) {
      this.dirty = true
      Object.assign(this, this.cabPose)
      this.cabPose = null
    } else this.reset()
    if (n === 'Cab' && picker) this.cabTurn.throughGate(this)
  }
  resize() {
    this.dirty = true
    // A mobile address bar can resize the canvas over many frames. Only
    // invalidate lighting programs when the graphics preset has changed.
    const lightingChanged = !this.touch || this.lastLow !== this.low
    this.lastLow = this.low
    if (lightingChanged) updateFinish(this)
    this.depot.setGraphics(this.low)
    this.w = Math.max(1, this.touch ? this.el.clientWidth : innerWidth)
    const previousHeight = this.h
    this.h = Math.max(1, this.touch ? this.el.clientHeight : innerHeight)
    if (this.current?.picker) {
      const pitch = pickerTipPitch(this.cabFov, this.h)
      const pose = this.mode === 'Cab' ? this : this.cabPose
      if (pose?.look === 0 && pose.tilt === pickerTipPitch(this.cabFov, previousHeight)) {
        pose.tilt = pitch
        if (pose.pickerTrack) pose.pickerTrack.tilt = pitch
      }
      const turn = this.cabTurn.motion
      if (turn && !turn.manual && turn.direction > 0) turn.pitch = pitch
    }
    this.dpr = Math.min(devicePixelRatio || 1, this.low ? 1 : 1.5)
    const scale = this.dpr * (this.low ? .79 : 1)
    const pixels = this.touch && this.low ? Math.min(scale, Math.sqrt(900000 / (this.w * this.h))) : scale
    if(this.hd)this.configureHD()
    else {
      this.ren.setPixelRatio(pixels)
      this.ren.setSize(this.w, this.h, false)
    }
    this.over.width = this.w * this.dpr
    this.over.height = this.h * this.dpr
    this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.ren.shadowMap.enabled = !this.low
    if (lightingChanged) this.scene.traverse((m) => {
      if (m.material) m.material.needsUpdate = true
    })
  }
  camera(s) {
    if (this.current !== s || !s.tip) this.stableYaw = s.yaw()
    this.current = s
    const cam = this.cam,
      yaw = this.stableYaw,
      cab = this.mode === 'Cab',
      fork = this.mode === 'Forks',
      liveFork = fork && emptyForks(s),
      top = this.mode === 'Overhead'
    // Opening telemetry must not shift either physical sight line.
    const centred = cab || liveFork
    const inset = centred ? 0 : document.querySelector('#telemetry').getBoundingClientRect().width
    const left = centred ? 0 : document.getElementById('inspector').getBoundingClientRect().width
    const right = inset > 0 ? inset + 12 : 0
    const bias = right - left
    cam.near = liveFork ? forkLens.near : .026
    cam.far = liveFork ? forkLens.far : 185
    if(this.detail>=0 && this.mode==='Orbit') {
      aimDetail(this,s,bias,left,right)
      this.depot.frameTrailers(this.mode,cam.position,this.detailTarget)
      return
    }
    const dock = s.cfg.truck === '4250'
    const height = Math.max(s.picker?s.h+2.159:dock ? Math.max(2.235, s.h + s.spec.extended - s.spec.lift) : 0, (s.spec || spec).collapsed + mastExtension(s))
    let target
    cam.up.set(0, 1, 0)
    if (cab || fork) {
      if (fork) forkCamera(s, cam, this.tilt, this.look, this.followForkTilt)
      else {
        if (s.picker) this.followPicker(s)
        else this.sight?.apply(this, s)
        const d = new V(0, 0, -1).applyEuler(new T.Euler(this.tilt, this.look, 0, 'YXZ')).applyQuaternion(s.q)
        if(s.picker)d.applyQuaternion(s.q.clone().multiply(forkRot(s)).multiply(s.q.clone().invert()))
        cam.position.copy(s.world(placeInCab(this.eye.clone(), s)))
        cam.up.copy(up).applyQuaternion(s.picker?s.q.clone().multiply(forkRot(s)):s.q)
        target = cam.position.clone().add(d)
      }
      cam.fov = clamp((cab ? this.cabFov : liveFork ? forkLens.fov : 72) * this.zoom, 32, cab ? 110 : 103)
    } else if (this.mode === 'Blades') {
      const q = forkRot(s)
      const world = s.q.clone().multiply(q)
      const extra = (s.flex.length || spec.forkLength) - spec.forkLength
      const gripper = s.cfg.attachment === 'clamp'
      // Centre the longer shaft between heel and nose. On the drum
      // gripper the load hangs below the forks and past their tips.
      target = s.world(
        new V(0, gripper ? -0.15 : 0.068, gripper ? -0.84 : -0.5 - extra / 2).applyQuaternion(q).add(face(s)),
      )
      cam.up.set(0, 1, 0).applyQuaternion(world)
      cam.fov = 38
      const dist =
        (gripper ? 2.66 : 1.53 + extra) *
        this.zoom *
        Math.max(1, (1.46 * this.h) / Math.max(400, this.w - left - right))
      const az = this.az,
        el = this.elv
      const delta = new V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
      cam.position.copy(target).addScaledVector(delta.applyQuaternion(world), dist)
      cam.position.y = Math.max(0.07, cam.position.y)
    } else {
      // Keep the short truck's rear step clear of the speed readout on
      // laptop displays. Fade this offset out as the mast extends.
      const lowCab = dock && !top ? 0.136 * clamp(3.235 - height, 0, 1) : 0
      // Fit the rear spot and fork tips in the 4250 plan view. Ease
      // back to the mast pivot as the user zooms in to line up a pallet.
      const planOffset = top && dock ? 1.375 * T.MathUtils.smoothstep(this.zoom, .68, 1) : 0
      const point = s.world(new V(0, height * 0.465 - lowCab,
        s.picker ? -1.186 : dock ? -1.275 + planOffset : -0.996 - s.reach * 0.35))
      if (s.tip) point.y = Math.max(0.67, point.y)
      target = point
      cam.fov = top ? 42 : 43
      const radius = top ? Math.max(10.8, height + 6.3) : Math.max(dock ? 5.98 : 7.43, height * 1.98)
      const scale = Math.max(1, (this.h / Math.max(330, this.w - right - left)) * (left ? 0.95 : 1.22))
      if (!top && this.orbitHome !== false) {
        // Capture the setup preset once, after the starting scene has set
        // its angles. A drag or zoom continues from the displayed pose.
        this.orbitHome ??= {az:this.az, elv:this.elv, zoom:this.zoom}
        Object.assign(this, aisleOrbit(this.orbitHome, target, yaw, height, radius, scale, this.h))
      }
      const a = this.az + yaw,
        el = this.elv
      let distance = radius * this.zoom * scale
      const delta = new V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el))
      if (!top) {
        // Shorten the orbit arm before a wall or a rack crosses the view.
        const atBay = target.x < -12 && this.depot.trailers.some(t => Math.abs(target.z - t.centre) < 3.2)
        for (let i = 0; i < 100; i++) {
          const d = (distance * i) / 100,
            p = target.clone().addScaledVector(delta, d)
          if (p.x > warehouse.east-.43 || (p.x < -17.03 && !atBay) || p.z<warehouse.north+.4 || p.z>warehouse.south-.4 || p.y > 11.65) {
            distance = Math.max(1.05, d - 0.17)
            break
          }
          if (
            d > 0.94 &&
            ((p.y < 8.33 && rackRuns.some(([start,end])=>p.x > start-.26 && p.x < end+.26) &&
               rackRows.some(z=>Math.abs(z-p.z)<.81)) ||
             ((p.y < 2.4 || (p.y > 4.62 && p.y < 6.47)) &&
              Math.abs(p.x-cabinetCentre.x)<bankDepth/2+.2 && Math.abs(p.z-cabinetCentre.z)<bankLength/2+.15))
          ) {
            distance = Math.max(1.12, d - 0.14)
            break
          }
        }
      }
      cam.position.copy(target).addScaledVector(delta, distance)
      cam.position.y = Math.max(0.14, cam.position.y)
    }
    // Slice the overhead camera just under the first beam while a low
    // Dockstocker passes under it. Keep the truck, posts and any fallen
    // carts visible. Other cameras (including the fork monitor) stay intact.
    if (top && dock && height+s.o.y<2.94 && target.x< -9 && target.x> -23 && this.elv>1.559)
      cam.near=Math.max(.026,cam.position.y-3.03)
    if (!fork) cam.lookAt(target)
    cam.setViewOffset(this.w, this.h, bias * 0.5, centred ? 0 : -2, this.w, this.h)
    cam.updateMatrixWorld()
    this.depot.frameTrailers(this.mode, cam.position, target)
  }
  project(p) {
    const pt = p.clone().project(this.cam)
    if (pt.z < -1 || pt.z > 1) return null
    return [((pt.x + 1) * this.w) / 2, ((1 - pt.y) * this.h) / 2]
  }
  sampleBladeContact(s) {
    this.bladeContact = this.mode === 'Blades' ? captureContact(this.bladeContact, s) : null
  }
  bladeMarks(s, gauges) {
    const g = this.g,
      q = forkRot(s),
      f = face(s)
    const project = (v) => this.project(s.world(v.applyQuaternion(q).add(f)))
    g.save()
    const labels = []
    for (const side of [-1, 1]) {
      const x = side * s.spec.forkOffset
      const blade = side < 0 ? s.flex.left : s.flex.right
      const p = blade.plastic, fracture = p?.fracture
      const length = bladeEnd(blade)
      const actual = project(tipLocal(s, side)),
        nominal = project(new V(x, 0, -length)),
        base = project(new V(x, 0, -Math.min(length,0.025)))
      if (!base || !nominal || !actual) continue
      g.setLineDash([7, 5])
      for (const [color, weight] of [
        ['#101d26b0', 3],
        ['#abffec', 1.5],
      ]) {
        g.beginPath()
        g.moveTo(...base)
        g.lineTo(...nominal)
        g.lineWidth = weight
        g.strokeStyle = color
        g.stroke()
      }
      g.setLineDash([])
      const reading = side < 0 ? gauges.flex.left : gauges.flex.right
      const rest = !fracture?.broken && p && Math.hypot(p.tipX, p.tipY, p.tipZ || 0) >= .0000005
        ? project(new V(x + p.tipX, -p.tipY, -s.flex.length + (p.tipZ || 0))) : null
      // The live tip and the unloaded reference must use the same tick.
      // The separately configured carriage gauges keep their averaging.
      labels.push({ actual, rest, side, drop: blade.tip * 1000, fracture })
      const at = bladeStation(reading.at, length)
      if (this.showLoad && (s.load || s.focusBox) && reading.force > 1 && at !== null) {
        const pos = new V(x + sideBend(blade, at), -drop(blade, at),
          -at + shortening(blade, at))
        const point = project(pos.clone()),
          start = project(pos.clone().setY(pos.y + 0.08))
        if (point && start) {
          const [x, y] = point,
            dx = start[0] - x,
            dy = start[1] - y
          g.save()
          g.translate(x, y)
          g.rotate(Math.atan2(dy, dx) + pi / 2)
          const stem = 20 + 20 * Math.min(1, reading.force / 17000)
          g.lineJoin = 'round'
          g.lineWidth = 1.5
          g.strokeStyle = '#4b3422'
          g.fillStyle = '#ffca75'
          g.beginPath()
          g.moveTo(0, 0)
          g.lineTo(-7, -11)
          g.lineTo(-2.5, -11)
          g.lineTo(-2.5, -stem)
          g.lineTo(2.5, -stem)
          g.lineTo(2.5, -11)
          g.lineTo(7, -11)
          g.closePath()
          g.fill()
          g.stroke()
          g.restore()
        }
      }
    }
    this.sampleBladeContact(s)
    const contact = drawContact(g, this.bladeContact)
    const drive = document.getElementById('drive').getBoundingClientRect()
    const right = document.getElementById('telemetry').getBoundingClientRect().left || this.w
    const avoid = labels.flatMap(({actual,rest})=>rest?[actual,rest]:[actual])
      .map(([x,y])=>({left:x-10,right:x+10,top:y-10,bottom:y+10}))
    if (contact) {
      avoid.push(...contact.obstacles, { ...contact, right: contact.left + contact.width, bottom: contact.top + contact.height })
      g.beginPath()
      g.rect(0,0,this.w,this.h)
      g.rect(contact.left,contact.top,contact.width,contact.height)
      g.clip('evenodd')
    }
    avoid.push(drive)
    labels.sort((a, b) => a.actual[1] - b.actual[1])
    labels.forEach(({ actual: [x, y], side, drop, fracture }, i) => {
      if (x < 0 || x > right || y < 0 || y > this.h) return
      const value = (side < 0 ? 'L  ' : 'R  ') + (fracture?.broken ?
        'Broken · '+station(fracture) : (Math.abs(drop)<.05?0:drop).toFixed(1) + ' mm')
      g.font = '500 12px Plex,monospace'
      const w = g.measureText(value).width + 20
      // A bent tip can approach its callout or the other fork's marker.
      // Try either side, keeping the contact instrument readable.
      const sign = x > right * .5 ? -1 : 1
      for (const dy of [i ? 56 : -56, i ? -56 : 56, 0]) {
        const offset = dy ? 34 : w / 2 + 31
        const cy = clamp(y + dy, 112, this.h - 88)
        const cx = [sign,-sign].map(d=>clamp(x + d*offset, w/2+10, right-w/2-10))
          .find(c=>!avoid.some(b=>c+w/2+4>b.left && c-w/2-4<b.right && cy+17>b.top && cy-17<b.bottom))
        if (cx === undefined) continue
        avoid.push({left:cx-w/2,right:cx+w/2,top:cy-13,bottom:cy+13})
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x, y + Math.sign(dy) * 17)
        g.lineTo(cx, cy)
        g.lineWidth = 1.5
        g.strokeStyle = '#162831'
        g.stroke()
        g.fillStyle = '#13232ef7'
        g.beginPath()
        g.roundRect(cx - w / 2, cy - 13, w, 26, 6)
        g.fill()
        g.fillStyle = fracture?.broken ? '#ff9989' : '#9bfde5'
        g.textAlign = 'center'
        g.fillText(value, cx, cy + 4)
        break
      }
    })
    for (const {actual:[x,y],rest,fracture} of labels) {
      if (rest) setMark(g, ...rest)
      if (fracture?.broken) {
        g.beginPath()
        g.moveTo(x-5,y-5)
        g.lineTo(x+5,y+5)
        g.moveTo(x-5,y+5)
        g.lineTo(x+5,y-5)
        g.strokeStyle = '#162831'
        g.lineWidth = 4
        g.stroke()
        g.strokeStyle = '#ff9989'
        g.lineWidth = 2
        g.stroke()
        continue
      }
      g.fillStyle = '#9bfde5'
      g.strokeStyle = '#162831'
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(x, y, 3.8, 0, 2 * pi)
      g.fill()
      g.stroke()
    }
    g.restore()
  }
  walkFrame(s) {
    this.dockSpot?.off()
    this.looseSteel(s)
    const cam=this.cam
    this.depot.update(s)
    cam.near=.026
    cam.far=185
    this.monitor.rig.visible=false
    if (this.monitor.inset) this.monitor.inset.visible=false
    cam.up.set(0,1,0)
    cam.clearViewOffset()
    cam.fov=87
    cam.aspect=this.w/this.h
    this.walker.camera(cam)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.depot.frameTrailers('Walk',cam.position,null)
    this.chargers.update(this.fleet)
    this.parked.update(this.fleet.units,null,cam.position,cam,this.touch && this.low)
    const pos=this.sun.target.position
    pos.set(Math.round(cam.position.x*20)/20,1.8,Math.round(cam.position.z*20)/20)
    this.sun.position.copy(pos).add(new V(8.2,15,-4.7))
    if(this.hd)this.lighting.update(s)
    this.depot.visibility(cam)
    this.ren.render(this.scene,cam)
    this.g.clearRect(0,0,this.w,this.h)
  }
  // Detached steel belongs to the warehouse, independent of the truck
  // model currently selected. A fresh run owns a different fragment list.
  looseSteel(s){
    if(this.fragmentList!==s.fragments){
      for(const mesh of this.pieces||[]){
        this.scene.remove(mesh)
        mesh.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
      }
      this.fragmentList=s.fragments
      this.pieces=[]
    }
    for(let i=0;i<s.fragments.length;i++){
      const f=s.fragments[i]
      if(!this.pieces[i]){
        const mesh=fragmentMesh(f)
        this.scene.add(mesh)
        this.pieces.push(mesh)
      }
      const m=this.pieces[i]
      m.position.copy(f.o)
      m.quaternion.copy(f.q)
    }
  }
  draw(s, gauges = s, prepareOnly = false) {
    this.looseSteel(s)
    const inspect = this.mode === 'Blades'
    const partial = inspect && !s.load ? s.focusBox : null
    // An empty block pallet's open pockets are its own inspection view.
    const kind = (s.load || partial?.p)?.kind
    const exact = kind === 'drum' || kind === 'chep'
    // Hide only the layers supported by the truck. A lower stack stays
    // visible after an upper-layer pickup, even within the same lot.
    const column = kind === 'chep' && partial && !this.showLoad ? chepStack(s) : null
    const hidden = column ? new Set(column.map(item=>item.box)) : partial
    this.depot.update(s, exact && this.showLoad ? null : hidden)
    // Choose the active glass before painting this frame's instrument layout.
    this.monitor.place(s)
    this.truck.update(s, gauges)
    if (!this.hd && s.dock && !this.dockSpot) this.dockSpot = new DockSpot(this.scene, this.truck.dock.cab.blueSpot)
    if(!this.hd)this.dockSpot?.update(s)
    else if(this.dockSpot)this.dockSpot.spot.visible=false
    if (this.touch) {
      const deck = this.truck.deck
      const grip = s.picker ? this.truck.pickerCab.control : s.dock ? deck.dockControls.control : deck.control
      grip.compact(this.low && this.detail < 0)
    }
    if(s.picker&&!this.pickerFinish){
      this.pickerFinish=true
      surfaceFinish(this)
      updateFinish(this)
    }
    if (s.dock && !this.dockFinish) {
      this.dockFinish=true
      surfaceFinish(this)
      updateFinish(this)
    }
    this.truck.load.visible = !!s.load && (!inspect || (exact && this.showLoad))
    this.truck.pshadow.visible = !inspect && !!s.load
    const cutaway = this.truck.inspection
    cutaway.visible = inspect && this.showLoad && !exact && !!(s.load || partial)
    if (cutaway.visible) cutaway.userData.setRunner(s.load || partial.p)
    if (partial && cutaway.visible) {
      // A partly engaged pallet still has its own world pose, independent
      // of the fork carriage that parents the reusable cutaway.
      const { p, q } = partial
      cutaway.parent.worldToLocal(cutaway.position.set(p.x, p.y, p.z))
      cutaway.parent.getWorldQuaternion(cutaway.quaternion).invert().multiply(q)
    }
    this.camera(s)
    if (this.fleet) {
      this.chargers.update(this.fleet)
      this.parked.update(this.fleet.units,this.fleet.active,this.cam.position,null,this.touch && this.low)
    }
    if (!s.picker && this.mode === 'Cab' && !document.getElementById('fovPanel').hidden) this.sight.status(this)
    if(this.hd)this.lighting.update(s)
    else {
      const pos = this.sun.target.position
      pos.set(Math.round(s.o.x * 20) / 20, 1.8, Math.round((s.o.z - 1) * 20) / 20)
      this.sun.position.copy(pos).add(new V(8.2, 15, -4.7))
    }
    if(prepareOnly){
      this.depot.visibility(this.cam)
      this.scene.updateMatrixWorld()
      return
    }
    if (!s.picker) {
      if (!this.hd && (!this.touch || !this.low)) this.depot.visibility(null)
      this.monitor.draw(s, true)
    }
    if(this.detail>=0 && this.mode==='Orbit') return drawDetail(this,s)
    this.depot.visibility(this.cam)
    this.ren.render(this.scene, this.cam)
    const g = this.g
    g.clearRect(0, 0, this.w, this.h)
    if (this.mode === 'Blades') {
      if (!document.body.classList.contains('clean')) this.bladeMarks(s, gauges)
      return
    }
    if (this.mode === 'Cab' || this.mode === 'Forks') return
    let componentBox
    if (this.component && !document.body.classList.contains('clean')) {
      const { pos, name } = this.component,
        point = this.project(s.world(pos))
      if (point) {
        const [x, y] = point
        g.save()
        g.font = '600 12px Inter,Arial'
        const w = g.measureText(name).width + 19
        const dx = x > w + 65 ? -1 : 1
        const cx = x + dx * (w / 2 + 43),
          cy = y < 165 ? y + 45 : y - 40
        componentBox = { left: cx - w / 2, top: cy - 12, right: cx + w / 2, bottom: cy + 12 }
        g.lineWidth = 1.6
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + dx * 36, cy)
        g.lineTo(cx, cy)
        g.strokeStyle = '#ffd787'
        g.stroke()
        g.fillStyle = '#322514f5'
        g.beginPath()
        g.roundRect(cx - w / 2, cy - 12, w, 24, 5)
        g.fill()
        g.beginPath()
        g.arc(x, y, 6, 0, 2 * pi)
        g.fill()
        g.stroke()
        g.fillStyle = '#ffd787'
        g.textAlign = 'center'
        g.fillText(name, cx, cy + 4)
        g.beginPath()
        g.arc(x, y, 2.5, 0, 2 * pi)
        g.fill()
        g.restore()
      }
    }
    const dot = this.mark && this.project(s.displayCom)
    const truckLabel = this.loadMarker.draw(this, s, dot, componentBox)
    if (!dot) return
    const foot = this.project(
      new V(s.displayCom.x, floorHeight(s, s.displayCom.x, s.displayCom.z) + 0.012, s.displayCom.z),
    )
    const [x, y] = dot
    g.save()
    if (foot) {
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(...foot)
      g.setLineDash([5, 4])
      g.lineWidth = 3.2
      g.strokeStyle = '#092325b3'
      g.stroke()
      g.lineWidth = 1.35
      g.strokeStyle = '#66fbed'
      g.stroke()
      g.setLineDash([])
      g.beginPath()
      g.ellipse(...foot, 8, 3.2, 0, 0, Math.PI * 2)
      g.fillStyle = '#4ce6d693'
      g.fill()
      g.stroke()
    }
    const xx = truckLabel ? truckLabel.left : x + 46,
      yy = truckLabel ? truckLabel.top + 11 : y - 38,
      edge = clamp(x, xx, xx + 53)
    g.strokeStyle = '#68fff1'
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(edge + 9 * Math.sign(x - edge), yy)
    g.lineTo(xx + 26.5, yy)
    g.stroke()
    g.beginPath()
    g.roundRect(xx, yy - 11, 53, 22, 4)
    g.fillStyle = '#092229ef'
    g.fill()
    g.fillStyle = '#71ffec'
    g.font = '700 12px Inter,Arial'
    g.fillText('CoG', xx + 13, yy + 4)
    for (const [r, c] of [
      [11, '#062623ad'],
      [9, '#52f4dd'],
      [7, '#133439'],
      [3.5, '#89fff0'],
    ]) {
      g.beginPath()
      g.arc(x, y, r, 0, 2 * pi)
      g.fillStyle = c
      g.fill()
    }
    g.restore()
  }
}
