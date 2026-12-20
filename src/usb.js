// Read-only Gamepad input. A calibration can be remembered, activation cannot.
// No permission requests, device output, polling or HID APIs when USB is off.
const actions = ['Reach', 'Retract', 'Tilt up', 'Tilt down', 'Shift left', 'Shift right', 'Horn', 'Brake (hold)']
const axisLabels = [
  ['Travel', 'Power unit', 'Neutral', 'Forks first'],
  ['Lift', 'Lower', 'Neutral', 'Raise'],
  ['Wheel', 'Left', 'Neutral', 'Right'],
]
const empty = () => [null, null, null]
const identity = p => JSON.stringify([p.id, p.axes.length, p.buttons.length])
const slot = p => ({ index: p.index, id: identity(p) })
const device = (pads, address) => address && pads.find(p =>
  p && p.connected !== false && p.index === address.index && identity(p) === address.id)
const storedKey = (p, version = 2) => 'reachlab.usb.v' + version + '.' + identity(p)
const inRange = (x, hi) => Number.isInteger(x) && x >= 0 && x < hi
const axisValid = x => Number.isFinite(x) && Math.abs(x) <= 1
const marksOK = a => Array.isArray(a) && a.length === 3 && a.every(axisValid) &&
  Math.abs(a[2] - a[1]) >= .025 && Math.abs(a[0] - a[1]) >= .025 &&
  (a[0] - a[1]) * (a[2] - a[1]) < 0

// Two independent half ranges support inverted axes and asymmetric travel.
// Clamping is intentional. Calibration may stop short of an electrical limit.
export function scaleAxis(raw, marks, dead) {
  if (!axisValid(raw) || !marksOK(marks)) return 0
  const [neg, mid, pos] = marks
  const sign = (raw - mid) * (pos - mid) >= 0 ? 1 : -1
  const ratio = (raw - mid) / ((sign > 0 ? pos : neg) - mid)
  return ratio <= dead ? 0 : sign * Math.min(1, (ratio - dead) / (1 - dead))
}

export function profile(p, saved) {
  const fresh = {
    ...slot(p),
    axes: [0, 1], marks: [empty(), empty()], dead: .05,
    buttons: actions.map((_, i) => i < Math.min(7, p.buttons.length) ? i + 1 : 0),
    wheel: null, pedal: null,
  }
  const c = saved
  if (!c || c.id !== fresh.id ||
      !Array.isArray(c.axes) || c.axes.length !== 2 || !c.axes.every(j => inRange(j, p.axes.length)) ||
      !Array.isArray(c.marks) || c.marks.length !== 2 || !c.marks.every(marksOK) ||
      !Array.isArray(c.buttons) || c.buttons.length !== actions.length ||
      !c.buttons.every(j => inRange(j, p.buttons.length + 1)) ||
      !Number.isFinite(c.dead) || c.dead < 0 || c.dead > .25) return fresh
  const copy = JSON.parse(JSON.stringify(c))
  for (const name of ['axes', 'marks', 'buttons', 'dead']) fresh[name] = copy[name]
  // A separate wheel or pedal is identified by model AND slot. Reconnection
  // in a different slot requires explicit selection. Never silently remap it.
  for (const name of ['wheel', 'pedal']) {
    const part = copy[name]
    if (!part || typeof part.id !== 'string' || !Number.isInteger(part.index)) continue
    if (name === 'wheel' && (!Number.isInteger(part.axis) || !marksOK(part.marks))) continue
    if (name === 'pedal' && (!Number.isInteger(part.button) || typeof part.hold !== 'boolean')) continue
    if (part.index === c.index && part.id === c.id) part.index = p.index
    fresh[name] = part
  }
  return fresh
}

// An armed handle waiting to return to neutral holds the simulated brake.
const zero = Object.freeze({ drive: 0, lift: 0, side: 0, tilt: 0, extend: 0, brake: true, honk: false })

