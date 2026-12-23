import { face } from './inertia.js'
import { bladeEnd, brokenPair } from './flex.js'
import { damagePct, station } from './bladeReadout.js'
import { cargoName, tools } from './freight.js'
import { chepStack } from './loadScale.js'
import { drawTiller } from './tiller.js'
import { stoppedSpeed } from './coast.js'
import { driveIndex } from './wheels.js'
import { DEG, clamp, truck as T, G, steerDelay, TPS, travelSign } from './spec.js'
export const $ = (id) => document.getElementById(id)
const paths = {
  recover: 'M4 12a8 8 0 1 1 2.34 5.66M4 6v6h6M12 8v4l3 2',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
  disc: 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M10 8a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M12 16v.1',
  monitor: 'M2 4h20v14H2zM8 21h8M12 18v3M6 11h4m4 0h4',
  eye: 'M2 12Q12 -2 22 12Q12 26 2 12zM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  up: 'M5 15l7-7 7 7',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  quiet: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  table: 'M3 4h18v16H3zM3 9h18M3 14h18M10 4v16',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  play: 'M6 4l14 8-14 8z',
  step: 'M4 4l12 8L4 20zM20 4v16',
  reset: 'M3 4v6h6M3.6 10a8.5 8.5 0 1 1 .9 6',
  sliders: 'M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zM13 14h4v6h-4z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.4c-1.4 1.2-2 1.2-2 3M12 17h.01',
  expand: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  orbit: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  cab: 'M2 18h20M4 18l1-13h14l1 13M9 14l-1 4m7-4 1 4M7 14h10M12 5v3',
  bend: 'M3 3v9q0 2 2 2h4q6 0 12 4v2q-6-3-12-3H5q-4 0-4-4V3zM9 10h2m3 0h2m3 0h2',
  forks: 'M3 4v12h18M7 4v8h14M4 19h4',
  plan: 'M3 4h18v16H3zM8 4v16M16 4v16M11 15v-5l1-1 1 1v5',
  target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 12h5m10 0h5M12 2v5m0 10v5M12 12h.01',
  package: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  keyboard:
    'M2 5h20v14H2zM5 9h.1M8.5 9h.1M12 9h.1M15.5 9h.1M19 9h.1M5 12h.1M8.5 12h.1M12 12h.1M15.5 12h.1M19 12h.1M8 15h8',
  gauge: 'M3 18a10 10 0 1 1 18 0M12 15l4-6M6 15h1m10 0h1M12 6v1',
  close: 'M5 5l14 14M5 19 19 5',
  save: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
}
export function ico(k) {
  return (
    '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="' +
    (['pause', 'play', 'step'].includes(k) ? 'currentColor' : 'none') +
    '" aria-hidden="true"><path d="' +
    paths[k] +
    '"/></svg>'
  )
}
export function icons() {
  document
    .querySelectorAll('[data-ico]')
    .forEach((n) => n.insertAdjacentHTML('afterbegin', ico(n.dataset.ico)))
  $('ticks').innerHTML = '<i></i>'.repeat(16)
  $('liftMeter').style.setProperty('--free-lift', (T.free / T.lift) * 100 + '%')
  mountSupport()
}
let timeout
export function toast(str) {
  $('toast').textContent = str
  $('toast').hidden = false
  clearTimeout(timeout)
  timeout = setTimeout(() => ($('toast').hidden = true), 2500)
}
function show(id, str) {
  if ($(id).textContent !== str) $(id).textContent = str
}
const ink = '#d2deea',
  teal = '#63ffdf',
  gold = '#ffc263',
  muted = '#93a4b3'
