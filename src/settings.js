import {configurePicker} from './picker.js'
import {demoDepthMM,tipComparison} from './fracturePreset.js'
import { manifest, configureTrailer } from './shipment.js'
import { bedProfile } from './bedprofile.js'
import { packPreview } from './battery.js'
import { types, configure, receiving, drumSizes, bareTestPallet } from './freight.js'
import { forkLength, sleeve } from './sleeves.js'
import { thumbnails } from './thumbnails.js'
import { def, truck, truckDefaults, specFor, clamp, blockSize, validTillerRatio, ratioForTurns, turnsForRatio } from './spec.js'
import { requiredLift } from './flex.js'
import { $ } from './hud.js'
import { coastForces, validCoast } from './coast.js'

// The previous shared preference belongs to the 4250. Its value must
// never override the measured 7500 setting when switching trucks.
const ratioKey = model => model === '4250' ? 'reachlab.tillerRatio' : 'reachlab.tillerRatio.'+model
export function savedTillerRatio(model) {
  const spec = specFor({truck:model})
  try {
    const value = Number(localStorage.getItem(ratioKey(model)))
    if (validTillerRatio(value, spec)) return value
  } catch {}
  return truckDefaults(model).tillerRatio
}
const coastKey = 'reachlab.coast'
export function savedCoast() {
  try {
    const value = localStorage.getItem(coastKey)
    if (validCoast(value)) return value
  } catch {}
  return def.coast
}
export function rememberCoast(value) {
  try {
    localStorage.setItem(coastKey, value)
  } catch {}
}
// The Setup selector edits its draft. The Wheel speeds selector updates
// the running controller without restarting or changing the truck pose.
export function coastSelector(id, onSelect) {
  const group = $(id)
  const paint = (mode) => {
    for (const b of group.children) {
      b.setAttribute('aria-pressed', String(b.dataset.coast === mode))
    }
  }
  for (const mode of Object.keys(coastForces)) {
    const b = document.createElement('button')
    b.dataset.coast = mode
    b.type = 'button'
    b.textContent = mode[0].toUpperCase() + mode.slice(1)
    b.onclick = () => {
      onSelect(mode)
      paint(mode)
    }
    group.appendChild(b)
  }
  return paint
}