export function readUSB(pads, c) {
  const handle = device(pads, c)
  const wheel = device(pads, c.wheel)
  const pedal = device(pads, c.pedal)
  if (!handle || c.axes.some(a => !axisValid(handle.axes[a])) ||
      c.buttons.some(i => i && typeof handle.buttons[i - 1]?.pressed !== 'boolean') ||
      (c.wheel && (!wheel || !axisValid(wheel.axes[c.wheel.axis]))) ||
      (c.pedal && (!pedal || typeof pedal.buttons[c.pedal.button - 1]?.pressed !== 'boolean'))) return null
  const [drive, lift] = c.axes.map((a, i) => scaleAxis(handle.axes[a], c.marks[i], c.dead))
  const steer = wheel ? scaleAxis(wheel.axes[c.wheel.axis], c.wheel.marks, c.dead) : null
  const switches = c.buttons.map(i => i > 0 && handle.buttons[i - 1].pressed)
  const [reach, retract, up, down, left, right, honk, brake] = switches
  const foot = !!pedal && pedal.buttons[c.pedal.button - 1].pressed
  const stop = brake || (!!pedal && (c.pedal.hold ? !foot : foot))
  return {
    drive, lift, steer, extend: +reach - retract, side: +right - left, tilt: +up - down,
    brake: stop, honk, switches, foot,
    // A released deadman switch can demand braking at rest. Only the
    // physical button state counts for the interlock and calibration.
    neutral: !drive && !lift && !steer && !foot && !switches.some(Boolean),
  }
}

export function calibrationIssue(c, input) {
  if (c.axes[0] === c.axes[1] || (c.wheel?.index === c.index && c.axes.includes(c.wheel.axis)))
    return 'Choose a different axis for each control.'
  if (!input) return 'Check controllers and reselect missing devices.'
  const sets = c.wheel ? [...c.marks, c.wheel.marks] : c.marks
  const left = sets.flat().filter(x => x === null).length
  if (left) return left + (left === 1 ? ' position' : ' positions') + ' to record'
  if (!sets.every(marksOK)) return 'Record neutral between two distinct end points.'
  const assigned = c.buttons.filter(Boolean)
  if (c.pedal?.index === c.index) assigned.push(c.pedal.button)
  if (new Set(assigned).size !== assigned.length) return 'Assign each button only once.'
  return input.neutral ? '' : 'Centre the axes. Release mapped buttons and pedal.'
}

const getPads = () => {
  try {
    return Array.from(navigator.getGamepads()).filter(p => p && p.connected !== false)
  } catch { return [] }
}
const percent = x => (Math.round(x * 100) > 0 ? '+' : '') + Math.round(x * 100) + '%'
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text }
const list = (el, options, value) => {
  el.replaceChildren(...options.map(([k, text]) => new Option(text, k)))
  el.value = String(value)
}
const axes = p => p.axes.map((_, j) => [j, 'Axis ' + (j + 1)])
const buttons = p => p.buttons.map((_, j) => [j + 1, 'Button ' + (j + 1)])
const deviceLabel = p => [p.index, (p.index + 1) + ' · ' + p.id]

