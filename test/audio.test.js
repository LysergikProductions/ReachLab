import test from 'node:test'
import assert from 'node:assert/strict'
import { hydraulicSound, MachineAudio } from '../src/sound.js'
import { depot } from '../src/spec.js'
import { drive } from '../src/wheels.js'
import { Sim } from '../src/physics.js'
import { PerspectiveCamera, Vector3 } from 'three'

// Record Web Audio calls without requiring a browser or advancing physics.
function harness() {
  const started = []
  const param = () => ({
    setTargetAtTime(v) {
      this.value = v
    },
  })
  const node = () => ({
    gain: param(),
    frequency: param(),
    delayTime: {},
    pan: param(),
    playbackRate: param(),
    Q: {},
    threshold: {},
    knee: {},
    ratio: {},
    attack: {},
    release: {},
    connect(dest) {
      this.to = dest
      return dest
    },
    start() {
      if (this.buffer && !this.loop) started.push(this)
    },
    stop() {
      this.stopped = true
    },
  })
  const audio = new MachineAudio({
    currentTime: 0,
    sampleRate: 44100,
    createGain: node,
    createDynamicsCompressor: node,
    createDelay: node,
    createBiquadFilter: node,
    createStereoPanner: node,
    createOscillator: node,
    createBufferSource: node,
    createBuffer(_, length) {
      const data = new Float32Array(length)
      return { getChannelData: () => data }
    },
  })
  audio.level(0.55, true)
  const s = {
    clock: 0,
    mastHits: 2,
    floorHits: 1,
    mastDir: 1,
    mastStrength: 0.5,
    floorStrength: 0.1,
    act: { reach: 0, shift: 0, tilt: 0 },
    stageFlow: 0,
    liftFlow: 0,
    groundSpeed: 0,
    steer: 0,
    wheels: Array.from({ length: 4 }, () => ({
      normal: 8000,
      rpm: 0,
      driveForce: 0,
      tread: 0,
      slip: 0,
      longSlip: 0,
    })),
  }
  const frame = () => {
    s.clock += 1 / 60
    audio.update(s, false)
  }
  frame()
  return { s, audio, frame, started }
}

test('Mast direction selects one clank per transfer. The pump or valve continues through the dwell', () => {
  const { s, frame, audio, started } = harness()
  assert.equal(started.length, 0)
  s.stageFlow = 0.14
  s.mastHits++
  frame()
  assert.ok(hydraulicSound(s).flow > 0)
  assert.equal(hydraulicSound(s).lower, 0)
  frame()
  s.stageFlow = -0.22
  s.mastHits++
  s.mastDir = -1
  frame()
  frame()
  assert.equal(hydraulicSound(s).flow, 0)
  assert.ok(hydraulicSound(s).lower > 0)
  assert.deepEqual(
    started.map((x) => x.buffer),
    [audio.cues.up, audio.cues.down],
  )
  assert.notDeepEqual(audio.cues.up.getChannelData(0), audio.cues.down.getChannelData(0))
})

test('Floor strikes scale with impact, stay quiet under sustained contact, and never replay on resume', () => {
  const { s, frame, audio, started } = harness()
  s.floorHits++
  frame()
  for (let i = 0; i < 30; i++) frame()
  assert.equal(started.length, 1)
  s.floorStrength = 1
  s.floorHits++
  frame()
  assert.equal(started[1].buffer, audio.cues.floor)
  assert.ok(started[1].to.gain.value > started[0].to.gain.value)
  audio.quiet()
  assert.ok(started.every((x) => x.stopped))
  s.floorHits++
  s.mastHits++
  audio.level(0.55, true)
  frame()
  frame()
  audio.update({ ...s, floorHits: 10 }, false)
  frame()
  assert.equal(started.length, 2)
})

test('A locked brake silences drive and regen immediately but leaves sliding tyre sound', () => {
  const { s, frame, audio, started } = harness()
  const w = s.wheels[drive]
  Object.assign(w, { brakeMode: 'plug', rpm: 80, tread: 1.4, driveForce: -5000 })
  s.groundSpeed = 1.4
  frame()
  const motor = ['motor', 'gear', 'inverter', 'regen'].map((id) => audio.layers[id].amp)
  assert.ok(motor.every((p) => p.value > 0))
  // Even with residual telemetry, mechanical lock must kill traction layers.
  w.brakeMode = 'locked'
  w.longSlip = -1.4
  frame()
  frame()
  assert.ok(motor.every((p) => p.value === 0))
  assert.ok(audio.layers.skid.amp.value > 0)
  assert.equal(started.length, 1)
  assert.equal(started[0].buffer, audio.cues.brake)
})