const tareFields = [
  ['palletKg', 'Empty pallet', 15, 60, 0.01, 'kg', 'saltInputs'],
  ['bagG', 'Each empty bag', 0, 300, 1, 'g', 'saltInputs'],
  ['wrapKg', 'Wrap per pallet', 0, 5, 0.01, 'kg', 'saltInputs'],
]
const fields = [
  ...tareFields,
  ['trailerHeight', 'Initial bed height', -160, 160, 1, 'mm', 'bedInputs'],
  ['fill', 'Water fill', 0, 100, 1, '%', 'fillInput'],
  ['runnerWidth', 'Centre runner width', 32, 127, 1, 'mm', 'runnerInputs'],
  ['tillerRatio', 'Steering wheel ratio', 1.5, 4, 0.01, ':1', 'ratioInputs'],
  ['deadmanDelay', 'Tilt & lowering timeout', 0, 60, 0.1, 's', 'deadmanInputs'],
  ['mass', 'Gross pallet mass', 0, 3200, 1, 'kg', 'cargoInputs'],
  ['drumTopMass', 'Top drum mass', 18, 350, 1, 'kg', 'drumTopInput'],
  ['drumDiameter', 'Drum diameter', drumSizes.min, drumSizes.max, 1, 'mm', 'cargoInputs'],
  ['targetMass', 'Each floor pallet', 100, 3200, 25, 'kg', 'pushInputs'],
  ['crackMM', 'Right heel crack', 0, 6, 0.1, 'mm', 'tipInputs'],
  ['testInsertion', 'Insertion depth', 0.01, 1.05, 0.01, 'm', 'tipInputs'],
  ['palletMu', 'Pallet / floor friction', 0.1, 0.85, 0.01, '', 'floorInputs'],
  ['forkMu', 'Fork / pallet friction', 0.05, 0.65, 0.01, '', 'ballast'],
  ['depth', 'Load centre from heel', 0.2, 1.0, 0.01, 'm', 'cargoInputs'],
  ['cargoY', 'CoG above blades', 0.1, 1.05, 0.01, 'm', 'cargoInputs'],
  ['lateral', 'Lateral CoG offset', -0.38, 0.38, 0.01, 'm', 'cargoInputs'],
  ['height', 'Lift height', truck.minLift, truck.lift, 0.001, 'm', 'forkInputs'],
  ['extension', 'Reach', 0, truck.reach, 0.001, 'm', 'forkInputs'],
  ['shift', 'Side shift', -truck.side, truck.side, 0.001, 'm', 'forkInputs'],
  ['tilt', 'Fork tilt', truck.tiltDown, truck.tiltUp, 0.1, '°', 'forkInputs'],
  ['slope', 'Drain grade', 0, 10, 0.1, '%', 'floorInputs'],
  ['mu', 'Dry tyre / floor friction', 0.15, 0.95, 0.01, '', 'floorInputs'],
  ['rollingMM', 'Rolling resistance arm', 0, 2.5, 0.01, 'mm', 'floorInputs'],
  ['charge', 'Starting charge', 0, 100, 1, '%', 'packInputs'],
  ['health', 'Battery health', 40, 100, 1, '%', 'packInputs'],
  ['battery', 'Battery mass', truck.batteryMin, truck.batteryMax, 1, 'kg', 'ballast'],
  ['operator', 'Operator', 40, 160, 1, 'kg', 'ballast'],
]
const briefs = {
  mixed:
    'Click a load in Orbit to pin its centre of gravity. Switch deliveries to vary the four floor loads. Reset repeats the same delivery.',
  drum: 'The jaws start open around the floor drum. Press Enter to close or open them. Try the 440 mm and 620 mm drums farther ahead, or select a pallet to return to Receiving.',
  open: 'Start in the receiving area. Choose Empty for bare forks or set a mass to start with a pallet already on the truck.',
  push: 'Start with a carried load facing two floor pallets. Hold Shift + W to push the first into the second. Compare different floor pallet masses and grip.',
  pick: 'The test pallet starts on the floor. Hold Shift + W to enter its pockets, then stop and lift with ↑. Fork position is preset for this exercise.',
  tip: 'Start with the tips just below the pallet deck. Hold Shift + ↑ to lift slowly. Watch which edge rises first, then compare one blade with two at the same depth.',
  rack: 'Start over the first beam. Hold Shift + ↓ to place the pallet, then Q to retract. This starting pose keeps the forks aligned with the shelf.',
  charging: 'Bay 05 · Back in with Shift + S. Stop with Space when the bay prompt appears, then press Tab to step off and connect. F2 shows the charging current and time remaining.',
  endLift: 'Side lift · The tips start under D-05. Press 5, then hold Shift + ↑ for about a second. Lower with Shift + ↓. Select Dockstocker above for the rear lift.',
  pushback: 'Dock 09 · Level 1 · Centre. Press F4. Ease forward with Shift + W, brake near 790 mm of cart travel, then nudge to 1,200 mm. Lower onto the fixed rails.',
  aisle: 'Start between two racks with the forks pointing down the aisle. Try the cab or overhead view here.',
  drain:
    'Drive straight ahead to cross one side of the sloped drain. Adjust its grade below and compare wheel reactions.',
  order: 'Collect two cartons at each of six stops in aisle A. K follows the wire. Stop, press Q to open the gates and face the rack, then E for each carton. Close the gates with Q. Use S for the next bay.',
  trailer: 'Start the 4250 Dockstocker facing your chosen lane at Dock 02. All five trailers start at the height below. With suspension on, their beds move independently.',
  dock: 'Face Dock 02 in your chosen truck. Only the lowered 4250 clears the 3.14 m beam at all five trailers. Press V to watch wheel slip and tyre wetness.',
  turn: 'Automatic 10 s comparison. The model reverses, steers, then brakes. Try a low and a high lift with the same mass. Travel limits start off here. Any driving key takes over.',
}
const pickerBriefs = {
  open: 'Hold W to travel truck first or S to go forks first. Use ↑ and ↓ to move the platform and forks together. Press End to look toward the forks or the controls.',
  pick: 'Hold Shift + S to enter the floor pallet forks first. Try Bare 29 kg. If the pallet slides ahead, hold L while entering, then let go to grip. Use W to drag or hold L + W to withdraw.',
  rack: 'Hold Shift + ↓ to set down the pallet and lower the blades clear of the deck. Hold L to retract the grippers while withdrawing with Shift + W.',
  push: 'Two floor pallets sit beyond the carried load. Hold Shift + S to push the first into the second. Compare different floor pallet masses and grip.',
  charging: 'Bay 05 · Approach power unit first with Shift + W. Stop with Space at the bay prompt, then press Tab to step off and connect. F2 shows charging current and time remaining.',
  drain: 'Drive forks first with S to cross one side of the sloped drain. Adjust its grade below and compare wheel reactions.',
  dock: 'The forks point toward Dock 02. Only the lowered 4250 clears the 3.14 m beam at all five trailers. Press V to watch wheel slip and tyre wetness.',
  turn: 'Automatic 10 s comparison. The 5500 travels power unit first, steers, then brakes. Compare a low and a high lift at the same mass. Travel limits start off here. Any driving key takes over.',
}
// Setup only. In plan view the near edge is y = 0 and the tips point up.
// Show geometric separation, without predicting support or stability.
function tipPlan(cfg) {
  const T = specFor(cfg)
  const { testSide, testInsertion, depth, lateral } = cfg
  const span = forkLength(cfg),
    width = cfg.attachment === 'extensions' ? sleeve.width : T.forkWidth
  const mm = (m) => Math.round(m * 1000)
  const offset = testSide === 'both' ? 0 : (testSide === 'left' ? -2 : 2) * T.forkOffset
  const centreY = mm((span - testInsertion - blockSize[2]) / 2)
  $('tipDiagram').setAttribute('viewBox', `-1220 ${centreY - 1250} 2440 2500`)
  $('tipPallet').setAttribute('transform', `translate(${mm(offset)} 0)`)
  $('tipCentre').setAttribute('transform', `translate(${mm(offset + lateral)} ${-mm(depth)})`)
  $('tipBlades').setAttribute('transform', `translate(0 ${-mm(testInsertion)})`)
  for (const side of ['left', 'right']) {
    const blade = $('tip-' + side)
    const x = (side === 'left' ? -1 : 1) * T.forkOffset
    blade.setAttribute('x', mm(x - width / 2))
    blade.setAttribute('width', mm(width))
    blade.setAttribute('height', mm(span))
    blade.setAttribute('fill', testSide === 'both' || testSide === side ? 'var(--teal)' : '#758596')
  }
  const gap = mm(depth - testInsertion)
  $('tipGap').textContent = Math.abs(gap) + ' mm'
  $('tipRelation').textContent = gap > 0 ? 'beyond tips' : gap < 0 ? 'behind tips' : 'level with tips'
}
export function setup(onApply, showCabSettings) {
  const dialog = $('config')
  let draft
  // Keep each truck's unsaved settings while switching within Setup.
  const modelDrafts = new Map()
  const showCoast = coastSelector('coast', (value) => (draft.coast = value))
  const accelerationModes = $('acceleration').children
  function showAcceleration(mode) {
    // The 5500 has a fixed motor response. Keep the adjustable trucks'
    // choice intact if the operator switches back before applying.
    const fixed = draft.truck === '5500'
    if (!fixed) draft.acceleration = mode
    for (const b of accelerationModes) {
      b.disabled = fixed
      b.setAttribute('aria-pressed', String(b.dataset.acceleration === (fixed ? def.acceleration : mode)))
    }
  }
  for (const b of accelerationModes) b.onclick = () => showAcceleration(b.dataset.acceleration)
  const turnFields = ['turnAngle1', 'turnSpeed1', 'turnAngle2', 'turnSpeed2', 'turnAngle3', 'turnSpeed3']
  function showTurnLimits(editing) {
    const dock = draft.truck === '4250'
    $('turnLimits').hidden = !dock
    if (!dock) return
    const { turnAngle1, turnSpeed1, turnAngle2, turnSpeed2, turnAngle3, turnSpeed3 } = draft
    $('turnFullSpeed').textContent = (specFor(draft).travelMax * 3.6).toFixed(1)
    $('turnSummary').textContent = draft.limits
      ? turnAngle1 + '° → ' + turnSpeed1 + ' km/h  ·  ' + turnAngle2 + '° → ' + turnSpeed2 + ' km/h  ·  ' + turnAngle3 + '° → ' + turnSpeed3 + ' km/h'
      : 'Off · Enable travel limits below'
    $('turnSummary').classList.toggle('inactive', !draft.limits)
    // Keep a full input step between thresholds for fractional settings too.
    $('num-turnAngle1').max = (turnAngle2 - 0.1).toFixed(1)
    $('num-turnAngle2').min = (turnAngle1 + 0.1).toFixed(1)
    $('num-turnAngle2').max = (turnAngle3 - 0.1).toFixed(1)
    $('num-turnAngle3').min = (turnAngle2 + 0.1).toFixed(1)
    $('num-turnSpeed2').min = (turnSpeed3 + 0.1).toFixed(1)
    $('num-turnSpeed3').max = (turnSpeed2 - 0.1).toFixed(1)
    $('num-turnSpeed1').min = (turnSpeed2 + 0.1).toFixed(1)
    $('num-turnSpeed2').max = (turnSpeed1 - 0.1).toFixed(1)
    for (const id of turnFields) {
      const input = $('num-' + id)
      input.disabled = !draft.limits
      if (editing !== id) input.value = draft[id]
    }
    $('turnReset').disabled = !draft.limits || turnFields.every(id => draft[id] === def[id])
  }
  for (const id of turnFields) {
    const input = $('num-' + id)
    input.oninput = () => {
      if (!Number.isFinite(input.valueAsNumber)) return
      const n = clamp(input.valueAsNumber, +input.min, +input.max)
      draft[id] = +n.toFixed(1)
      showTurnLimits(id)
    }
    input.onchange = () => showTurnLimits()
  }
  $('turnReset').onclick = () => {
    for (const id of turnFields) draft[id] = def[id]
    showTurnLimits()
  }
  const deadmanModes = $('deadman').children
  function showDeadman(mode) {
    draft.deadman = mode === 'immediate' ? 'immediate' : 'standard'
    for (const b of deadmanModes) b.setAttribute('aria-pressed', String(b.dataset.mode === draft.deadman))
    $('brakeNote').textContent =
      draft.deadman === 'immediate'
        ? 'Motor off · drive tyres can skid'
        : 'Motor braking · spring brake near 0.8 km/h'
  }
  for (const b of deadmanModes) b.onclick = () => showDeadman(b.dataset.mode)
  function displayValue(id) {
    if (id==='runnerWidth') return Math.round((draft.runnerWidth??(draft.spawn==='order'?.094:.110))*1000)
    if (id==='crackMM') return draft.crackMM || 0
    if (id === 'drumDiameter') return Math.round(draft[id] * 1000)
    if (id === 'tillerRatio' && draft.truck !== '4250') return +turnsForRatio(draft[id]).toFixed(2)
    return draft[id]
  }
  for (const [id, label, min, max, step, unit, section] of fields) {
    const pair = document.createElement('div')
    pair.innerHTML =
      '<div class="inputline"><label for="num-' +
      id +
      '">' +
      label +
      '</label><input id="num-' +
      id +
      '" type="number"><span>' +
      unit +
      '</span></div><input type="range" id="slide-' +
      id +
      '" aria-label="' +
      label +
      '">'
    $(section).append(pair)
    const num = $('num-' + id),
      slide = $('slide-' + id)
    for (const el of [num, slide]) Object.assign(el, { min, max, step })
    const update = () => {
      const value = +slide.value
      draft[id] = id === 'drumDiameter' || id === 'runnerWidth' ? value / 1000 :
        id === 'tillerRatio' && draft.truck !== '4250' ? ratioForTurns(value) : value
      note()
    }
    slide.oninput = () => {
      num.value = slide.value
      update()
    }
    num.oninput = () => {
      if (num.value !== '' && Number.isFinite(+num.value)) {
        slide.value = num.value
        update()
      }
    }
    num.onchange = () => {
      num.value = displayValue(id)
    }
  }
  const kg = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 2 })
  const previewBed = bedProfile($('bedPreview'))
  function showManifest() {
    const height = draft.trailerHeight
    previewBed(height, height)
    $('bedSummary').textContent = height === 0
      ? 'Level with dock'
      : Math.abs(height) + ' mm ' + (height > 0 ? 'above' : 'below')
    $('bedLevel').disabled = height === 0
    const load = manifest(draft)
    for (const [id, value] of [
      ['saltPackaging', load.packaging],
      ['saltTare', load.pallet],
      ['saltGross', load.gross],
      ['saltTotal', load.total],
    ]) $(id).textContent = kg.format(value) + ' kg'
    $('saltReset').disabled = tareFields.every(([id]) => draft[id] === def[id])
    $('saltGrid').dataset.lane = draft.lane
    for (const b of $('saltLane').children) {
      b.setAttribute('aria-pressed', String(b.dataset.lane === draft.lane))
    }
  }
  // Top-down door at left, facing right. The upper row is the driver's left.
  for (const lane of ['left', 'right']) {
    const row = document.createElement('div')
    row.dataset.row = lane
    row.innerHTML = '<i></i>'.repeat(12)
    $('saltGrid').appendChild(row)
  }
  for (const b of $('saltLane').children) b.onclick = () => {
    draft.lane = b.dataset.lane
    showManifest()
  }
  $('saltReset').onclick = () => {
    for (const [id] of tareFields) draft[id] = def[id]
    paint()
  }
  $('bedLevel').onclick = () => {
    draft.trailerHeight = 0
    paint()
  }
  $('deliveryPrev').onclick = () => {
    draft.delivery = ((draft.delivery + 14) % 16) + 1
    paint()
  }
  $('deliveryNext').onclick = () => {
    draft.delivery = (draft.delivery % 16) + 1
    paint()
  }
  $('startEmpty').onclick = () => {
    Object.assign(draft, {
      kind: 'cartons',
      mass: 0,
      depth: 0.6,
      cargoY: 0.6,
      lateral: 0,
      shift: 0,
      extension: 0,
      tilt: 0,
      height: 0.092,
    })
    paint()
  }
  const cardTexts = {
    cartons: ['Cartons', 'Strapped'],
    crate: ['Crate', 'Timber'],
    drums: ['Drum pair', 'Palletised'],
    ibc: ['Water tote', '1,000 L IBC'],
    drum: ['Steel drum', 'Gripper'],
  }
  function selectCargo(kind) {
    if (draft.kind === kind && draft.mass > 0) return
    if (draft.spawn === 'drum' && kind !== 'drum') {
      Object.assign(draft, {
        spawn: 'mixed',
        attachment: 'forks',
        height: 0.34,
        shift: 0,
        extension: 0,
        tilt: 0,
      })
    }
    if (kind === 'drum' && draft.spawn === 'turn') draft.limits = true
    const preset = types[kind]
    Object.assign(draft, { kind, mass: preset.kg, depth: 0.6, lateral: 0, cargoY: preset.y })
    configure(draft)
    if (draft.spawn === 'mixed' && draft.height === 0.092) draft.height = 0.34
    paint()
  }
  for (const [kind, [name, sub]] of Object.entries(cardTexts)) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.kind = kind
    b.innerHTML =
      '<img draggable="false" alt="" src="' +
      thumbnails[kind] +
      '"><span><b>' +
      name +
      '</b><small>' +
      sub +
      '</small></span>'
    b.onclick = () => selectCargo(kind)
    $('cargoCards').appendChild(b)
  }
  for (const b of $('toolChoice').children)
    b.onclick = () => {
      const tool = b.dataset.tool
      if (tool === 'clamp') return selectCargo('drum')
      if (draft.kind === 'drum') selectCargo('cartons')
      draft.attachment = tool
      paint()
    }
  const packPresets = { new: [100, 100], mid: [50, 100], low: [15, 100], worn: [100, 60] }
  for (const b of $('packPresets').children) {
    const [charge, health] = packPresets[b.dataset.pack]
    b.title = charge + '% charge · ' + health + '% health'
    b.onclick = () => {
      Object.assign(draft, { charge, health })
      paint()
    }
  }
  for (const b of $('drumMasses').children)
    b.onclick = () => {
      draft.mass = +b.dataset.drum
      paint()
    }
  for (const b of $('drumLayout').children)
    b.onclick = () => {
      draft.drumStack = b.dataset.layout === 'stack'
      draft.drumSide = b.dataset.layout === 'side'
      paint()
    }
  for (const b of $('fillLevels').children)
    b.onclick = () => {
      draft.fill = +b.dataset.fill
      paint()
    }
  const setRange = (id, min, max) => {
    for (const el of [$('slide-' + id), $('num-' + id)]) {
      el.min = min
      el.max = max
    }
  }
  function selectTruck(truck, refresh = true) {
    if (truck === draft.truck) return
    if (truck !== '4250' && draft.spawn === 'trailer') exitTrailer('dock')
    if (draft.spawn==='order' || truck==='5500' && ['drum','endLift','pushback'].includes(draft.spawn))exitTrailer('open')
    if (truck==='5500')draft.attachment='forks'
    const previous = specFor(draft)
    modelDrafts.set(draft.truck, {
      battery: draft.battery, carriage: draft.carriage, tillerRatio: draft.tillerRatio,
    })
    draft.truck = truck
    const T = specFor(draft)
    Object.assign(draft, modelDrafts.get(truck) || {
      battery: T.battery, carriage: T.carriage, tillerRatio: savedTillerRatio(truck),
    })
    if (draft.testSide || ['rack', 'pushback', 'endLift'].includes(draft.spawn)) draft.extension = T.reach
    if (draft.spawn === 'endLift') draft.height = truck === '4250' ? .30 : T.minLift
    if (draft.testSide && draft.kind === 'cartons' && draft.mass === previous.cap) draft.mass = T.cap
    if (refresh) paint()
  }
  for (const b of $('truckChoice').children) b.onclick = () => selectTruck(b.dataset.truck)
  $('dockStart').onclick = () => scene('dock')
  function showTruck() {
    const T = specFor(draft)
    const dock = draft.truck === '4250'
    for (const b of $('truckChoice').children)
      b.setAttribute('aria-pressed', String(b.dataset.truck === draft.truck))
    const picker=draft.truck==='5500'
    $('config').classList.toggle('pickerSetup',picker)
    showCabSettings(draft.truck)
    $('cargoCards').querySelector('[data-kind="drum"]').hidden = picker
    for (const b of $('toolChoice').children) b.hidden = picker && b.dataset.tool !== 'forks'
    for (const id of ['autoSight', 'followForkTilt', 'showForkZero']) $(id).closest('label').hidden = picker
    $('forkMonitorSettings').hidden = picker
    $('turnForwardSpeed').labels[0].textContent = picker ? 'Toward tractor' : 'Rear → forward'
    $('turnReverseSpeed').labels[0].textContent = picker ? 'Toward forks' : 'Forward → rear'
    const timeout = picker ? 'Lowering timeout' : 'Tilt & lowering timeout'
    $('num-deadmanDelay').labels[0].textContent = timeout
    $('slide-deadmanDelay').setAttribute('aria-label', timeout)
    $('deadmanInputs').querySelector('small').textContent = picker
      ? 'While holding Space you can steer for 3 seconds. Set how long lowering stays active. The horn always works.'
      : 'While holding Space you can steer for 3 seconds. Set how long tilt and lowering stay active. The horn always works.'
    $('packVoltage').textContent=picker?'24 V':'36 V'
    $('reachTyres').querySelector('label').textContent=picker?'Drive tyre · 305 × 127 mm':'Drive tyre · 343 × 152 mm'
    $('pickerWeight').hidden=!picker
    $('setupModel').textContent = 'REACHWORKS ' + T.name
    $('nominalLoad').dataset.kg = T.cap
    $('nominalLoad').textContent = T.cap.toLocaleString('en-CA') + ' kg'
    $('packRating').textContent = T.capacityAh.toLocaleString('en-CA') + ' Ah'
    $('limits').disabled = draft.spawn === 'order'
    $('travelLimitsLabel').textContent = draft.spawn === 'order' ? 'Speed limits on for Order run'
      : picker ? 'Travel limits by lift height' : dock ? 'Travel limits by height and steering' : 'Travel limits by height & reach'
    const ratioLabel = dock ? 'Steering wheel ratio' : 'Lock-to-lock turns'
    const ratio = $('num-tillerRatio')
    ratio.labels[0].textContent = ratioLabel
    ratio.nextElementSibling.textContent = dock ? ':1' : 'rev'
    $('slide-tillerRatio').setAttribute('aria-label', ratioLabel)
    setRange('tillerRatio', dock ? 1.5 : .75, dock ? 4 : 10)
    $('ratioHint').textContent = picker?'Estimated three turns between stops. The centre drive wheel steers the truck.':dock
      ? 'Crank rotation per degree on the steering gauge. The 4250 crank stops at full lock in either direction.'
      : 'The 7500 defaults to six turns between stops, three from centre to either side. The cab wheel and overlay turn together.'
    showTurnLimits()
    $('reachTyres').hidden = $('reachCarriage').hidden = $('reachMassNote').hidden = dock
    $('dockTyres').hidden = $('dockCarriage').hidden = !dock
    if(picker)$('reachCarriage').hidden=$('reachMassNote').hidden=true
    $('num-extension').parentElement.parentElement.hidden = dock||picker
    for(const k of ['tilt','shift'])$('num-'+k).parentElement.parentElement.hidden=picker
    const tiltLabel = dock ? 'Mast tilt' : 'Fork tilt'
    $('num-tilt').labels[0].textContent = tiltLabel
    $('slide-tilt').setAttribute('aria-label', tiltLabel)
    for (const [id, min, max] of [
      ['height', T.minLift, T.lift],
      ['extension', 0, T.reach],
      ['tilt', T.tiltDown, T.tiltUp],
      ['shift', -T.side, T.side],
      ['battery', T.batteryMin, T.batteryMax],
    ]) {
      setRange(id, min, max)
      draft[id] = clamp(draft[id], min, max)
    }
    if (dock||picker) draft.carriage = T.carriage
    const atDock = draft.spawn === 'dock'
    $('dockStart').disabled = atDock
    $('dockAction').textContent = atDock ? 'Dock selected' : 'Use Dock start'
    for (const id of ['snow', 'dockJoints', 'suspension']) $(id).checked = draft[id]
  }
  function showPack() {
    const { charge, health } = draft
    const { ah, ocv, loaded } = packPreview(charge, health, draft)
    $('batterySummary').textContent = charge + '% charge · ' + health + '% health'
    for (const b of $('packPresets').children) {
      const p = packPresets[b.dataset.pack]
      b.setAttribute('aria-pressed', String(p[0] === charge && p[1] === health))
    }
    $('testAh').textContent = Math.round(ah) + ' Ah'
    $('testRest').textContent = ocv.toFixed(2) + ' V'
    const on = charge > 0 && Number.isFinite(loaded)
    $('testVolts').textContent = on ? loaded.toFixed(2) + ' V' : '—'
    $('testDrop').textContent = on ? (ocv - loaded).toFixed(2) + ' V' : '—'
  }
  function note() {
    showPack()
    if (draft.spawn === 'trailer') showManifest()
    const T = specFor(draft)
    $('dockNote').textContent = draft.snow
      ? 'Tyres carry moisture onto dry concrete.'
      : 'Dry plates · no snow pickup.'
    const drum = draft.kind === 'drum',
      tank = draft.kind === 'ibc'
    if (tank || drum) configure(draft)
    const kg = draft.mass.toLocaleString('en-CA')
    $('lotSummary').textContent = draft.mass ? kg + ' kg gross' : 'Empty forks'
    if (draft.spawn === 'pushback') $('brief').textContent = draft.mass ? briefs.pushback :
      'Dock 09 · Level 1 · Centre. Start on empty forks to retrieve the pallet. Line up with the pockets and lift the pallet clear of the cart’s centre lip before backing away.'
    if (drum) {
      const stack = draft.drumStack, side = draft.drumSide
      const width = displayValue('drumDiameter')
      if (stack) $('lotSummary').textContent = kg + ' + ' + draft.drumTopMass + ' kg'
      const pose = side ? 'translate(-440 ' + (-width / 2 - 12) + ') rotate(90) ' : ''
      $('drumProfile').setAttribute('transform', pose + 'scale(' + width / 580 + ' 1)')
      $('drumUpper').style.display = stack ? '' : 'none'
      $('drumPads').style.display = side ? 'none' : ''
      $('drumView').setAttribute('viewBox', stack ? '-710 -1850 1420 1960' : side ? '-710 -820 1420 1100' : '-710 -1200 1420 1420')
      $('drumMeasure').textContent = side ? 'Diameter × length' : 'Diameter × height'
      $('drumDimensions').textContent = 'Ø ' + width + ' × ' + (stack ? '1,760' : '880') + ' mm'
      $('drumDetail').textContent = stack ? 'Top drum · ' + draft.drumTopMass + ' kg' : 'One drum · ' + kg + ' kg'
      $('drumTotal').textContent = stack
        ? 'Stack · ' + (draft.mass + draft.drumTopMass) + ' kg'
        : (side ? 'Jaws closed · ' : 'Jaws open · ') + draft.height.toFixed(side ? 3 : 2) + ' m lift'
    }
    $('startEmpty').textContent = draft.mass ? 'Start empty' : 'Empty forks'
    $('startEmpty').disabled = !draft.mass
    for (const b of $('fillLevels').children) b.classList.toggle('active', +b.dataset.fill === draft.fill)
    for (const b of $('drumMasses').children) b.classList.toggle('active', +b.dataset.drum === draft.mass)
    if (tank) {
      $('waterline').style.height = draft.fill + '%'
      $('waterMass').textContent = (draft.fill * 10).toLocaleString('en-CA') + ' L'
      $('waterCog').textContent = Math.round((draft.cargoY + 0.127) * 1000) + ' mm'
    }
    const bare = bareTestPallet(draft)
    if(bare)$('lotSummary').textContent='Bare pallet · 29 kg'
    for(const key of ['depth','cargoY','lateral'])
      for(const prefix of ['slide-','num-'])$(prefix+key).disabled=bare
    if (draft.testSide){tipPlan(draft); describeTipTest()}
    for (const b of $('loads').children) b.classList.toggle('active', +b.dataset.kg === draft.mass)
    let str =
      draft.mass > T.cap
        ? 'Above nominal capacity. '
        : draft.height > 2.5 && draft.mass
          ? 'Capacity at elevation is configuration-dependent. '
          : ''
    if (!draft.limits) str += draft.truck === '5500' ? 'Height-based speed limits are off. '
      : T.reach ? 'Height and reach speed limits are off. ' : 'Height and steering speed limits are off. '
    str += 'Estimated physics. Do not use these results to set real operating limits.'
    $('configNote').textContent = str
  }
  const choices = ['carriage', 'durometer']
  for (const id of choices)
    $(id).onchange = () => {
      draft[id] = +$(id).value
      note()
    }
  function paint() {
    configure(draft)
    showTruck()
    const trailer = draft.spawn === 'trailer'
    $('loadSetup').hidden = trailer||draft.spawn==='order'
    $('saltManifest').hidden = !trailer
    const tank = draft.kind === 'ibc',
      drum = draft.kind === 'drum',
      extended = draft.attachment === 'extensions'
    $('deliveryPanel').hidden = draft.spawn !== 'mixed'
    if (draft.spawn === 'mixed') {
      $('deliveryNo').textContent = 'Delivery ' + String(draft.delivery).padStart(2, '0')
      const loads = receiving({ x: 0, z: 0 }, false, draft.delivery).sort((a, b) => a.x - b.x)
      $('receivingList').textContent = loads
        .map((p, i) => ['Cartons', 'Crate', 'Drums', 'IBC'][i] + ' ' + p.mass.toLocaleString('en-CA') + ' kg')
        .join(' · ')
    }
    const maxY = Math.min(1.05, Math.floor((types[draft.kind].height - 0.137) * 100) / 100)
    if (!tank && !drum) draft.cargoY = Math.min(draft.cargoY, maxY)
    setRange('cargoY', 0.1, maxY)
    setRange('mass', drum ? 18 : draft.spawn === 'pick' ? 1 : 0, drum ? 350 : 3200)
    setRange('testInsertion', 0.01, extended ? 1.2 : 1.05)
    if (draft.testSide) draft.testInsertion = Math.min(draft.testInsertion, extended ? 1.2 : 1.05)
    const side = drum && draft.drumSide
    $('cargoHeading').textContent = drum
      ? draft.drumStack ? 'Bottom drum' : side ? 'Loose drum' : 'Freestanding drum'
      : tank ? 'Tote contents' : 'Test pallet'
    $('waterOptions').hidden = !tank
    $('drumOptions').hidden = $('drumSetup').hidden = $('drumHelp').hidden = !drum
    $('gripHelp').hidden = side
    $('rollHelp').hidden = !side
    const layout = side ? 'side' : draft.drumStack ? 'stack' : 'single'
    for (const b of $('drumLayout').children)
      b.setAttribute('aria-pressed', String(b.dataset.layout === layout))
    $('loads').hidden = tank || drum
    $('cargoInputs').hidden = tank
    const massLabel = drum ? (draft.drumStack ? 'Bottom drum mass' : 'Gross drum mass') : 'Gross pallet mass'
    $('num-mass').labels[0].textContent = massLabel
    $('slide-mass').setAttribute('aria-label', massLabel)
    $('num-drumDiameter').parentElement.parentElement.hidden = !drum
    $('drumTopInput').hidden = !drum || !draft.drumStack
    for (const id of ['depth', 'cargoY', 'lateral']) $('num-' + id).parentElement.parentElement.hidden = drum
    for (const b of $('cargoCards').children)
      b.setAttribute('aria-pressed', String(b.dataset.kind === draft.kind))
    for (const b of $('toolChoice').children)
      b.classList.toggle('active', b.dataset.tool === draft.attachment)
    const picker = draft.truck === '5500'
    $('runnerInputs').hidden = !picker || trailer || tank || draft.spawn==='mixed' || !!draft.testSide
    $('toolNote').hidden = !(picker || drum || extended)
    $('toolNote').textContent = picker
      ? 'Fixed forks · Springs press the grippers against the runner. Hold L to retract them during entry or withdrawal. Totes and side-entry blocks stay unclamped.'
      : drum
      ? 'The 68 kg gripper holds one drum at a time. A drum resting on top is free to move. Palletised pairs travel together on forks.'
      : 'The sleeves add 50 kg and project 433 mm past the original tips. Watch for contact beyond the far side of the pallet.'
    $('liquidMotion').checked = draft.liquidMotion
    $('setupAccelerationRow').querySelector('small').textContent = picker
      ? 'Fixed profile on the 5500' : 'How quickly the truck picks up speed'
    showAcceleration(draft.acceleration)
    showCoast(draft.coast)
    showDeadman(draft.deadman)
    for (const id of choices) $(id).value = draft[id]
    const tip = !!draft.testSide
    const loc = tip ? 'tip' : draft.spawn
    for (const b of $('scenes').children) {
      b.classList.toggle('active', b.dataset.loc === loc)
      b.setAttribute('aria-pressed', String(b.dataset.loc === loc))
    }
    $('brief').textContent = side
      ? 'A loose drum lies across your path. Push its curved side to see it roll, then try an end to compare sliding.'
      : picker && pickerBriefs[loc] ? pickerBriefs[loc]
      : loc === 'rack' && !specFor(draft).reach
        ? 'Start over the first beam. Hold Shift + ↓ to set down the pallet. With the blades clear inside the pockets, reverse to withdraw the forks.'
        : briefs[loc]
    if (loc === 'endLift' && draft.truck === '4250')
      $('brief').textContent = 'Rear lift · Press Tab to leave D-01. Walk around to R-02 in bay 01 and board. Press L to level, then ease the tips under the rear sill of D-01. Use 5 and Shift + ↑.'
    $('yieldTest').hidden = $('fractureTest').hidden = !tip
    $('num-crackMM').closest('.inputline').parentElement.hidden=draft.attachment!=='forks'
    $('tipSetup').hidden = !tip
    $('hydro').hidden = tip || drum
    const bareOption = draft.spawn==='pick' && draft.truck==='5500' && draft.kind==='cartons'
    $('loads').querySelector('[data-kg="0"]').hidden = draft.spawn === 'pick'
    $('barePallet').hidden=!bareOption
    for (const b of $('testSide').children)
      b.setAttribute('aria-pressed', String(b.dataset.side === draft.testSide))
    const depthLabel = tip ? 'Load centre from entry face' : 'Load centre from heel'
    $('num-depth').labels[0].textContent = depthLabel
    $('slide-depth').setAttribute('aria-label', depthLabel)
    $('pushInputs').hidden = draft.spawn !== 'push'
    for (const [id] of fields)
      for (const el of [$('num-' + id), $('slide-' + id)]) {
        if (id === 'testInsertion' && !tip) continue
        el.value = displayValue(id)
        el.disabled =
          (id === 'extension' && !specFor(draft).reach) ||
          (['rack', 'pick', 'drum'].includes(draft.spawn) &&
            ['height', 'extension', 'tilt', 'shift'].includes(id))
      }
    $('hydro').style.opacity = ['rack', 'pick', 'drum'].includes(draft.spawn) ? 0.55 : 1
    for (const id of ['limits', 'assist']) $(id).checked = !!draft[id]
    $(draft.low?'low':draft.hd?'hd':'standard').checked=true
    $('finishRow').hidden = draft.attachment !== 'forks'
    $('forkFinish').value = draft.forkFinish
    $('hdPixelsRow').hidden=!draft.hd
    $('hdPixels').value=draft.hdPixels || 'native'
    $('bayRow').hidden = draft.truck!=='4250' || !draft.hd || draft.spawn!=='dock'
    $('bayDoor').value=String(draft.dockDoor || 2)
    if(!$('bayRow').hidden) $('brief').textContent='Face Dock '+$('bayDoor').value.padStart(2,'0')+'. F7 switches the work lights. Open the trailer panel to aim the dock lamp.'
    note()
  }
  function exitTrailer(loc) {
    Object.assign(draft, {
      spawn: loc, kind: 'cartons', attachment: 'forks', mass: 0, depth: 0.6,
      lateral: 0, cargoY: 0.6, height: 0.34, extension: 0, shift: 0, tilt: 0,
    })
  }
  function describeTipTest(){
    const preset=draft.truck==='4250' && draft.kind==='cartons' &&
      draft.attachment==='forks' && draft.testSide==='right' && draft.mass===3200 &&
      draft.testInsertion===.02 && draft.lateral===-.27 && draft.depth===.20 && draft.cargoY===.60
    const flaw=draft.crackMM || 0
    $('yieldTest').setAttribute('aria-pressed',String(preset && !flaw))
    $('fractureTest').setAttribute('aria-pressed',String(preset && flaw===demoDepthMM))
    $('brief').textContent=preset && flaw===demoDepthMM ?
      '4250 · Right heel crack of 1.8 mm. Hold Shift + ↑ for about 1 second. Watch the right blade break and fall. Choose Yield test to compare fresh steel.' :
      preset && !flaw ?
        '4250 · Right tip only · 3,200 kg. Hold Shift + ↑ for about 1.3 s, then lower with Shift + ↓. Watch the amber diamond for permanent set after unloading.' :
      flaw && draft.attachment==='forks' ?
        'The right fork starts with a '+flaw.toFixed(1)+' mm heel crack. Press 5 to follow crack growth. Set the crack to zero for fresh steel.' : briefs.tip
  }
  function scene(loc) {
    delete draft.crackMM
    if(draft.spawn==='order')exitTrailer('open')
    if(loc==='order'){
      selectTruck('5500',false)
      draft.spawn='order'
      configurePicker(draft,draft)
      if(draft.charge<10)draft.charge=100
      paint()
      return
    }
    if (loc === 'charging' || loc === 'endLift') {
      if (draft.spawn === 'turn') draft.limits = true
      delete draft.testSide
      delete draft.testInsertion
      const endLift = loc === 'endLift'
      if (endLift) selectTruck('7500', false)
      Object.assign(draft, {
        spawn: loc, attachment: 'forks', kind: 'cartons', mass: 0,
        depth: .6, lateral: 0, cargoY: .6, shift: 0, tilt: 0, drumStack: false, drumSide: false,
        extension: endLift ? truck.reach : 0, height: endLift ? truck.minLift : .17,
      })
      if (endLift && draft.charge < 10) draft.charge = def.charge
      if (!endLift && (draft.charge <= 0 || draft.charge >= 100)) draft.charge = 37
      paint()
      return
    }
    if (loc === 'pushback') {
      if (draft.spawn === 'turn') draft.limits = true
      delete draft.testSide
      delete draft.testInsertion
      selectTruck('7500', false)
      Object.assign(draft, {
        spawn: 'pushback', attachment: 'forks', kind: 'cartons', mass: types.cartons.kg,
        depth: 0.6, cargoY: types.cartons.y, lateral: 0, drumStack: false, drumSide: false,
        height: 3.635, extension: truck.reach, tilt: 1.4, shift: 0,
      })
      paint()
      return
    }
    if (loc === 'trailer') {
      if (draft.spawn === 'turn') draft.limits = true
      delete draft.testSide
      delete draft.testInsertion
      selectTruck('4250', false)
      configureTrailer(Object.assign(draft, {
        spawn: 'trailer', depth: 0.6, cargoY: 0.6, lateral: 0,
        drumStack: false, drumSide: false,
      }))
      paint()
      return
    }
    if (draft.spawn === 'trailer') exitTrailer('open')
    const T = specFor(draft)
    if (draft.kind === 'drum') selectCargo('cartons')
    const was = draft.spawn
    draft.spawn = loc === 'tip' ? 'pick' : loc
    delete draft.testSide
    delete draft.testInsertion
    if (was === 'turn' && loc !== 'turn') draft.limits = true
    if (['pick', 'rack', 'turn', 'push', 'pushback', 'endLift'].includes(was))
      Object.assign(draft, { height: 0.34, tilt: 0, extension: 0, shift: 0 })
    if (loc === 'push')
      Object.assign(draft, { height: 0.22, tilt: 0, extension: 0, shift: 0, mass: draft.mass || 1100 })
    if (loc === 'pick')
      Object.assign(draft, { height: 0.092, tilt: 0, extension: 0, shift: 0, mass: draft.mass || 900 })
    if (loc === 'tip')
      Object.assign(draft, {
        height: 0.12,
        tilt: 0,
        extension: T.reach,
        shift: 0,
        mass: draft.kind === 'cartons' ? T.cap : draft.mass || types[draft.kind].kg,
        testSide: 'left',
        testInsertion: 0.12,
      })
    if (loc === 'rack')
      Object.assign(draft, { height: 1.96, tilt: 0, extension: T.reach, shift: 0, mass: draft.mass || 1100 })
    if (loc === 'turn')
      Object.assign(draft, {
        height: Math.min(5, T.lift),
        tilt: 0,
        extension: 0,
        shift: 0,
        mass: draft.kind === 'cartons' ? Math.min(1900, T.cap) : draft.mass || types[draft.kind].kg,
        limits: false,
      })
    paint()
  }
  function compareSteel(crackMM){
    selectTruck('4250',false)
    Object.assign(draft,tipComparison,{crackMM})
    if(draft.charge<10)draft.charge=def.charge
    paint()
  }
  $('yieldTest').onclick=()=>compareSteel(0)
  $('fractureTest').onclick=()=>compareSteel(demoDepthMM)
  for (const b of $('scenes').children) b.onclick = () => scene(b.dataset.loc)
  for (const b of $('testSide').children)
    b.onclick = () => {
      draft.testSide = b.dataset.side
      paint()
    }
  for (const b of $('loads').children)
    b.onclick = () => {
      if (!draft.mass && draft.spawn === 'mixed' && draft.height === 0.092 && +b.dataset.kg)
        draft.height = 0.34
      draft.mass = +b.dataset.kg
      paint()
    }
  for(const radio of document.querySelectorAll('[name=Graphics]')) radio.onchange=()=>{
    draft.low=$('low').checked
    draft.hd=$('hd').checked
    paint()
  }
  $('forkFinish').onchange = () => { draft.forkFinish = $('forkFinish').value }
  $('hdPixels').onchange=()=>{draft.hdPixels=$('hdPixels').value}
  $('bayDoor').onchange=()=>{draft.dockDoor=+$('bayDoor').value;paint()}
  for (const id of ['limits', 'assist', 'liquidMotion', 'snow', 'dockJoints', 'suspension'])
    $(id).onchange = () => {
      draft[id] = $(id).checked
      if (id === 'limits') showTurnLimits()
      note()
    }
  $('defaults').onclick = () => {
    modelDrafts.clear()
    draft = { ...truckDefaults(draft.truck), low: !!draft.low, hd: !!draft.hd }
    if (draft.truck === '5500') {
      draft.spawn = 'order'
      configurePicker(draft, {})
    }
    paint()
  }
  $('apply').onclick = () => {
    configure(draft)
    if (draft.spawn === 'pick' && !draft.mass) {
      $('configNote').textContent =
        'Set a positive pallet mass for this test, or choose Open floor with empty forks.'
      return
    }
    if (!['pick', 'drum'].includes(draft.spawn) && draft.mass > 0) {
      const overLeg = specFor(draft).reach > 0 && Math.abs(draft.shift) > 0.0335 && draft.extension < 0.568
      const min =
        Math.ceil(
          1000 *
            Math.max(
              0.14 + Math.max(0, -draft.tilt) * 0.021,
              overLeg ? 0.261 : 0,
              requiredLift(draft) + 0.012 + (overLeg ? 0.13 : 0),
            ),
        ) / 1000
      if (draft.height < min) {
        draft.height = +min.toFixed(3)
        paint()
        $('configNote').textContent = 'Lift height adjusted for clearance. Press Start run to use this position.'
        return
      }
    }

    dialog.close()
    rememberCoast(draft.coast)
    try {
      localStorage.setItem(ratioKey(draft.truck), String(draft.tillerRatio))
    } catch {}
    onApply({ ...draft, dockDoor:draft.hd ? draft.dockDoor : undefined })
  }
  return (cfg) => {
    modelDrafts.clear()
    draft = { ...def, ...cfg }
    if(draft.spawn==='order' && draft.truck!=='5500')exitTrailer('open')
    if (draft.truck === '5500') configurePicker(draft, cfg)
    paint()
    dialog.showModal()
    dialog.querySelector('.body').scrollTop = 0
  }
}