export function wireUSB({ keys, toast, pause, modal, beforeOpen, takeover, horn }) {
  const $ = id => document.getElementById(id)
  const dlg = $('usbDialog'), pick = $('usbDevice'), zone = $('usbDead')
  const launch = document.createElement('button')
  launch.id = 'usbToggle'
  launch.title = 'Connect and calibrate a USB handle (F9)'
  launch.textContent = 'USB'
  launch.setAttribute('aria-controls', 'usbDialog')
  launch.setAttribute('aria-pressed', 'false')
  launch.setAttribute('aria-keyshortcuts', 'F9')
  $('keys').before(launch)
  const readout = document.createElement('span')
  readout.id = 'usbReadout'
  $('travelKeys').before(readout)
  document.querySelector('#controls .keylist')?.insertAdjacentHTML('beforeend',
    '<div><b>F9</b>Calibrate a USB handle</div><div><b>USB</b>Handle, steering wheel and pedal</div>')

  let active = null, draft = null, inventory = null
  let ready = false, sounding = false, input = zero

  function hush() {
    if (sounding) horn(false)
    sounding = ready = false
    input = zero
  }
  function use(c) {
    hush()
    active = c
    launch.setAttribute('aria-pressed', String(!!c))
    document.body.classList.toggle('usbOn', !!c)
    readout.textContent = 'Centre controls'
    keys.clear()
  }
  function lost() {
    use(null)
    pause(true)
    toast('Controller disconnected · paused. F9 to reconnect or P for keyboard.')
  }

  const boxes = axisLabels.map(([name, ...points], i) => {
    const section = document.createElement('section')
    section.innerHTML = '<div class="usbLine"><h3>' + name + '</h3><span class="usbRaw"></span><select aria-label="' +
      name + ' axis"></select></div><div class="usbPoints"></div>' +
      '<div class="usbLine usbMeter"><div class="usbGauge"><i></i></div><output></output></div>'
    const sel = section.querySelector('select')
    sel.onchange = () => {
      if (i === 2) {
        draft.wheel.axis = +sel.value
        draft.wheel.marks = empty()
      } else {
        draft.axes[i] = +sel.value
        draft.marks[i] = empty()
      }
      configFrame()
    }
    const captures = points.map((label, j) => {
      const button = document.createElement('button')
      button.id = 'usbMark' + i + j
      button.innerHTML = label + '<span>—</span>'
      button.title = 'Record ' + name.toLowerCase() + ' · ' + label.toLowerCase()
      button.setAttribute('aria-label', button.title)
      button.onclick = () => {
        if (!draft) return
        const p = device(getPads(), i === 2 ? draft.wheel : draft)
        if (!p) return
        const value = p.axes[+sel.value]
        const marks = i === 2 ? draft.wheel.marks : draft.marks[i]
        if (axisValid(value)) marks[j] = value
        configFrame()
      }
      section.querySelector('.usbPoints').append(button)
      return button
    })
    $(i === 2 ? 'usbWheel' : 'usbAxes').append(section)
    return { sel, captures, raw: section.querySelector('.usbRaw'),
      fill: section.querySelector('i'), out: section.querySelector('output') }
  })
  const bindings = actions.map((name, i) => {
    const line = document.createElement('label'), sel = document.createElement('select')
    line.append(name, sel)
    sel.onchange = () => { draft.buttons[i] = +sel.value; configFrame() }
    $('usbSwitches').append(line)
    return { line, sel }
  })

  function extras(pads) {
    const wheel = device(pads, draft.wheel), pedal = device(pads, draft.pedal)
    function populate(id, fallback, filter, part, found) {
      const options = [[-1, fallback], ...pads.filter(filter).map(deviceLabel)]
      if (part && !found) options.push([-2, 'Disconnected · choose device'])
      list($(id), options, part ? (found ? part.index : -2) : -1)
    }
    populate('usbSteering', 'Keyboard or cab disc', p => p.axes.length, draft.wheel, wheel)
    populate('usbPedal', 'Space or handle button', p => p.buttons.length, draft.pedal, pedal)
    $('usbWheel').hidden = !wheel
    $('usbFoot').hidden = !pedal
    if (wheel) list(boxes[2].sel, axes(wheel), draft.wheel.axis)
    if (pedal) {
      list($('usbFootButton'), buttons(pedal), draft.pedal.button)
      $('usbFootMode').value = draft.pedal.hold ? 'hold' : 'brake'
    }
    const selected = [draft.wheel && 'Wheel', draft.pedal && 'Pedal'].filter(Boolean)
    $('usbExtrasState').textContent = selected.join(' + ') || 'Optional'
    if ((draft.wheel && !wheel) || (draft.pedal && !pedal)) $('usbExtras').open = true
  }
  function selectDevice(pads, keep) {
    const p = pads.find(g => g.index === +pick.value)
    if (!p) { draft = null; return }
    if (!keep || !device([p], draft)) {
      let saved
      try {
        saved = JSON.parse(localStorage.getItem(storedKey(p)) ?? localStorage.getItem(storedKey(p, 1)))
      } catch {}
      draft = profile(p, device([p], active) ? active : saved)
    }
    zone.value = Math.round(draft.dead * 100)
    for (let i = 0; i < 2; ++i) list(boxes[i].sel, axes(p), draft.axes[i])
    bindings.forEach((o, i) => list(o.sel, [[0, 'Off'], ...buttons(p)], draft.buttons[i]))
    extras(pads)
  }
  function configFrame() {
    const pads = getPads()
    const ids = JSON.stringify(pads.map(slot))
    if (inventory !== ids) {
      inventory = ids
      const players = pads.filter(p => p.axes.length >= 2)
      const prior = draft?.index ?? active?.index
      list(pick, players.map(deviceLabel), players.some(p => p.index === prior) ? prior : players[0]?.index)
      if (players.length) selectDevice(pads, true)
      else draft = null
      $('usbEmpty').hidden = !!players.length
      $('usbSettings').hidden = !players.length
      $('usbStatus').textContent = !window.isSecureContext || !navigator.getGamepads ?
        'Open the HTML directly in Chrome or Edge' :
        pads.length ? 'The handle needs two axes' : 'Waiting for a controller'
    }
    const c = draft, p = device(pads, c)
    if (!p) { $('usbSave').disabled = true; $('usbFeedback').textContent = ''; return }
    const sample = readUSB(pads, c)
    const pressed = p.buttons.flatMap((b, j) => b.pressed ? [j + 1] : [])
    setText($('usbButtonRead'), pressed.length ? 'Pressed · ' + pressed.join(' + ') : 'No buttons pressed')
    bindings.forEach((o, i) => o.line.classList.toggle('hit', !!sample?.switches[i]))
    setText($('usbZoneVal'), Math.round(c.dead * 100) + '%')
    setText($('usbFootState'), !sample ? '—' : sample.foot ? 'Pressed' : 'Released')
    boxes.forEach((box, i) => {
      const controller = i === 2 ? device(pads, c.wheel) : p
      if (!controller) return
      const marks = i === 2 ? c.wheel.marks : c.marks[i]
      const raw = controller.axes[i === 2 ? c.wheel.axis : c.axes[i]]
      const v = scaleAxis(raw, marks, c.dead)
      setText(box.raw, axisValid(raw) ? raw.toFixed(3) : '—')
      box.captures.forEach((button, j) => {
        setText(button.lastElementChild, marks[j] === null ? '—' : marks[j].toFixed(3))
        button.classList.toggle('done', marks[j] !== null)
      })
      box.fill.style.left = (50 + Math.min(0, v) * 50) + '%'
      box.fill.style.width = (Math.abs(v) * 50) + '%'
      setText(box.out, marksOK(marks) && axisValid(raw) ? percent(v) : '—')
    })
    const message = calibrationIssue(c, sample)
    $('usbSave').disabled = !!message
    setText($('usbFeedback'), message || 'Ready · calibration saves on this device')
    $('usbFeedback').style.color = message ? 'var(--gold)' : 'var(--teal)'
  }

  $('usbClear').onclick = () => {
    for (const b of bindings) b.sel.value = 0
    draft.buttons.fill(0)
    configFrame()
  }
  $('usbSteering').onchange = e => {
    const pads = getPads(), p = pads.find(k => k.index === +e.target.value)
    const firstFree = p?.axes.findIndex((_, i) => p.index !== draft.index || !draft.axes.includes(i))
    draft.wheel = p ? { ...slot(p), axis: Math.max(0, firstFree), marks: empty() } : null
    extras(pads)
    configFrame()
  }
  $('usbPedal').onchange = e => {
    const pads = getPads(), p = pads.find(k => k.index === +e.target.value)
    const firstFree = p?.buttons.findIndex((_, i) => p.index !== draft.index || !draft.buttons.includes(i + 1))
    draft.pedal = p ? { ...slot(p), button: Math.max(0, firstFree) + 1, hold: true } : null
    extras(pads)
    configFrame()
  }
  $('usbFootButton').onchange = e => { draft.pedal.button = +e.target.value; configFrame() }
  $('usbFootMode').onchange = e => { draft.pedal.hold = e.target.value === 'hold'; configFrame() }
  zone.oninput = () => { draft.dead = +zone.value / 100; configFrame() }
  pick.onchange = () => { selectDevice(getPads(), false); configFrame() }
  launch.onclick = () => {
    if (modal()) return
    beforeOpen()
    keys.clear()
    inventory = draft = null
    hush()
    dlg.showModal()
    dlg.querySelector('.body').scrollTop = 0
    configFrame()
  }
  $('usbSave').onclick = () => {
    configFrame()
    if ($('usbSave').disabled) return
    const pads = getPads(), p = device(pads, draft)
    if (!p || calibrationIssue(draft, readUSB(pads, draft))) return
    let saved = true
    try { localStorage.setItem(storedKey(p), JSON.stringify(draft)) } catch { saved = false }
    use(draft)
    ready = true
    input = readUSB(pads, draft)
    dlg.close()
    toast('USB handle enabled' + (saved ? '' : ' · session only'))
  }
  $('usbOff').onclick = () => { use(null); dlg.close(); toast('Keyboard travel') }
  window.addEventListener('gamepaddisconnected', event => {
    if (active && [active, active.wheel, active.pedal].some(x => x?.index === event.gamepad.index)) lost()
  })

  // One device read per displayed frame. The solver reuses its value for all
  // fixed substeps. Disabling a session removes every analog command at once.
  function poll(allowed) {
    if (!active && !dlg.open) return
    if (active) {
      const next = readUSB(getPads(), active)
      if (!next) lost()
      else if (!allowed) hush()
      else if (ready || next.neutral) {
        ready = true
        input = next
        if (!next.neutral || next.brake) takeover()
        if (next.honk !== sounding) { sounding = next.honk; horn(sounding) }
        setText(readout, 'T ' + percent(next.drive) + ' · L ' + percent(next.lift))
      } else setText(readout, 'Centre controls')
    }
    if (dlg.open) configFrame()
  }
  return { poll, hush, off: () => { if (active) use(null) }, get input() { return active ? input : null } }
}