test('A one-tick Space tap between audio frames produces one brake thunk', () => {
  const { audio, started } = harness()
  const s = new Sim({ mass: 0, deadman: 'immediate' })
  audio.update(s)
  s.step({ brake: true })
  for (let i = 0; i < 3; i++) s.step({})
  assert.notEqual(s.wheels[drive].brakeMode, 'locked')
  audio.update(s)
  audio.update(s)
  assert.equal(started.length, 1)
  assert.equal(started[0].buffer, audio.cues.brake)
})

// Count positive-going zero crossings in short windows of the rendered
// mono buffers to check the audible pattern independently of frame timing.
function pitchAt(voice, seconds) {
  const data = voice.source.buffer.getChannelData(0)
  assert.ok(data.every(x => Math.abs(x) <= 1))
  const first = Math.round(seconds * 24000)
  let count = 0
  for (let i = first; i < first + 1200; i++)
    if (data[i] <= 0 && data[i+1] > 0) count++
  return count * 20
}
test('5500 • over-wire reminder starts with motion, sustains while stopped and clears on pedal or wire loss', () => {
  const { s, frame, audio } = harness()
  s.picker = true
  s.cfg = {deadmanDelay:25}
  s.guidance = {mode:'off', detected:true}
  frame()
  assert.ok(!audio.wireVoice)
  s.groundSpeed = 1
  frame()
  const manual = audio.wireVoice
  assert.ok(manual.source.loop && manual.amp.value > 0)
  assert.equal(pitchAt(manual, 0), pitchAt(manual, .05))
  s.groundSpeed = 0
  frame()
  assert.equal(audio.wireVoice, manual)
  s.deadmanTime = .1
  frame()
  assert.ok(!audio.wireVoice && manual.source.stopped && !manual.amp.value)
  s.deadmanTime = 0
  s.groundSpeed = 1
  frame()
  assert.equal(audio.wireVoice.source.buffer, manual.source.buffer)
  s.guidance.detected = false
  frame()
  assert.ok(!audio.wireVoice)
})
test('5500 • rising wire tone spans seeking and alignment without restarting and stops at lock', () => {
  const { s, frame, audio, started } = harness()
  s.guidance = {mode:'search'}
  frame()
  assert.ok(!audio.wireVoice)
  s.picker = true
  frame()
  const ramp = audio.wireVoice
  assert.ok(ramp.source.loop && ramp.amp.value > 0)
  assert.ok(pitchAt(ramp, .1) > pitchAt(ramp, 0))
  assert.ok(pitchAt(ramp, .39) > pitchAt(ramp, .1))
  assert.equal(pitchAt(ramp, .5), 0)
  s.guidance.mode = 'acquiring'
  frame()
  assert.equal(audio.wireVoice, ramp)
  s.guidance.mode = 'locked'
  frame()
  assert.ok(!audio.wireVoice && ramp.source.stopped && !ramp.amp.value)
  assert.equal(started.length, 0)
  s.guidance.mode = 'lost'
  frame()
  const fault = audio.wireVoice
  assert.ok(!fault.source.loop)
  assert.ok(pitchAt(fault, .02) > pitchAt(fault, .18))
  assert.ok(pitchAt(fault, .18) > pitchAt(fault, .34))
  fault.source.onended()
  frame()
  assert.equal(started.length, 1)
  audio.quiet()
  audio.level(.5, false)
  frame()
  assert.ok(!audio.wireVoice)
})
test('5500 • audio respects power, pause, master, guidance switch and a change of trucks', () => {
  const { s, frame, audio, started } = harness()
  s.picker = true
  s.guidance = {mode:'search'}
  for (const stop of [
    () => audio.quiet(),
    () => audio.level(0, true),
    () => audio.level(.6, true, 1, {wireSound:false}),
    () => { s.powerLoss = true; frame() },
    () => { s.guidance.mode = 'off'; frame() },
    () => audio.update({...s, picker:false}),
  ]) {
    frame()
    const voice = audio.wireVoice
    assert.ok(voice?.source.loop)
    stop()
    assert.ok(!audio.wireVoice && voice.source.stopped)
    audio.level(.6, false)
    s.powerLoss = false
    s.guidance.mode = 'search'
  }
  audio.level(.6, false, 1, {wireSound:false})
  s.guidance.mode = 'lost'
  frame()
  audio.level(.6, false)
  frame()
  assert.ok(!audio.wireVoice)
  assert.ok(!started.some(source => source.buffer === audio.wireBuffers.lost))
})

