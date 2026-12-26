import { drive } from './wheels.js'
import { reachPhaseAmps } from './tractionMeter.js'
import { DEG } from './spec.js'
import { baseRate, steeringCurve } from './steeringRate.js'
import { unwindFactor, keyRampSeconds, exitRampSeconds, catchSeconds } from './steeringKeys.js'
import { sweepGain, approachWidth } from './reachSweep.js'
import { drawRatePlot } from './ratePlot.js'
import { massGroups } from './inertia.js'
import { $ } from './hud.js'

const axleLabels = ['Drive L','Drive R','Steer R','Steer L']
const reachLabels = ['Load L', 'Load R', 'Idler R', 'Drive L']
const cell = (el, v) => {
  if (el.textContent !== v) el.textContent = v
}
const str = (v, n = 2) => (Math.abs(v) < 0.5 * 10 ** -n ? (0).toFixed(n) : v.toFixed(n))
const row = (body, label, n) => {
  const tr = body.insertRow()
  tr.insertCell().textContent = label
  for (let i = 0; i < n; i++) tr.insertCell()
  return tr
}
// Keep a short, display-only voltage history on the live inspector.
// Sample simulation time, so slow motion and pausing preserve the trace.
function drawTrace(history, now) {
  const ctx = $('packChart').getContext('2d')
  const last = history.at(-1)
  if (!last) return
  let min = last.v, max = last.ocv
  for (const p of history) {
    min = Math.min(min, p.v, p.ocv)
    max = Math.max(max, p.v, p.ocv)
  }
  const high = Math.ceil(max + 0.1)
  const low = Math.min(high - 4, Math.floor(min - 0.1))
  const y = v => 8 + 49 * (high - v) / (high - low)
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.clearRect(0, 0, 430, 65)
  ctx.fillStyle = '#ffc77329'
  for (let i = 1; i < history.length; i++) {
    if (!history[i].plug) continue
    const start = Math.max(39, 426 - (now - history[i-1].t) * 32.25)
    ctx.fillRect(start, 8, 426 - (now - history[i].t) * 32.25 - start, 49)
  }
  ctx.strokeStyle = '#ffffff20'
  ctx.lineWidth = 1
  ctx.font = '11px Plex,monospace'
  ctx.fillStyle = '#acbac7'
  ctx.beginPath()
  for (const voltage of [high, low]) {
    ctx.fillText(voltage + ' V', 2, y(voltage) + 4)
    ctx.moveTo(39, y(voltage))
    ctx.lineTo(426, y(voltage))
  }
  for (let i=1; i<4; i++) {
    const x = 39 + (426 - 39) * i/4
    ctx.moveTo(x, 8)
    ctx.lineTo(x, 57)
  }
  ctx.stroke()
  for (const field of ['ocv', 'v']) {
    ctx.beginPath()
    ctx.strokeStyle = field === 'ocv' ? '#bccad3' : '#67e8d5'
    ctx.setLineDash(field === 'ocv' ? [4, 4] : [])
    ctx.lineWidth = field === 'ocv' ? 1.3 : 1.8
    for(const p of history) ctx.lineTo(426 - (now - p.t) * 32.25, y(p[field]))
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.fillStyle = '#67e8d5'
  ctx.arc(426, y(last.v), 2.5, 0, Math.PI * 2)
  ctx.fill()
}

const tractionLabels = {
  normal: 'Monitoring', spin: 'Wheelspin', reduce: 'Reducing', recover: 'Restoring',
}

function packReadings(s, history) {
  const p = s.pack
  const off = s.powerLoss || p.depleted
  const status = s.lowerOnly ? (s.tip || s.deadmanTime > s.cfg.deadmanDelay ? 'Depleted' : 'Lower only')
    : s.powerLoss ? 'Disconnected' : p.depleted ? 'Depleted' : p.limited ? 'Power limited'
    : p.regenLimited ? 'Regen limited' : p.amps < 0 ? 'Regenerating' : p.amps > 10 ? 'Discharging' : 'Idle'
  const mode = off ? 'off' : p.limited ? 'limited' : p.charge < 20 ? 'low' : 'on'
  if ($('batteryData').dataset.mode !== mode) $('batteryData').dataset.mode = mode
  cell($('packState'), status)
  $('packFill').style.width = str(p.charge, 1) + '%'
  cell($('packCharge'), str(p.charge, 1) + '%')
  cell($('packVolts'), str(p.volts) + ' V')
  cell($('packDrop'), str(p.drop) + ' V')
  cell($('packRest'), str(p.ocv) + ' V')
  cell($('packMin'), str(p.minimum) + ' V')
  cell($('packAmps'), str(p.amps, 1) + ' A')
  cell($('packPower'), str(p.watts / 1000) + ' kW')
  cell($('packHealth'), str(p.health, 0) + '%')
  cell($('packAh'), str(p.ah, 0) + ' Ah')
  let torque = 0
  for (const w of s.wheels) if (w.powered) torque += w.driveForce * w.radius
  cell($('driveTorque'), str(torque, 0) + ' N·m')
  cell($('drivePower'), str(p.motorWatts / 1000) + ' kW')
  const meter = $('tractionMeter')
  meter.hidden = s.picker || s.dock
  if (!meter.hidden) {
    const w = s.wheels[drive]
    const state = w.tractionState ?? 'normal'
    if (meter.dataset.state !== state) meter.dataset.state = state
    cell($('tractionAmps'), str(reachPhaseAmps(w), 1) + ' A')
    cell($('tractionLimit'), str(100 * (w.tractionScale ?? 1), 0) + '%')
    cell($('tractionState'), tractionLabels[state])
  }
  const summary = $('plugSummary')
  summary.hidden = p.plugMinimum === null
  if (!summary.hidden) {
    summary.classList.toggle('active', p.plugActive)
    cell($('plugState'), p.plugAuto ? (p.plugActive ? 'Auto plug' : 'Last auto plug') :
      (p.plugActive ? 'Plugging' : 'Last plug'))
    cell($('plugSlip'), p.plugHadSlip ? 'Reverse slip' : 'No reversal')
    cell($('plugMin'), str(p.plugMinimum) + ' V')
    cell($('plugDrop'), str(p.plugPeakDrop) + ' V')
    cell($('plugDraw'), str(p.plugPeakDraw, 1) + ' A')
  }
  drawTrace(history, s.clock)
}

export class Inspector {
  constructor(view) {
    this.view = view
    this.mode = ''
    this.selected = 'Carriage'
    this.wheels = reachLabels.map((l) => row($('wheelRows'), l, 7))
    $('wheelView').onclick = () => this.open(this.mode === 'wheel' ? '' : 'wheel')
    $('massView').onclick = () => this.open(this.mode === 'mass' ? '' : 'mass')
    $('dismissInspect').onclick = () => this.open('')
    $('wheelTab').onclick = () => this.open('wheel')
    $('massTab').onclick = () => this.open('mass')
    $('batteryTab').onclick = () => this.open(this.mode === 'battery' ? '' : 'battery')
  }
  open(mode) {
    this.mode = mode
    if (mode === 'mass') {
      this.view.mark = true
      $('mark').classList.add('on')
    }
    $('inspector').hidden = !mode
    $('batteryData').hidden = mode !== 'battery'
    $('batteryTab').setAttribute('aria-pressed', String(mode === 'battery'))
    $('batteryTab').classList.toggle('active', mode === 'battery')
    $('wheelData').hidden = mode !== 'wheel'
    $('massData').hidden = mode !== 'mass'
    $('wheelTab').classList.toggle('active', mode === 'wheel')
    $('massTab').classList.toggle('active', mode === 'mass')
    $('wheelView').setAttribute('aria-expanded', mode === 'wheel')
    $('massView').setAttribute('aria-pressed', mode === 'mass')
    $('massView').classList.toggle('on', mode === 'mass')
    $('inspector').querySelector('.inspectBody').scrollTop = 0
    this.view.component = null
    this.view.dirty = true
    this.prev = null
  }
  update(s, gauges = s) {
    if (this.pack !== s.pack) {
      this.pack = s.pack
      this.trace = []
      this.prev = null
    }
    const last = this.trace.at(-1)
    const sample = !last || s.clock - last.t > (this.mode === 'battery' ? 1/24 - 1e-7 : 0.09999) ||
      last.plug !== s.pack.plugActive || last.traction !== s.wheels[drive].tractionState
    if (sample) {
      this.trace.push({ t: s.clock, v: s.pack.volts, ocv: s.pack.ocv, plug: s.pack.plugActive, traction:s.wheels[drive].tractionState })
      while (this.trace[0].t < s.clock - 12) this.trace.shift()
    }
    if (this.mode === 'battery') {
      cell($('packNet'), Math.round(gauges.netKg).toLocaleString('en-CA') + ' kg')
      if (sample || this.prev !== this.pack) packReadings(s, this.trace)
      this.prev = this.pack
    } else if (this.mode === 'wheel') {
      const fine = !!(s.operatorInput?.keySteer ? s.operatorInput.keyFine : s.operatorInput?.fine)
      const curve = steeringCurve(s), speed = curve.input(s)
      const cap = curve.rate(speed) * (fine ? 0.35 : 1)
      const active = !s.steerHold ? '' : s.steer * s.steerHold < 0 ? 'return' : 'turn'
      const chart = $('steeringResponse')
      if (chart.dataset.active !== active) chart.dataset.active = active
      const sweep = !s.picker && !s.dock && (s.steerCross != null ||
        (active === 'return' && Math.abs(s.steer)<=approachWidth))
      const crossing = s.picker && active === 'turn' && s.steerCross != null
      const catching = crossing && s.steerCross < 0
      const duration = catching ? catchSeconds(s) : crossing ? exitRampSeconds(s) : keyRampSeconds(s, active === 'return')
      const rateLabel = catching ? 'Straight' : fine ? 'Shift A/D' : 'A/D'
      cell($('rateHeading'), sweep
        ? 'Limit · '+str(cap*sweepGain(s.steer*Math.sign(s.steerHold))/DEG,1)+'°/s'
        : rateLabel + ' · ' + Math.round(1000*duration) + ' ms')
      cell($('keyReturnRate'),str(cap * unwindFactor / DEG,1) + '°/s')
      cell($('keyMaxRate'),str(cap / DEG,1) + '°/s')
      cell($('keyRateRatio'),str(100 * cap / baseRate,1) + '%')
      cell($('steeringSpeed'),str(speed,1) + ' ' + curve.unit)
      cell($('steeringSource'),curve.unit === 'km/h' ? 'Ground' : 'SMA ' + s.rpmSamples.length + ' · 1 s')
      drawRatePlot($('steeringRatePlot'), curve, speed, fine, active)
      const r = s.coastMeter.run
      const label = !r ? '' : r.active ? 'Coasting' : r.partial ? 'Interrupted' : 'Last coast'
      const mode = r ? r.profile[0].toUpperCase() + r.profile.slice(1) : ''
      cell($('coastStatus'), r ? label + ' · ' + mode : 'Release travel to measure a coast.')
      cell(
        $('coastReadout'),
        r
          ? 'From ' +
              str(r.speed * 3.6, 1) +
              ' km/h  ·  ' +
              str(r.distance) +
              ' m  ·  ' +
              str(r.elapsed) +
              ' s'
          : '',
      )
      $('coastStatus').classList.toggle('coasting', !!r?.active)
      s.wheels.forEach((w, i) => {
        const tr = this.wheels[i],
          c = tr.cells,
          air = w.longSlip === null
        tr.hidden=!!w.inactive
        cell(c[0], (s.picker?['Bogie L','Bogie R','—','Drive']:s.dock ? axleLabels : reachLabels)[i])
        cell(c[1], str(w.rpm, 1))
        cell(c[2], str(w.tread * 3.6))
        cell(c[3], air ? '—' : str(w.rolling * 3.6))
        cell(c[4], air ? '—' : str(w.longSlip * 3.6))
        cell(c[5], str(w.tyreMM))
        cell(c[6], Math.round(100*w.wet) + '%')
        cell(c[7], air ? '—' : str(w.mu))
        c[6].classList.toggle('moist', w.wet > 0)
        tr.classList.toggle('powered', w.powered)
        tr.classList.toggle('snow', w.onSnow && !air)
        const road = air ? 'Off ground' : w.onSnow ? 'Snow on steel' : w.onPlate ? 'Steel' : 'Concrete'
        if (tr.title !== road) tr.title = road
        tr.classList.toggle('unloaded', air)
        c[4].classList.toggle('scrub', Math.abs(w.longSlip) > 0.07)
      })
    } else if (this.mode === 'mass' && this.prev !== s.displayMass) {
      this.prev = s.displayMass
      const groups = massGroups(s.displayMass)
      if (!groups.some((g) => g.name === this.selected)) this.selected = 'Carriage'
      if (this.rows?.length !== groups.length || groups.some((g, i) => this.rows[i].dataset.part !== g.name)) {
        const tbody = $('massRows')
        tbody.replaceChildren()
        this.rows = groups.map(({ name }) => {
          const tr = row(tbody, '', 4)
          const btn = document.createElement('button')
          tr.dataset.part = name
          btn.textContent = name === 'Pallet' ? 'Primary cargo' : name
          btn.onclick = () => {
            this.selected = name
            this.prev = null
            this.view.dirty = true
          }
          tr.cells[0].append(btn)
          tr.onclick = (e) => {
            if (e.target !== btn) btn.click()
          }
          return tr
        })
      }
      groups.forEach(({ name, m, pos }, i) => {
        const tr = this.rows[i],
          c = tr.cells
        const selected = this.selected === name
        tr.classList.toggle('selected', selected)
        c[0].firstChild.setAttribute('aria-pressed', String(selected))
        cell(c[1], m.toLocaleString('en-CA', { maximumFractionDigits: 2 }))
        cell(c[2], str(-pos.z, 3))
        cell(c[3], str(pos.x, 3))
        cell(c[4], str(pos.y, 3))
        if (selected) this.view.component = name === 'Combined' ? null : { pos, name }
      })
    }
  }
}