function plot(s, history, preview, alert, trailStart) {
  const corners = s.corners
  const g = $('map').getContext('2d')
  g.setTransform(2, 0, 0, 2, 0, 0)
  g.clearRect(0, 0, 280, 195)
  const scale = 77,
    px = (x) => 140 + x * scale,
    py = (z) => 162 + z * scale
  const text = (x, y, v, col = ink, size = 13, font = 'Plex') => {
    g.font = '500 ' + size + 'px ' + font + ',Arial'
    g.textAlign = 'center'
    g.fillStyle = col
    g.fillText(v, x, y)
  }
  const rect = (x, y, w, h, r, c) => {
    g.beginPath()
    g.roundRect(x - w / 2, y - h / 2, w, h, r)
    g.fillStyle = c
    g.fill()
  }
  const line = (a, b, c, d, col = '#8895a180', w = 1) => {
    g.beginPath()
    g.moveTo(a, b)
    g.lineTo(c, d)
    g.strokeStyle = col
    g.lineWidth = w
    g.stroke()
  }
  text(140, 12, 'FORKS', muted, 10, 'Inter')
  const y = Math.max(23,py(s.dock || s.picker ? face(s).z : -T.head - s.reach))
  for (let i of [-1, 1]) {
    if (!s.dock) rect(px(i * s.spec.front), 88, 9, 115, 3, '#364653')
    rect(px(i * s.spec.forkOffset + s.shift), (y + 18) / 2, 7, Math.max(1, y - 18), 1, '#778692')
  }
  rect(px(s.shift), y, 63, 5, 1, '#718391')
  if (s.dock) rect(140,110,83,129,19,"#63748535")
  else rect(140, 132, 85, 91, 13, '#63748535')
  g.beginPath()
  for (const [x, z] of corners) g.lineTo(px(x), py(z))
  g.closePath()
  g.fillStyle = '#5de9d820'
  g.fill()
  g.lineWidth = 1.4
  g.strokeStyle = '#69cebd'
  g.stroke()
  g.setLineDash([3, 4])
  line(140, 21, 140, 178, '#9bcbce65')
  line(77, 101, 203, 101, '#9bcbce65')
  g.setLineDash([])
  if (alert && alert.edge >= 0) {
    const [a, b] = corners[alert.edge],
      [c, d] = corners[(alert.edge + 1) % 4]
    const color = alert.level === 'red' ? '#ff7066' : '#ffbf62'
    g.save()
    g.lineCap = 'round'
    line(px(a), py(b), px(c), py(d), color + '38', 10)
    line(px(a), py(b), px(c), py(d), color, 3.6)
    g.restore()
  }
  // Round by largest remainder so percentages sum to exactly 100.
  const sum = s.wheels.reduce((n, w) => n + w.filtered, 0)
  const smooth = s.wheels.map((w) => (s.totalNormal > 1 && sum > 0 ? (100 * w.filtered) / sum : 0))
  const rounded = smooth.map(Math.floor)
  const order = [0, 1, 2, 3].sort((i, j) => smooth[j] - rounded[j] - (smooth[i] - rounded[i]))
  const count = 100 - rounded.reduce((a, b) => a + b, 0)
  if (s.totalNormal > 1) for (let k = 0; k < Math.min(count, 4); k++) rounded[order[k]]++
  for (const [i, w] of s.wheels.entries()) {
    if(w.inactive)continue
    const x = px(w.x),
      y = py(w.z),
      side = Math.sign(w.x)||-1,
      perc = smooth[i]
    const col = w.gap > 0.002 ? '#ff7064' : perc < 4 ? gold : ink
    line(x + side * 9, y, 140 + side * 90, y, '#728397')
    text(140 + side * 115, y + 4, rounded[i] + '%', col)
    rect(140 + side * 115, y + 13, 37, 3, 1, '#4b5968')
    const len = clamp((perc * 37) / 55, 0, 37)
    rect(140 + side * 115 + (len - 37) / 2, y + 13, len, 3, 1, col)
    g.save()
    g.translate(x, y)
    g.rotate(-w.steer)
    if (s.dock && i >= 2) g.scale(0.82,0.80)
    rect(0, 0, 12, 24, 3, '#0f1921')
    rect(0, 0, 8, 20, 2, col)
    if (w.wet) rect(0, 0, 7, 19 * w.wet, 1, '#599fdf')
    if (i < 2 && !s.dock) line(-5, 0, 5, 0, '#19232b', 2)
    g.restore()
  }
  // Reserve the two outer columns for wheel shares, even far outside.
  const point = (p) => [clamp(px(p.x), 63, 217), clamp(py(p.z), 30, 179)]
  // Gold = measured history. The future path uses small spaced dashes.
  if ($('trail').checked && !s.tip) {
    let prev = null
    for (let i = Math.max(0, history.length - 41); i < history.length; i++) {
      const row = history[i]
      if (row[0] < trailStart || row[25] == null || row[26] == null) {
        prev = null
        continue
      }
      const a = point({ x: row[25], z: -row[26] })
      if (prev)
        line(...prev, ...a, 'rgba(255,193,99,' + clamp((2 - s.clock + row[0]) * 0.36, 0, 0.72) + ')', 2.4)
      prev = a
    }
    if (prev && s.line) line(...prev, ...point(s.line), gold + 'c2', 2.4)
  }
  if (preview) {
    g.save()
    g.lineCap = 'round'
    g.lineWidth = 2.1
    g.strokeStyle = '#cbb5ff'
    g.setLineDash([1.6, 4.2])
    g.beginPath()
    let pen = false
    for (const p of [s.line, ...preview.path]) {
      if (!p) {
        pen = false
        continue
      }
      if (pen) g.lineTo(...point(p))
      else g.moveTo(...point(p))
      pen = true
    }
    g.stroke()
    if (preview.line) {
      // A larger outline keeps the live diamond visible at rest.
      const [x, y] = point(preview.line)
      g.translate(x, y)
      g.rotate(Math.PI / 4)
      g.fillStyle = '#ad8eff40'
      g.fillRect(-10.5, -10.5, 21, 21)
      g.setLineDash([4, 3])
      g.strokeStyle = '#d1baff'
      g.lineWidth = 2
      g.strokeRect(-10.5, -10.5, 21, 21)
    }
    g.restore()
  }
  if (s.plumb && s.line) line(...point(s.plumb), ...point(s.line), gold, 1.8)
  if (s.plumb) {
    const [x, y] = point(s.plumb)
    g.beginPath()
    g.arc(x, y, 5, 0, Math.PI * 2)
    g.fillStyle = teal
    g.fill()
    g.lineWidth = 1.7
    g.strokeStyle = '#153539'
    g.stroke()
  }
  if (s.line) {
    const [x, y] = point(s.line)
    g.save()
    g.translate(x, y)
    g.rotate(Math.PI / 4)
    g.lineWidth = 2
    g.strokeStyle = gold
    g.strokeRect(-7, -7, 14, 14)
    g.restore()
  }
}
const fixed = (n, k = 1) => (Math.abs(n) < 0.5 * 10 ** -k ? (0).toFixed(k) : n.toFixed(k))
// Keep the force and moment arm together. The marker is a position along
// the blade, independent of how much of the pallet is still on the floor.
let support, leftGauge, rightGauge
function mountSupport() {
  support = document.createElement('div')
  support.id = 'forkSupport'
  support.hidden = true
  support.title =
    'The percentage shows how much of the load the truck supports. Each blade reads normal force and distance from its heel.'
  support.innerHTML =
    '<div class="supportHead"><strong id="supportState"></strong><span>From heel</span></div>'
  const gauge = (side) => {
    const el = document.createElement('div')
    el.className = 'bladeGauge'
    el.setAttribute('aria-label', side + ' blade')
    el.innerHTML = '<span>' + side[0] + '</span><b></b><i aria-hidden="true"><em></em></i><b></b>'
    support.append(el)
    return { el, force: el.children[1], dot: el.querySelector('em'), distance: el.children[3] }
  }
  leftGauge = gauge('Left')
  rightGauge = gauge('Right')
  $('bendView').after(support)
}
function updateGauge(g, force, at, length) {
  const value = Math.round(force / 100)
  const mm = force > 1 && Number.isFinite(at) ? Math.round(at * 1000) : null
  if (g.value !== value) {
    g.value = value
    g.force.textContent = fixed(value / 10) + ' kN'
  }
  if (g.mm !== mm || g.length !== length) {
    g.length = length
    g.mm = mm
    g.el.classList.toggle('idle', mm == null)
    g.distance.textContent = mm == null ? '—' : mm + ' mm'
    if (mm != null) g.dot.style.left = clamp(mm / (10 * length), 0, 100) + '%'
  }
}
function showSupport(s, gauges, stack) {
  const p = s.pickup
  const loose = s.borne?.filter(item => item.box !== p?.box && item.lift >= 0.5).length || 0
  const released = p?.state === 'released' && !loose
  const mass = Math.round(gauges.netKg)
  const back = clamp(Math.round(gauges.backrestKg), 0, mass)
  $('loadSplit').hidden = !back
  if (back) {
    show('forkKg', (mass - back).toLocaleString('en-CA') + ' kg')
    show('backKg', back.toLocaleString('en-CA') + ' kg')
  }
  const force = Math.round(gauges.netN)
  const reading = mass || force || s.load || p?.box || s.cfg.testSide ? mass : null
  if (support.mass !== reading) {
    support.mass = reading
    show('kg', reading == null ? 'Empty' : reading.toLocaleString('en-CA') + ' kg')
    $('loadForce').hidden = reading == null
    $('payload').classList.toggle('hasForce', reading != null)
  }
  if (support.newtons !== force) {
    support.newtons = force
    show('netN', force.toLocaleString('en-CA') + ' N')
  }
  const onLeg = s.legLeftN+s.legRightN>25
  const hide = !p && !s.load && !loose && !onLeg
  if (support.hidden !== hide) support.hidden = hide
  if (hide) return
  const gripped = s.jaws && s.load
  const state = gripped && s.bearingShare >= 0.005 ? 'shared' : p?.state ?? 'carried'
  if (support.dataset.state !== state) support.dataset.state = state
  const label = released
    ? 'Lost support · ' + fixed(Math.max(0, s.clock - p.time)) + ' s ago'
    : state === 'slipping'
      ? 'Slipping'
      : state === 'shared'
        ? (gripped ? 'Gripped' : 'Shared') + ' · ' + Math.round(100 * (1 - gauges.bearingShare)) + '% on truck'
        : loose && !stack
          ? (s.load ? (s.jaws ? 'Gripped + ' : 'On forks + ') : '') + loose + ' loose'
          : s.flex.clamp ? 'Gripped' : 'On forks'
  show('supportState', onLeg ? (s.legLeftN>s.legRightN?'L':'R')+' baseleg · '+fixed((s.legLeftN+s.legRightN)/1000)+' kN' : label)
  // An average that spans a fracture can project a force onto missing steel.
  const shown=brokenPair(s.flex) ? s.flex : gauges.flex
  updateGauge(leftGauge,released ? 0 : shown.left.force,shown.left.at,bladeEnd(s.flex.left))
  updateGauge(rightGauge,released ? 0 : shown.right.force,shown.right.at,bladeEnd(s.flex.right))
}
// Keep the same button footprint in the cab. Escalate from tip motion to
// condition at 1% damage. Once a blade separates, a tip reading is invalid.
function bladeSummary(flex,averaged){
  const left=flex.left.plastic, right=flex.right.plastic
  const l=left?.fracture, r=right?.fracture
  const bent=p=>p ? Math.hypot(p.tipX,p.tipY,p.tipZ)*1000 : 0
  const permanent=Math.max(bent(left),bent(right))>=.0005
  const crack=!!(l?.crack || r?.crack || l?.broken || r?.broken)
  const damaged=crack || l?.damage>=.01 || r?.damage>=.01
  const button=$('bendView')
  button.toggleAttribute('data-set',permanent || damaged)
  button.toggleAttribute('data-crack',crack)
  $('tipUnit').toggleAttribute('hidden',damaged)
  show('tipLabel',crack?'Blades':damaged?'Damage':permanent?'Tip Δ':'Tip flex')
  function reading(f,b){
    if(!damaged)return fixed(b.tip*1000)
    if(f?.broken)return 'Broken'
    if(f?.crack)return 'Cracked'
    if(crack && !f?.damage)return 'Intact'
    return damagePct(f?.damage)
  }
  show('tipL',reading(l,averaged.left))
  show('tipR',reading(r,averaged.right))
  $('tipL').toggleAttribute('data-fault',!!(l?.broken || l?.crack))
  $('tipR').toggleAttribute('data-fault',!!(r?.broken || r?.crack))
  const details=p=>{
    const f=p?.fracture
    if(f?.broken)return 'broken at '+station(f)+' from heel'
    if(f?.crack)return 'crack '+f.depthMM.toFixed(2)+' mm deep at '+station(f)+' from heel'
    return (damaged?'damage '+damagePct(f?.damage)+', ':'')+'set '+bent(p).toFixed(3)+' mm'
  }
  const title=damaged || permanent ? 'L '+details(left)+' · R '+details(right)+' · Press 5 for details' :
    'Tip drop from the original profile · Press 5 for permanent set'
  if(button.title!==title)button.title=title
}
function stabilityStatus(s, alert, margin, speed) {
  if (s.tip) return [s.fallen ? 'Overturn' : 'High lean', 'bad']
  if (s.liftTime > 0.025) return ['Wheel lift', 'bad']
  if (margin < 0) return ['Outside', 'bad']
  if (alert?.ahead) return ['Ahead', alert.level === 'red' ? 'bad' : 'warn']
  if (alert?.title === 'Lost support') return ['Load off', 'bad']
  if (alert?.title === 'Pallet moving') return ['Slipping', 'warn']
  if (alert?.over) return ['Heavy load', 'bad']
  if (margin < 0.1) return ['Near edge', 'warn']
  if (alert?.level === 'amber') return ['Uneven', 'warn']
  if (s.contact) return ['Contact', 'warn']
  return [speed > 0.07 || Math.abs(s.act.h) > 0.01 ? 'Tracking' : 'Settled', 'ok']
}
function forecastHud(s, preview, alert) {
  const projected = preview?.line?.margin
  const on = $('forecast').getAttribute('aria-pressed') === 'true'
  const value = Number.isFinite(projected)
    ? fixed(1000 * projected, 0) + ' mm'
    : preview?.lean
      ? 'High lean'
      : '—'
  show('futureMargin', on ? ($('forecast').classList.contains('computing') ? '…' : value) : '')
  $('futureMargin').classList.toggle('outside', projected < 0 || !!preview?.lean)
  const level = alert?.level || ''
  const panel = $('balance'),
    card = $('advisory')
  if (panel.dataset.level !== level) panel.dataset.level = level
  if (card.dataset.level !== level) card.dataset.level = level
  card.hidden = !level
  show('alertTitle', alert?.title || '')
  show('alertDetail', alert?.detail || '')
  $('mass').classList.toggle('over', !!alert?.over)
  const massTitle = alert?.over
    ? 'Cargo exceeds the ' + s.spec.cap.toLocaleString('en-CA') + ' kg nominal reference. The scale shows the portion currently supported.'
    : 'Displayed vertical force divided by 9.80665 m/s². Change averaging in H → Readouts.'
  if ($('mass').title !== massTitle) $('mass').title = massTitle
}
const driveLabels = {
  neutral: 'Neutral',
  drive: 'Driving',
  coast: 'Coasting',
  plug: 'Plugging',
  plugSlip: 'Plug slip',
  autoPlug: 'Auto plug',
  locked: 'Locked',
}
function deadmanGauge(s) {
  const timer = $('deadmanTimer')
  const released = s.deadmanTime > 0
  if (timer.hidden === released) timer.hidden = !released
  if (!released) return
  const steer = steerDelay - s.deadmanTime
  const lower = s.cfg.deadmanDelay - s.deadmanTime
  if (s.powerLoss) {
    show('steerTimer', 'Steer off')
    show('lowerTimer', s.lowerOnly && lower > 0 ? '↓ ' + Math.ceil(lower) + ' s' : 'Horn only')
    return
  }
  show('steerTimer', steer > 0 ? 'Steer ' + Math.ceil(steer) + ' s' : 'Steer off')
  show('lowerTimer', lower > 0 ? 'Tilt/↓ ' + Math.ceil(lower) + ' s' : steer > 0 ? 'Tilt/↓ off' : 'Horn only')
}
// Keep a short changeover visible for a glance after the clank. Use the
// simulation clock so pausing and slow motion preserve the cue.
let mastRun, mastHits, mastUntil
function mastGauge(s) {
  if (mastRun !== s || s.mastHits < mastHits) {
    mastRun = s
    mastHits = s.mastHits
    mastUntil = -1
  }
  if (s.mastHits > mastHits) {
    mastHits = s.mastHits
    mastUntil = s.clock + 0.75
  }
  const active = s.transferring || s.clock < mastUntil
  $('liftMeter').classList.toggle('changeover', active)
  show('liftLabel', active ? (s.mastDir > 0 ? 'Mast ↑' : 'Mast ↓') : 'Lift')
}
let lastSparkRow
export function hud(s, history, preview, warning, trailStart, gauges = s, showGraphs = true) {
  const alert = $('warnings').checked ? warning : null
  forecastHud(s, preview, alert)
  drawTiller(s)
  const v = s.groundSpeed * 3.6,
    mm = s.line?.margin
  const time = Math.round(s.clock * TPS) / TPS + 0.0000001
  show(
    'timer',
    String(Math.floor(time / 60)).padStart(2, '0') +
      ':' +
      String(Math.floor(time % 60)).padStart(2, '0') +
      '.' +
      Math.floor((time % 1) * 10),
  )
  const stack = chepStack(s)
  showSupport(s, gauges, stack)
  const payload = s.load || s.pickup?.box?.p
  const tank = payload?.kind === 'ibc'
  const extra = s.toolKg ? ' · ' + s.toolKg + ' kg tool' : ''
  const mounted = tools[s.cfg.attachment]
  const loadTitle = stack ? stack.length + ' CHEP pallets' : payload
    ? cargoName(payload)
    : s.flex.clamp
      ? 'Drum gripper'
      : s.flex.extended
        ? 'Extensions'
        : 'Bare forks'
  const cargoKg = stack ? stack.reduce((kg, part) => kg + part.box.p.mass, 0) : payload?.mass
  const item = payload && !tank ? ' · ' + cargoKg.toLocaleString('en-CA') + ' kg' : ''
  show('cargoType', loadTitle + (tank ? ' · ' + Math.round(payload.fill * 10) + ' L' : item))
  const slosh = tank && s.cfg.liquidMotion
  const shift = slosh ? Math.round(Math.hypot(payload.lateral, payload.depth - 0.6) * 1000) : 0
  show(
    'cargoCue',
    tank
      ? slosh
        ? shift + ' mm shift'
        : 'Fixed liquid'
      : brokenPair(s.flex)
        ? 'L '+Math.round(1000*bladeEnd(s.flex.left))+' · R '+Math.round(1000*bladeEnd(s.flex.right))+' mm'
        : s.flex.clamp
          ? (s.load ? 'Ø ' : '') + Math.round(1000 * (s.jaws.right - s.jaws.left)) + ' mm'
          : s.flex.extended
            ? '1.50 m'
            : '1.07 m',
  )
  $('cargoInfo').title =
    mounted.name +
    extra +
    (payload ? ' · Individual item ' + payload.mass.toLocaleString('en-CA') + ' kg' : '') +
    (brokenPair(s.flex) && !tank ? ' · Remaining length from each heel' : '') +
    (s.jaws ? ' · Inside jaw spacing' : '') +
    (tank ? ' · Horizontal displacement of the gross load centre from rest' : '')
  if (s.flex.clamp) {
    const mode = s.jaws.mode
    const close = mode === 'open' || mode === 'opening'
    show('gripAction', s.load ? 'Release drum' : close ? 'Close jaws' : 'Open jaws')
    const state = s.load ? 'held' : s.canGrip ? 'ready' : mode
    if ($('gripButton').dataset.state !== state) $('gripButton').dataset.state = state
  }
  show('speed', fixed(v))
  let wet = 0, snowy = false
  for (const w of s.wheels) {
    wet = Math.max(wet,w.wet)
    if (w.onSnow && w.normal > 1) snowy = true
  }
  const badge = $('roadBadge')
  badge.hidden = !snowy && !wet
  if (!badge.hidden) {
    const road = snowy ? 'snow' : 'wet'
    if (badge.dataset.road !== road) {
      badge.dataset.road = road
      badge.title = (snowy ? 'Snow contact' : 'Wet tread') + ' · wettest tyre · V for individual values'
      $('roadSymbol').setAttribute('d',snowy
        ? 'M8 1v16M1 5l14 8M1 13l14-8M6 2l2 2 2-2M6 16l2-2 2 2M1 8l3-1-1-3M13 14l-1-3 3-1M1 10l3 1-1 3M13 4l-1 3 3 1'
        : 'M8 1C6 5 2.5 8 2.5 11a5.5 5.5 0 0 0 11 0C13.5 8 10 5 8 1Z M5.5 11q0 2 2 2.5')
    }
    show('treadMoisture', Math.round(100*wet)+'%')
  }
  const drive = s.wheels[driveIndex(s)]
  show('wheelSpeed', fixed(Math.abs(drive.tread) * 3.6))
  show('wheelRpm', fixed(drive.rpm, 0))
  $('wheelView').classList.toggle('scrub', Math.abs(drive.longSlip) > 0.07)
  const neutral = Math.abs(s.speed) < stoppedSpeed
  show('direction', neutral ? 'N' : s.speed * travelSign(s) > 0 ? 'F' : 'R')
  const mode = s.pack.plugSlip ? 'plugSlip' : drive.brakeMode
  if ($('dirtext').dataset.mode !== mode) {
    $('dirtext').dataset.mode = mode
    show('dirtext', driveLabels[mode])
  }
  deadmanGauge(s)
  show('steer', fixed(s.steer / DEG, 1) + '°')
  $('needle').setAttribute('transform', 'rotate(' + s.steer / DEG + ' 42 41)')
  show('limit', fixed(s.limit * 3.6))
  const turningLimit = s.dock && s.turnCap < s.spec.travelMax && s.limit === s.turnCap
  $('limit').style.color = s.cfg.limits && (s.limit < 2 || turningLimit) ? '#ffcd80' : ''
  const capLabel = !s.cfg.limits ? 'Test mode · travel limits off'
    : turningLimit ? 'Steering limit · Ground speed · target ' + fixed(s.turnTarget * 3.6) + ' km/h'
    : s.limit < 2 ? 'Ground speed limited by lift height or reach' : 'Maximum ground speed'
  if ($('limit').title !== capLabel) $('limit').title = capLabel
  for (let i = 0; i < 16; i++) $('ticks').children[i].classList.toggle('active', v > i * 0.8125 + 0.06)
  show('cg', fixed(s.heightAGL, 2))
  show('margin', !s.tip && Number.isFinite(mm) ? fixed(1000 * mm, 0) : '—')
  $('margin').style.color = mm < 0 ? 'var(--hot)' : mm < 0.1 ? 'var(--gold)' : ''
  show('roll', fixed(s.roll))
  show('pitch', fixed(s.pitch))
  show('lift', fixed(gauges.h, 2) + ' m')
  mastGauge(s)
  bladeSummary(s.flex,gauges.flex)
  show('reach', fixed(gauges.reach * 1000, 0) + ' mm')
  show('tilt', fixed(gauges.tilt) + '°')
  show('shift', fixed(gauges.shift * 1000, 0) + ' mm')
  $('liftBar').style.width = (s.h / s.spec.lift) * 100 + '%'
  $('reachBar').style.width = (s.reach / T.reach) * 100 + '%'
  show('lateral', fixed(s.accBody.x / G, 2) + ' g')
  const [msg, statusClass] = stabilityStatus(s, alert, mm, v)
  $('status').className = statusClass
  if ($('status').textContent !== msg) $('status').innerHTML = '<i></i>' + msg
  const last = s.events.at(-1)
  const hint = s.tip
    ? ''
    : last && time - last.t < 1.5 && /Picked|set down/.test(last.msg)
      ? last.msg
      : s.tiltStall
        ? 'Tilt limited · carriage supported'
        : s.slack > 0.0005 || s.underForce > 100
          ? 'Carriage float · ' +
            fixed(s.slack * 1000) +
            ' mm' +
            (s.underForce > 100 ? ' · ' + fixed(s.underForce / 1000, 2) + ' kN' : '')
          : s.hint || s.contact
  const jam = s.liftTime > 0.7 && s.groundSpeed < 0.08 && !s.tip
  const supportedSlide =
    s.pickup?.box && s.pickup.left + s.pickup.right > 1 && s.pushText.startsWith('Sliding')
  const message = s.lowerOnly && !s.tip
    ? s.deadmanTime > s.cfg.deadmanDelay
      ? 'Battery empty · Release Space to lower'
      : 'Battery empty · ↓ to lower'
    : jam
      ? 'Wheels off floor · F8 to recover'
      : s.clock - s.pushAt < 0.18 && !s.tip && !supportedSlide
        ? s.pushText
        : hint
  $('hint').hidden = !message
  show('hint', message)
  $('recover').classList.toggle('suggest', jam)

  // In the touch layout the plots live in a closed dialog. Compute them
  // from the current state on entry, without redrawing hidden canvases.
  if (!showGraphs) return
  if (!$('readingsTable').hidden) {
    const pair = (i, j) => fixed(s.wheels[i].normal / 1000) + ' / ' + fixed(s.wheels[j].normal / 1000) + ' kN'
    const displayed = s.displayMass || s.mass
    show('readMass', displayed.mass.toLocaleString('en-CA') + ' kg')
    show('readFwd', fixed(-displayed.c.z * 1000, 0) + ' mm')
    show('readRight', fixed(displayed.c.x * 1000, 0) + ' mm')
    show('readStatic', s.plumb && !s.tip ? fixed(s.plumb.margin * 1000, 0) + ' mm' : '—')
    show('readAccel', fixed(-s.accBody.z / G, 2) + ' g')
    show('readFront', pair(0, 1))
    show('readRear', s.picker?fixed(s.wheels[3].normal/1000)+' kN':pair(3, 2))
  } else plot(s, history, preview, alert, trailStart)
  // The lateral graph only changes on a new 20 Hz sample. Use row identity
  // so resets, recovery and a full rolling history all refresh correctly.
  const latest = history.at(-1)
  if (latest && latest === lastSparkRow) return
  lastSparkRow = latest
  const g = $('spark').getContext('2d')
  g.clearRect(0, 0, 200, 50)
  g.strokeStyle = '#62727f'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(0, 25)
  g.lineTo(200, 25)
  g.stroke()
  g.strokeStyle = '#5ce4d3'
  g.lineWidth = 2.8
  g.beginPath()
  for (let i = 0; i < 120; i++) {
    const r = history[history.length - 120 + i]
    g.lineTo((i / 119) * 200, 25 - clamp(r?.[16] || 0, -0.55, 0.55) * 43)
  }
  g.stroke()
}