test('Mechanical cues have independent gain and bounded samples. Muted hits are consumed', () => {
  const { s, frame, audio, started } = harness()
  for (const buffer of Object.values(audio.cues)) {
    const data = buffer.getChannelData(0)
    assert.ok(data.every((v) => Math.abs(v) <= 1))
    assert.ok(data.some((v) => Math.abs(v) >= 0.98))
    assert.ok(Math.abs(data.at(-1)) < 0.0001)
  }
  for (const [volume, cues] of [
    [0.55, 0],
    [0, 1],
  ]) {
    audio.level(volume, true, cues)
    s.floorHits++
    s.mastHits++
    frame()
  }
  audio.level(0.55, true, 1)
  frame()
  assert.equal(started.length, 0)
  for (const cues of [1, 1.5]) {
    audio.level(0.55, true, cues)
    s.floorHits++
    frame()
  }
  assert.equal(started[1].to.gain.value, 1.5 * started[0].to.gain.value)
})

test('The fracture snap and detached steel impact sound once each, including on foot', () => {
  const { s, audio, frame, started } = harness()
  const fragment = { brokeAt:s.clock, o:new Vector3(-1, 0, -1), side:-1, mass:25 }
  s.fragments = [fragment]
  frame()
  frame()
  assert.equal(started.length, 1)
  assert.equal(started[0].buffer, audio.cues.snap)
  assert.ok(started[0].to.to.to.pan.value < 0)
  // The impact microphone and the fragment can observe the same strike.
  s.hitCount = 0
  frame()
  Object.assign(s, {hitCount:1, hitKind:'steel', hitStrength:.8, hitPan:-1})
  Object.assign(fragment, {hitAt:s.clock, hitJoules:100})
  frame()
  frame()
  assert.equal(started.length, 2)
  assert.equal(started[1].buffer, audio.cues.steel)
  // Looking back at the same fragment from farther away reverses its pan.
  const camera = new PerspectiveCamera()
  camera.position.z = -12
  camera.rotation.y = Math.PI
  s.clock += .5
  fragment.hitAt = s.clock
  audio.fragmentSounds(s, camera)
  audio.fragmentSounds(s, camera)
  assert.equal(started.length, 3)
  assert.ok(started[2].to.to.to.pan.value > 0)
  assert.ok(started[2].to.gain.value < started[1].to.gain.value)
})

test('Muted, paused and previous-truck fractures never replay on resume', () => {
  const { s, audio, frame, started } = harness()
  s.fragments = [{brokeAt:s.clock, side:1}]
  audio.level(.55, true, 0)
  frame()
  audio.level(.55, true, 1)
  frame()
  audio.quiet()
  s.fragments.push({brokeAt:s.clock, side:-1, hitAt:s.clock, hitJoules:140})
  audio.level(.55, true, 1)
  frame()
  frame()
  const other = {...s, fragments:[{brokeAt:s.clock, side:1}]}
  audio.update(other)
  audio.update(other)
  frame()
  assert.equal(started.length, 0)
  s.fragments.push({brokeAt:s.clock, side:1})
  frame()
  assert.equal(started.length, 1)
  audio.quiet()
  assert.ok(started[0].stopped)
})
test('Recorded impact routing follows material, direction, energy and variation without a second hit on a state change', () => {
  const { s, audio, frame, started } = harness()
  Object.assign(s, { hitCount: 0, hitKind: 'wood', hitStrength: 0.2, hitPan: -1 })
  frame()
  s.hitCount++
  s.revision = 41
  s.impacts = 2
  frame()
  frame()
  assert.equal(started.length, 1)
  assert.equal(started[0].buffer, audio.cues.wood)
  const lp = started[0].to.to
  assert.equal(lp.type, 'lowpass')
  assert.ok(lp.to.pan.value < 0)
  s.hitCount++
  s.hitPan = 1
  s.hitStrength = 0.95
  frame()
  assert.ok(started[1].to.gain.value > started[0].to.gain.value)
  assert.ok(started[1].to.to.frequency.value > lp.frequency.value)
  assert.ok(started[1].to.to.to.pan.value > 0)
  assert.notEqual(started[0].playbackRate.value, started[1].playbackRate.value)
  for (const material of ['steel', 'body']) {
    s.hitKind = material
    s.hitCount++
    frame()
    assert.equal(started.at(-1).buffer, audio.cues[material])
  }
})
test('Metal drag needs both slip and pressure and follows the mechanical channel', () => {
  const { s, audio, frame, started } = harness()
  const a = audio.layers.scrape
  s.bladeNormal = 4300
  s.bladeSlip = 0
  frame()
  assert.equal(a.amp.value, 0)
  s.bladeSlip = 0.26
  s.bladePan = 0.7
  frame()
  assert.ok(a.amp.value > 0 && a.pan.value > 0)
  const v = a.amp.value,
    p = a.pitch.value
  s.bladeSlip = 1.23
  frame()
  assert.ok(a.amp.value > v && a.pitch.value > p)
  audio.level(0.55, true, 0)
  frame()
  assert.equal(a.amp.value, 0)
  audio.level(0.55, true, 1)
  s.bladeNormal = 0
  frame()
  assert.equal(a.amp.value, 0)
  assert.equal(started.length, 0)
})
test('Roller speed is independent of drive pitch and the mixer independently scales each group', () => {
  const { s, audio, frame } = harness()
  const w = s.wheels[drive],
    a = audio.layers
  audio.level(0.55, true, 1, { horn: 1.5, hyd: 0, motor: 0.73, road: 0.22 })
  assert.deepEqual(Object.fromEntries(Object.entries(audio.channels).map(([k, n]) => [k, n.gain.value])), {
    horn: 1.5,
    hyd: 0,
    hiss: 1,
    motor: 0.73,
    road: 0.22,
    steps: 1,
  })
  s.groundSpeed = 1
  w.rpm = 40
  w.tread = 1
  w.driveForce = 2000
  frame()
  const m = a.motor.pitch.value,
    r = a.rollers.pitch.value
  w.rpm = 115
  frame()
  assert.equal(a.rollers.pitch.value, r)
  assert.ok(a.motor.pitch.value > m)
  w.brakeMode = 'locked'
  frame()
  assert.equal(a.motor.amp.value, 0)
  assert.ok(a.rollers.amp.value > 0)
  s.groundSpeed = 0
  frame()
  assert.equal(a.rollers.amp.value, 0)
})
test('Repeated contacts have bounded polyphony and stopping audio clears the active one-shots', () => {
  const { audio, started } = harness()
  for (let i = 0; i < 35; i++) audio.cue('steel', 0.5)
  assert.equal(audio.playing.size, 12)
  assert.equal(started.filter((o) => o.stopped).length, 23)
  audio.quiet()
  assert.equal(audio.playing.size, 0)
  assert.ok(started.every((o) => o.stopped))
})

const returns = ['valve', 'returnBody', 'returnHiss']

test('Return valve follows fine and full flow, sounds under load, and never starts the lift pump', () => {
  const { s, frame, audio, started } = harness()
  const levels = () => returns.map(id => audio.layers[id].amp.value)
  s.liftFlow = -0.56 * 0.23
  frame()
  const fine = levels()
  assert.ok(fine.every(x => x > 0))
  s.liftFlow = -0.56
  frame()
  const fast = levels()
  assert.ok(fast.every((x,i) => x > fine[i]))
  const hz = audio.layers.returnHiss.pitch.value
  s.netKg = 1800
  frame()
  assert.ok(levels().every((x,i) => x > fast[i]))
  assert.ok(audio.layers.returnHiss.pitch.value > hz)
  for (const id of ['pump', 'vanes', 'oil', 'aux']) assert.equal(audio.layers[id].amp.value, 0)
  assert.equal(started.length, 0)
  s.liftFlow = 0
  s.act.h = -0.21
  frame()
  assert.deepEqual(levels(), [0,0,0])
  s.liftFlow = 0.34
  frame()
  assert.deepEqual(levels(), [0,0,0])
  assert.ok(audio.layers.pump.amp.value > 0)
})

test('Hiss follows lowering through mast dwell, deadman grace, cutoff, pause and independent gain', () => {
  const { s, frame, audio } = harness()
  const lit = () => returns.every(id => audio.layers[id].amp.value > 0)
  const silent = () => returns.every(id => audio.layers[id].amp.value === 0)
  s.stageFlow = -0.22
  s.cfg = {deadmanDelay: 25}
  s.deadmanTime = 1
  frame()
  assert.ok(lit())
  assert.equal(audio.channels.hiss.to, audio.channels.hyd)
  audio.level(0.55, true, 1, {hiss:0, hyd:0.7})
  assert.equal(audio.channels.hiss.gain.value, 0)
  assert.equal(audio.channels.hyd.gain.value, 0.7)
  audio.level(0.55, true, 1, {hiss:1.5})
  assert.equal(audio.channels.hiss.gain.value, 1.5)
  s.deadmanTime = 25.1
  frame()
  assert.ok(silent())
  s.deadmanTime = 0
  s.powerLoss = true
  frame()
  assert.ok(silent())
  s.powerLoss = false
  frame()
  assert.ok(lit())
  audio.quiet()
  assert.ok(silent())
})

test('Holding lower against a stop silences the hiss on bare forks and at the rack', () => {
  for (const options of [{height:0.25, tilt:-3}, {spawn:'rack',height:1.95,extension:0.577}]) {
    const { audio } = harness()
    const sim = new Sim({mass:0,...options})
    let opening = false
    for (let i=0; i<360; ++i) {
      sim.step({lift:-1})
      if (i%4 !== 3) continue
      audio.update(sim,false)
      opening ||= audio.layers.returnHiss.amp.value > 0
      if (i>310) for (const id of returns) assert.equal(audio.layers[id].amp.value,0)
    }
    assert.ok(opening)
  }
})

test('Dock knock uses the mechanical channel and consumes each crossing once',()=>{
  const { s, audio, frame, started } = harness()
  s.jointHits = 0
  frame()
  s.jointHits++
  s.jointStrength=.62
  s.jointPan=-.8
  frame()
  frame()
  assert.deepEqual(started.map(x=>x.buffer),[audio.cues.body,audio.cues.steel])
  audio.level(.55,true,0)
  s.jointHits++
  frame()
  audio.level(.55,true,1)
  frame()
  assert.equal(started.length,2)
})

test('Walking plays one soft sample per stride contact, even across dropped frames and mixer changes', () => {
  const { audio, started } = harness()
  const place = (n, speed = 1.45) => audio.walk({ phase: (n + .01) * Math.PI, speed, x: 21, z: 0 })
  place(0)
  place(0)
  assert.equal(started.length, 0)
  audio.level(.55, true, 0, { road: 0, steps: .6 })
  for (let n = 1; n <= 12; n++) {
    place(n)
    place(n)
    assert.equal(started.length, n)
    const source = started.at(-1)
    const samples = source.buffer.getChannelData(0)
    const pan = source.to.to.to
    assert.equal(pan.to, audio.channels.steps)
    assert.equal(pan.to.gain.value, .6)
    assert.equal(Math.sign(pan.pan.value), n % 2 ? 1 : -1)
    assert.ok(Math.abs(pan.pan.value) < .1)
    assert.ok(samples.length < .33 * 24000)
    assert.ok(Math.abs(samples[0]) + Math.abs(samples.at(-1)) < .002)
    const peak = Math.max(...samples.map(Math.abs)) * source.to.gain.value
    assert.ok(peak > .02 && peak < .09)
    if (n > 1) assert.notEqual(source.buffer, started.at(-2).buffer)
  }
  assert.equal(new Set(started.map(source => source.buffer)).size, 6)
  place(13, 0)
  assert.equal(started.length, 12)
  place(16)
  assert.equal(started.length, 13)
  audio.level(.55, true, 1, { steps: 0 })
  assert.equal(audio.channels.road.gain.value, 1)
  place(17)
  audio.level(.55, true)
  place(17)
  assert.equal(started.length, 13)
  audio.quiet()
  assert.equal(audio.playing.size, 0)
  audio.level(.55, true)
  place(19)
  assert.equal(started.length, 13)
  place(20)
  assert.equal(started.length, 14)
})

test('Footfalls stay quiet at the docks and only change tone on the leveller itself', () => {
  const { audio, started } = harness()
  const walk = (step, z, speed = 1.45) => audio.walk({ phase: step * Math.PI, speed, x: -14, z })
  const centre = depot.docks[0]
  walk(0, centre)
  walk(1, centre)
  walk(2, centre + 2)
  walk(3, centre, .65)
  const [plate, floor, slow] = started
  assert.ok(plate.to.to.frequency.value > floor.to.to.frequency.value)
  assert.ok(Math.abs(plate.playbackRate.value - floor.playbackRate.value) < .08)
  assert.equal(plate.to.gain.value, floor.to.gain.value)
  assert.ok(slow.to.gain.value < plate.to.gain.value)
})
