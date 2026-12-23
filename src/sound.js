import { hornField } from './horn.js'
import { Vector3 } from 'three'
import bank from '../audio/bank.js'
import { driveIndex } from './wheels.js'
import { stoppedSpeed } from './coast.js'
import { clamp, def, hoistRate, truck, payloadKg, travelSign } from './spec.js'
import { $, ico, toast } from './hud.js'

// CC0 recordings with synthesized machine layers. One graph per page. All control inputs are
// read-only snapshots of the model. No audio callback advances the simulation.
const sat = (x) => clamp(x, 0, 1)
// Lift motor flow follows the support drive. A grounded fork can move
// the carriage up without turning on the pump. Metered return has its
// own valve layer. Powered tilt, reach and shift are independent inputs.
export function hydraulicSound(s, weight = payloadKg(s) + (s.toolKg || 0)) {
  const a = s.act
  // The cylinder can still be moving while the fork table dwells at transfer.
  if ((s.powerLoss && !s.lowerOnly) || (s.deadmanTime && s.deadmanTime > s.cfg.deadmanDelay))
    return { flow: 0, lower: 0 }
  const rate = s.stageFlow || s.liftFlow
  const lifting = s.deadmanTime ? 0 : sat(rate / hoistRate(s, weight, false))
  const lower = sat(-rate / hoistRate(s, weight, true))
  if (s.lowerOnly) return { flow: 0, lower }
  const aux = sat(
    (s.deadmanTime ? 0 : Math.abs(a.reach) * 3.1 + Math.abs(a.shift) * 5.5) + Math.abs(a.tilt) * 0.16,
  )
  return { flow: sat(lifting + aux), lower }
}
// The lift recording (1000010391) has a 463 → 400 Hz partial and a
// ~0.47 s envelope in both stages. One clip cannot determine a controller
// law. The acoustic proxy below responds to measured simulation state.
// It never sets hydraulic speed or schedules a change at a fixed time.
export function pumpVoice(s, weight, opening) {
  const stage = sat(s.stageProgress || 0)
  const sag = sat((36.6 - ((s.pack?.volts ?? 36.6)/(s.pack?.cellScale??1))) / 3.4)
  const effort = sat(weight / 1300) * (0.5 + 0.5 * sag)
  const full = sat(opening)
  const intensity = effort * full * full
  const ripple = intensity * Math.sin(s.clock * (2 * Math.PI / 0.47))
  const nominal = 463 - 63 * intensity * stage
  return {
    hz: nominal * (0.56 + 0.44 * Math.sqrt(full)) * (1 + 0.012 * ripple),
    level: 1 + 0.26 * ripple,
  }
}
const move = (param, value, t, tau = 0.032) => {
  if (param.last === value) return
  param.last = value
  param.setTargetAtTime(value, t, tau)
}
function gain(c, level, dest) {
  const node = c.createGain()
  node.gain.value = level
  node.connect(dest)
  return node
}
function oscillator(c, type, hz, dest, start = c.currentTime) {
  const o = c.createOscillator()
  o.type = type
  o.frequency.value = hz
  o.connect(dest)
  o.start(start)
  return o
}
function noise(c) {
  const buffer = c.createBuffer(1, Math.round(c.sampleRate * 2.73), c.sampleRate)
  const a = buffer.getChannelData(0)
  let seed = 88172
  for (let i = 0; i < a.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    a[i] = seed / 2147483648 - 1
  }
  return buffer
}

// Prepared mono PCM. Decode once, synchronously, without external fetches or
// starting work on simulation ticks.
function material(c, id) {
  const pcm = atob(bank[id])
  const b = c.createBuffer(1, pcm.length / 2, 24000)
  const a = b.getChannelData(0)
  for (let i = 0, j = 0; i < a.length; ++i, j += 2) {
    const word = pcm.charCodeAt(j) | (pcm.charCodeAt(j + 1) << 8)
    a[i] = ((word << 16) >> 16) / 32768
  }
  return b
}

// 5500 maintenance manual 1301126/001B, 3-8. Tone 4 is steady, Tone 5
// sweeps up repeatedly. Use the three descending notes for a traction
// shutdown as an estimate for wire loss. Pitch and duration are inferred.
// Render the sweep on the audio clock so dropped frames cannot skip notes.
function guidanceBuffer(c, kind) {
  const rate = 24000
  const manual = kind === 'manual', lost = kind === 'lost'
  const duration = manual ? .1 : lost ? .48 : .56
  const buffer = c.createBuffer(1, Math.round(rate * duration), rate)
  const a = buffer.getChannelData(0)
  const notes = lost ? [1840, 1440, 1080] : [manual ? 1560 : 1230]
  const end = manual ? .1 : lost ? .125 : .48
  for (const [n,hz] of notes.entries()) {
    const offset = n * .16 * rate
    for (let i = 0; i < Math.round(end * rate); ++i) {
      const t = i / rate
      // The manual loop contains exactly 156 cycles, including harmonics.
      const phase = 2 * Math.PI * t * (hz + (manual || lost ? 0 : 390 * t / end))
      const env = manual ? 1 : Math.min(1, t / .005, (end - t) / .009)
      a[offset + i] = env * (.84 * Math.sin(phase) + .105 * Math.sin(2 * phase) + .05 * Math.sin(3 * phase))
    }
  }
  return buffer
}

// A short, irregular burst as the section parts, followed by the staggered
// decay of the carriage and free blade. These are approximate resonances,
// synthesized once for the existing mechanical cue and warehouse mix.
function snap(c) {
  const sr = 24000
  const buffer = c.createBuffer(1, sr * .42, sr)
  const a = buffer.getChannelData(0)
  let seed = 16099, low = 0, peak = 0
  for (let i = 0; i < a.length; i++) {
    const t = i / sr
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const v = seed / 2147483648 - 1
    low += .21 * (v - low)
    const burst = Math.exp(-410 * t) + .86 * Math.exp(-510 * Math.abs(t - .0037)) +
      .46 * Math.exp(-430 * Math.abs(t - .0091))
    a[i] = (v - low) * burst + low * .64 * Math.exp(-75 * t)
  }
  // Inharmonic partials of the loose steel and a low carriage knock.
  for (const [hz, level, decay] of [
    [112, .51, 57], [184, .35, 16], [482, .31, 20], [993, .38, 17],
    [1626, .23, 31], [2434, .19, 38], [3491, .21, 75], [4803, .19, 109],
  ]) {
    for (let i = 0; i < a.length; i++) {
      const t = i / sr
      a[i] += level * Math.sin(2 * Math.PI * hz * t) * Math.exp(-decay * t)
    }
  }
  for (let i = 0; i < a.length; i++) {
    a[i] *= Math.min(1, i / 5, (a.length - 1 - i) / 340)
    peak = Math.max(peak, Math.abs(a[i]))
  }
  for (let i = 0; i < a.length; i++) a[i] *= .99 / peak
  return buffer
}

// Early returns from concrete, walls and racks, followed by a diffuse,
// progressively darker decay. One shared native convolver for all sources.
function roomResponse(c) {
  const sr = c.sampleRate
  const buf = c.createBuffer(2, Math.ceil(0.73 * sr), sr)
  let seed = 13183
  for (let channel = 0; channel < 2; channel++) {
    const a = buf.getChannelData(channel)
    const paths =
      channel === 0
        ? [
            [11.6, 0.091],
            [25.2, -0.072],
            [39.3, 0.077],
            [63.2, 0.04],
            [74.1, -0.032],
          ]
        : [
            [14.8, 0.074],
            [23.6, 0.083],
            [44.9, -0.066],
            [55.6, 0.058],
            [82.5, 0.033],
          ]
    for (const [ms, level] of paths) {
      const start = Math.round(ms * 0.001 * sr)
      for (let j = 0; j < 16; ++j) a[start + j] += level * 0.48 * Math.pow(0.52, j)
    }
    let lo = 0,
      mid = 0
    for (let i = Math.floor(0.027 * sr); i < a.length; ++i) {
      const t = i / sr - 0.027
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const v = seed / 2147483648 - 1
      lo += Math.min(1, 3600 / sr) * (v - lo)
      mid += Math.min(1, 17300 / sr) * (v - mid)
      a[i] +=
        Math.min(1, t * 63) *
        Math.sqrt(48000 / sr) *
        (0.016 * lo * Math.exp(-9.6 * t) + 0.016 * mid * Math.exp(-14 * t) + 0.005 * v * Math.exp(-27 * t))
    }
  }
  return buf
}
export class MachineAudio {
  constructor(c) {
    this.c = c
    this.out = gain(c, 0, c.destination)
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.knee.value = 8
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.13
    limiter.connect(this.out)
    this.bus = gain(c, 0.92, limiter)
    this.space = gain(c, 0.76, limiter)
    let room
    if (c.createConvolver) {
      room = c.createConvolver()
      room.normalize = false
      room.buffer = roomResponse(c)
      this.bus.connect(room).connect(this.space)
    }
    this.channels = {}
    for (const id of ['motor', 'hyd', 'road']) this.channels[id] = gain(c, 1, this.bus)
    // One trim for the entire lowering sound, downstream of the individual
    // layers. The existing Hydraulics fader can still mute the whole circuit.
    this.channels.hiss = gain(c, 1, this.channels.hyd)
    // One mono emitter. Routing reflections separately lets the direct sound
    // recede with distance without dragging all the room sound to one ear.
    this.hornSample = material(c, 'horn')
    this.hornFilter = c.createBiquadFilter()
    this.hornFilter.type = 'lowpass'
    this.hornFilter.Q.value = 0.62
    this.hornFilter.frequency.value = 4450
    this.hornPan = c.createStereoPanner()
    this.hornDirect = gain(c, 0.8, limiter)
    this.hornFilter.connect(this.hornPan).connect(this.hornDirect)
    this.channels.horn = gain(c, 1, this.hornFilter)
    this.channels.horn.channelCount = 1
    this.channels.horn.channelCountMode = 'explicit'
    if (room) {
      this.hornWet = gain(c, 0.77, room)
      this.channels.horn.connect(this.hornWet)
    }
    this.hornTails = new Set()
    this.hornUntil = -1
    this.playing = new Set()
    this.cues = {}
    for (const id of ['up', 'down', 'floor', 'brake', 'steel', 'wood', 'body', 'switch'])
      this.cues[id] = material(c, id)
    this.cues.snap = snap(c)
    this.fragmentHits = new WeakMap()
    this.cueLevel = 1
    this.serial = 0
    const loop = c.createBufferSource()
    loop.buffer = noise(c)
    loop.loop = true
    loop.start()
    const tone = (group, type = 'sine') => {
      const amp = gain(c, 0, this.channels[group] || this.bus)
      const src = oscillator(c, type, 100, amp)
      return { amp: amp.gain, pitch: src.frequency }
    }
    const band = (group, q) => {
      const amp = gain(c, 0, this.channels[group] || this.bus)
      const filter = c.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = q
      loop.connect(filter).connect(amp)
      return { amp: amp.gain, pitch: filter.frequency }
    }
    const bed = (group, id, pan, cutoff) => {
      const src = c.createBufferSource()
      src.buffer = material(c, id)
      src.loop = true
      const pos = c.createStereoPanner(),
        lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = cutoff
      lp.Q.value = 0.46
      pos.pan.value = pan
      const amp = gain(c, 0, this.channels[group] || this.bus)
      src.connect(lp).connect(pos).connect(amp)
      src.start()
      return { amp: amp.gain, pitch: src.playbackRate, cutoff: lp.frequency, pan: pos.pan }
    }
    this.layers = {
      motor: bed('motor', 'motor', -0.14, 4400),
      shaft: tone('motor'),
      gear: tone('motor'),
      inverter: band('motor', 17),
      regen: tone('motor'),
      pump: bed('hyd', 'pump', 0.04, 6700),
      aux: bed('hyd', 'aux', -0.065, 4000),
      vanes: tone('hyd'),
      whine: tone('hyd'),
      whine2: tone('hyd'),
      oil: band('hyd', 1.25),
      valve: bed('hiss', 'valve', 0.09, 4800),
      returnBody: band('hiss', 1.55),
      returnHiss: band('hiss', 0.93),
      rollers: bed('road', 'tyres', 0.075, 3700),
      concrete: band('road', 0.85),
      rub: band('road', 2.6),
      skid: band('road', 10),
      scrape: bed(null, 'scrape', 0, 6100),
      steer: band('motor', 8),
      alarm: tone(),
    }
  }
  level(volume, room, cues = 1, mix = {}) {
    const t = this.c.currentTime
    this.cueLevel = volume > 0 ? cues : 0
    this.wireEnabled = volume > 0 && mix.wireSound !== false
    if (!this.wireEnabled) this.stopGuidance()
    for (const [group, channel] of Object.entries(this.channels))
      move(channel.gain, mix[group] ?? 1, t, 0.015)
    move(this.out.gain, Math.pow(volume, 1.25) * 0.96, t, 0.01)
    move(this.space.gain, room ? 0.76 : 0, t, 0.02)
  }
  // Impact energy drives both level and high-frequency content. The small
  // deterministic rate offsets keep repeated contacts with the same surface
  // recognizable without a machine-gun repetition of the exact waveform.
  cue(id, amplitude, energy = 0.6, pan = 0, rate = 1, group = null) {
    const volume = group ? 1 : this.cueLevel
    if (!volume || !amplitude || !this.cues[id]) return
    const c = this.c
    const source = c.createBufferSource()
    source.buffer = this.cues[id]
    const filter = c.createBiquadFilter(),
      pos = c.createStereoPanner()
    pos.pan.value = clamp(pan, -1, 1) * 0.46
    filter.type = 'lowpass'
    filter.frequency.value = 1850 + sat(energy) * 9450
    filter.Q.value = 0.54
    pos.connect(this.channels[group] || this.bus)
    filter.connect(pos)
    const v = [0, -0.012, 0.018, -0.023, 0.007, 0.024, -0.007][this.serial++ % 7]
    if (source.playbackRate) source.playbackRate.value = rate * (1 + v)
    source.connect(gain(c, volume * amplitude, filter))
    // Only a few overlapping contacts are expected. Bound even obviously
    // pathological scripted collisions and rapid key taps.
    if (this.playing.size >= 12) {
      const prev = this.playing.values().next().value
      this.playing.delete(prev)
      prev.stop()
    }
    this.playing.add(source)
    source.onended = () => this.playing.delete(source)
    source.start()
  }
  layer(id, hz, amplitude, tau = 0.032, cutoff) {
    const l = this.layers[id],
      t = this.c.currentTime
    if (l.pitch) move(l.pitch, hz, t, tau)
    if (cutoff && l.cutoff) move(l.cutoff, cutoff, t, 0.032)
    move(l.amp, amplitude, t, tau)
  }
  placeHorn(s, camera, instant = false) {
    if (!s?.q || !camera) return
    const field = hornField(s, camera)
    const t = this.c.currentTime
    const set = (param, target) => {
      if (instant) {
        param.setValueAtTime(target, t)
        param.last = target
      } else if (Math.abs((param.last ?? Infinity) - target) > 0.0001) {
        move(param, target, t, 0.027)
      }
    }
    set(this.hornDirect.gain, field.direct)
    set(this.hornFilter.frequency, field.cutoff)
    set(this.hornPan.pan, field.pan)
    if (this.hornWet) set(this.hornWet.gain, field.wet)
  }
  hornOn(voice) {
    if (this.horn) return
    const c = this.c,
      t = c.currentTime,
      mech = voice === 'mechanical'
    const bus = gain(c, 0, this.channels.horn)
    const sources = []
    if (mech) {
      // Play the recorded attack once. Loop only the phase-matched sustain.
      const diaphragm = c.createBufferSource()
      diaphragm.buffer = this.hornSample
      diaphragm.loop = true
      diaphragm.loopStart = 7060 / 24000
      diaphragm.loopEnd = 21192 / 24000
      diaphragm.playbackRate.value = 0.96
      diaphragm.connect(bus)
      bus.gain.value = 0.51
      diaphragm.start(t)
      sources.push(diaphragm)
      this.cue('switch', 0.105, 0.4, 0, 0.91, 'horn')
    } else {
      // A solid-state transducer with a fast, slightly rough leading edge.
      bus.gain.setTargetAtTime(1, t, 0.003)
      for (const [n, amp] of [
        [1, 0.224],
        [2, 0.048],
        [3, 0.084],
        [5, 0.035],
        [7, 0.016],
      ]) {
        const o = oscillator(c, 'sine', 803 * n, gain(c, amp, bus), t)
        o.frequency.setTargetAtTime(815 * n, t, 0.006)
        sources.push(o)
      }
    }
    this.horn = { t, bus, sources, mech }
  }
  hornOff(immediate = false) {
    if (!this.horn) return
    const { t, bus, sources, mech } = this.horn
    const c = this.c
    const at = immediate ? c.currentTime : Math.max(t + 0.082, c.currentTime)
    if (mech && !immediate) {
      // Crossfade to the recorded mechanical stop even after a brief tap.
      const end = c.createBufferSource()
      end.buffer = this.hornSample
      end.playbackRate.value = 0.96
      const tail = gain(c, 0, this.channels.horn)
      end.connect(tail)
      tail.gain.setValueAtTime(0, at)
      tail.gain.linearRampToValueAtTime(0.51, at + 0.006)
      end.start(at, 1.057)
      this.hornTails.add(end)
      end.onended = () => this.hornTails.delete(end)
    }
    bus.gain.setTargetAtTime(0, at, mech ? 0.003 : 0.007)
    for (const source of sources) source.stop(at + 0.06)
    this.hornUntil = immediate ? -1 : at + 0.22
    this.horn = null
  }
  warningChime() {
    const c = this.c
    for (const [offset, hz] of [
      [0, 740],
      [0.12, 990],
    ]) {
      const t = c.currentTime + offset
      const envelope = gain(c, 0, this.bus)
      const note = oscillator(c, 'sine', hz, envelope, t)
      envelope.gain.setValueAtTime(0, t)
      envelope.gain.linearRampToValueAtTime(0.081, t + 0.008)
      envelope.gain.exponentialRampToValueAtTime(0.00001, t + 0.15)
      note.stop(t + 0.16)
    }
  }
  lockBeep() {
    const c = this.c,
      t = c.currentTime
    const envelope = gain(c, 0, this.bus)
    const note = oscillator(c, 'sine', 1260, envelope, t)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(0.049, t + 0.007)
    envelope.gain.setValueAtTime(0.049, t + 0.079)
    envelope.gain.exponentialRampToValueAtTime(0.00001, t + 0.12)
    note.stop(t + 0.13)
  }
  stopGuidance() {
    if (!this.wireVoice) return
    const t = this.c.currentTime
    move(this.wireVoice.amp, 0, t, .004)
    this.wireVoice.source.stop(t + .025)
    this.wireVoice = null
  }
  guidanceSound(s, prev) {
    const g = s.picker && !s.powerLoss && !s.pack?.depleted && !s.tip && s.guidance
    // Starting a run parked over a wire should be quiet. After moving
    // across it, sustain the manual tone at rest until pedal or signal loss.
    if (g?.mode !== 'off' || !g.detected || s.deadmanTime) this.manualWire = null
    else if (s.groundSpeed > stoppedSpeed) this.manualWire = s
    let kind
    if (g && this.wireEnabled) {
      if (g.mode === 'search' || g.mode === 'acquiring') kind = 'seek'
      else if (g.mode === 'lost') kind = 'lost'
      else if (this.manualWire === s) kind = 'manual'
    }
    if (this.wireVoice?.s === s && this.wireVoice.kind === kind) return
    this.stopGuidance()
    // The fault is one short burst. Entering another machine, resuming
    // or unmuting while the fault is already present must not replay it.
    if (!kind || (kind === 'lost' && (!prev || prev.wireMode === 'lost'))) return
    const c = this.c
    this.wireBuffers ??= {}
    const source = c.createBufferSource()
    source.buffer = this.wireBuffers[kind] ??= guidanceBuffer(c, kind)
    source.loop = kind !== 'lost'
    const bus = gain(c, 0, this.bus)
    source.connect(bus)
    move(bus.gain, kind === 'manual' ? .042 : .073, c.currentTime, .004)
    this.wireVoice = { s, kind, source, amp: bus.gain }
    source.onended = () => {
      if (this.wireVoice?.source === source) this.wireVoice = null
    }
    source.start()
  }
  // Short heel and sole impulses share the existing warehouse reflections
  // and road fader. Distance drives cadence, so pushing a wall is silent.
  footfall(step, pace, steel) {
    const c=this.c, side=step%2?1:-1
    if(!this.soles) {
      this.soles=Array.from({length:4},(_,index)=>{
        const buffer=c.createBuffer(1,Math.ceil(.23*c.sampleRate),c.sampleRate)
        const data=buffer.getChannelData(0)
        let state=997+913*index,low=0,mid=0
        for(let i=0;i<data.length;i++){
          const t=i/c.sampleRate
          state=(Math.imul(1664525,state)+1013904223)>>>0
          const v=state/2147483648-1
          low+=(v-low)*(1300/c.sampleRate)
          mid+=(v-mid)*(13300/c.sampleRate)
          const heel=Math.min(1,t*450)*Math.exp(-37*t)
          const sole=t>.056?Math.min(1,(t-.056)*160)*Math.exp(-30*(t-.056)):0
          data[i]=heel*(.23*Math.sin(6.283*t*(126+index*5-t*300))+1.23*low+.056*mid)
             +sole*(1.05*low+.13*mid+.019*v)
        }
        return buffer
      })
    }
    const src=c.createBufferSource(), pan=c.createStereoPanner()
    src.buffer=this.soles[step%4]
    src.playbackRate.value=(steel?1.23:1)+.016*(step%3)
    pan.pan.value=.12*side
    src.connect(pan).connect(gain(c,(steel?.54:.41)*Math.min(1,pace/1.72),this.channels.road))
    src.onended=()=>this.playing.delete(src)
    this.playing.add(src)
    src.start()
  }
  quiet() {
    this.footstep=0
    this.fragmentSim = null
    this.hornOff(true)
    for (const tail of this.hornTails) tail.stop()
    this.hornTails.clear()
    this.hornUntil = -1
    for (const source of this.playing) source.stop()
    this.playing.clear()
    for (const { amp } of Object.values(this.layers)) move(amp, 0, this.c.currentTime, 0.011)
    this.level(0, false)
    this.last = null
  }
  // Sample per-piece events once, even when several physics ticks fall
  // between audio frames. Re-entering a run only establishes the baseline.
  fragmentSounds(s, camera) {
    const live = this.fragmentSim === s && this.fragmentClock <= s.clock
    const last = this.fragmentClock
    this.fragmentSim = s
    this.fragmentClock = s.clock
    let clank = false
    if (!s.fragments?.length) return clank
    for (const f of s.fragments) {
      const broke = live && !this.fragmentHits.has(f) && f.brokeAt >= last
      const struck = live && f.hitAt >= last && f.hitAt !== this.fragmentHits.get(f) && f.hitJoules > 1
      this.fragmentHits.set(f, f.hitAt)
      if (!broke && !struck) continue
      let level = 1, pan = f.side || 0
      if (camera && f.o) {
        const ray = new Vector3().subVectors(f.o, camera.position)
        const distance = ray.length()
        level = Math.min(1, 4 / (2 + distance))
        pan = ray.applyQuaternion(camera.quaternion.clone().invert()).x / Math.max(1, distance)
      }
      const pitch = clamp(Math.sqrt(26 / (f.mass || 26)), .79, 1.37)
      if (broke) this.cue('snap', .84 * level, 1, pan, pitch)
      if (struck) {
        const energy = sat(.12 + Math.log1p(2 * f.hitJoules) / 8.5)
        this.cue('steel', (.12 + .68 * energy) * level, energy, pan, .86 * pitch)
        clank = true
      }
    }
    return clank
  }
  update(s, alarm, camera) {
    const clank = this.fragmentSounds(s, camera)
    if (this.horn || this.c.currentTime < this.hornUntil) this.placeHorn(s, camera)
    const w = s.wheels[driveIndex(s)],
      prev = this.last?.s === s ? this.last : null
    const other = s.dock ? s.wheels[1] : null
    const locked = (w.brakeMode === 'locked' && (!other || other.brakeMode === 'locked')) || s.powerLoss
    const weight = payloadKg(s) + (s.toolKg || 0)
    const rolling = sat(s.groundSpeed / 3.6)
    const rev = Math.min(4, Math.max(Math.abs(w.rpm), other ? Math.abs(other.rpm) : 0) / 60)
    const effort = sat((Math.abs(w.driveForce) + (other ? Math.abs(other.driveForce) : 0)) / 7800)
    const motion = sat(rev * 2.3)
    const regen = w.driveForce * w.tread + (other ? other.driveForce*other.tread : 0) < -50
    const drive = s.fallen || locked ? 0 : motion * (0.41 + 0.42 * effort + 0.17 * sat(rev / 3.2))
    const tau = locked ? 0.004 : 0.032
    // The sampled motor is referenced to a tracked 490 Hz partial.
    // Shaft order is a calibration assumption, not a fitted spec sheet.
    const shaft = rev * 17.8
    const phase = s.clock * 18.6
    this.layer('motor', 0.238 + shaft * 0.0188, drive * 0.194, tau, 2360 + effort * 2350 + shaft * 23)
    this.layer('shaft', 42 + shaft * 2.04, drive * 0.046, tau)
    this.layer('gear', 65 + shaft * 9.2, drive * (0.014 + 0.011 * effort), tau)
    this.layer('inverter', 1230 + shaft * 26, drive * 0.083, tau)
    this.layer('regen', 208 + shaft * 8.18, regen ? 0.032 * drive : 0, tau)
    // The steer and load wheels can still roll with a stationary drive.
    const contact = s.wheels.reduce((n, v) => n + v.normal, 0) > 100
    const floor = contact ? Math.sqrt(rolling) : 0
    this.layer(
      'rollers',
      0.48 + 0.71 * rolling,
      floor * (0.133 + 0.019 * sat(weight / (s.spec||truck).cap)),
      0.042,
      1250 + rolling * 2600,
    )
    this.layer('concrete', 134 + rolling * 153, floor * 0.38)
    let slide = 0
    for (const tyre of s.wheels) {
      if (tyre.longSlip != null)
        slide = Math.max(slide, Math.hypot(tyre.longSlip, tyre.slip) * sat(tyre.normal / 3500))
    }
    const rub = sat((slide - 0.048) * 0.72)
    this.layer('rub', 405 + rub * 590, rub * 0.39, 0.027)
    this.layer('skid', 670 + rub * 420 + Math.sin(phase) * 38, rub * 0.36, 0.026)
    const steer = prev ? sat(Math.abs(s.steer - prev.steer) / Math.max(0.001, s.clock - prev.clock) / 1.6) : 0
    this.layer('steer', 397 + steer * 220, steer * 0.132, 0.046)
    const { flow, lower } = hydraulicSound(s, weight)
    const pressure = sat(0.24 + weight / 2620)
    const rate = s.stageFlow || s.liftFlow
    const hoist = flow > 0 ? sat(rate / hoistRate(s, weight, false)) : 0
    const prime = s.deadmanTime || s.powerLoss ? 0 : (s.priming || 0)
    const voice = !s.dock && (hoist || prime) ? pumpVoice(s, weight, Math.max(0.36 * prime, hoist)) : null
    // The prepared sample's strongest narrowband partial is near 466 Hz.
    // Modulate the sound of the pump without time-stretching the pulse.
    const pumpRatio = voice ? voice.hz / 466 :
      0.56 + 0.5 * flow - 0.116 * pressure + 0.0027 * Math.sin(phase)
    const level = voice ? voice.level : 1
    const whine = voice ? (0.052 * hoist + 0.026 * prime) * level : 0
    this.layer('whine', voice?.hz ?? 260, whine, prime ? 0.008 : 0.028)
    this.layer('whine2', 2 * (voice?.hz ?? 260), whine * 0.34, prime ? 0.008 : 0.028)
    this.layer(
      'pump',
      pumpRatio,
      flow * (0.073 + 0.094 * hoist + 0.053 * pressure) * level,
      0.048,
      2800 + 2600 * flow,
    )
    this.layer(
      'aux',
      0.64 + 0.38 * flow - 0.075 * pressure,
      flow * (0.122 - 0.055 * hoist + 0.054 * pressure),
      0.05,
    )
    this.layer('vanes', pumpRatio * 154, flow * (0.018 + 0.024 * pressure), 0.046)
    this.layer('oil', 426 + flow * 570, 0.108 * flow)
    // Metered return follows the valve even during a mast handoff. Use the
    // supported mass as a pressure proxy. Never infer flow from a held key,
    // a ground-driven floating carriage or the travel of the fork tips.
    const cargo = s.netKg ?? payloadKg(s)
    const moving = (s.cfg?.carriage ?? def.carriage) + (s.spec||truck).forks + (s.toolKg || 0) + cargo
    const head = sat(moving / ((s.spec||truck).carriage + (s.spec||truck).forks + (s.spec||truck).cap))
    const stream = Math.sqrt(lower)
    // Preserve the recorded texture. The broad upper band opens more
    // quickly than the lower rush, then recedes as the valve closes.
    this.layer(
      'valve',
      0.89 + 0.11 * lower,
      stream * (0.093 + 0.028 * head),
      0.034,
      3450 + 2200 * lower + 850 * head,
    )
    this.layer('returnBody', 1020 + 520 * lower + 320 * head, stream * (0.052 + 0.043 * head), 0.035)
    this.layer('returnHiss', 3650 + 860 * lower + 970 * head, stream * (0.057 + 0.035 * head), 0.014)
    const blade = sat((s.bladeNormal || 0) / 4500),
      slip = s.bladeSlip || 0
    const drag = Math.sqrt(sat((slip - 0.012) / 0.85) * blade)
    const coarse = sat(slip / 1.25)
    this.layer('scrape', 0.485 + 0.56 * coarse, 0.26 * drag * this.cueLevel, 0.02, 1960 + 4250 * coarse)
    const pan = this.layers.scrape.pan
    if (pan.setTargetAtTime) move(pan, (s.bladePan || 0) * 0.46, this.c.currentTime, 0.036)
    const backing = alarm && !s.tip && !s.powerLoss && s.speed * travelSign(s) < -0.08
    if (!backing) this.beepStart = null
    else if (this.beepStart == null) this.beepStart = s.clock
    this.layer('alarm', 1025, backing && (s.clock - this.beepStart) % 0.94 < 0.34 ? 0.104 : 0, 0.009)
    this.guidanceSound(s, prev)
    if (prev) {
      if(s.picker){
        // Short, spatially split end stops. Use actual gate position,
        // not key repeat or the switch edge during a reversal.
        if(s.gateFraction!==prev.gate && (s.gateFraction===0||s.gateFraction===1)){
          this.cue('body',.098,.14,-.56,1.32)
          this.cue('steel',.071,.11,.55,s.gateOpen?1.58:1.29)
        }
        if(s.palletGripped!==prev.runnerGrip)this.cue('steel',.12,.18,.02,s.palletGripped?1.13:1.42)
        if(s.tethered!==prev.tether)this.cue('steel',.055,.075,.31,1.78)
        if((s.load?.cases?.length||0)>prev.cases)this.cue('body',.105,.13,s.load.lateral,1.42)
      }
      if (s.mastHits > prev.mastHits) {
        const strength = sat(s.mastStrength)
        this.cue(
          s.mastDir > 0 ? 'up' : 'down',
          0.25 + 0.34 * strength,
          0.21 + 0.73 * strength,
          s.shift || 0,
          1.03 - 0.065 * sat(weight / 2300),
        )
      }
      if (s.jointHits > prev.jointHits) {
        // A loaded tyre excites a dull plate knock, distinct from a blade strike.
        const e = s.jointStrength
        this.cue('body', 0.32 * e, 0.13 + 0.23 * e, s.jointPan, s.jointLip ? 0.76 : 0.9)
        this.cue('steel', 0.11 * e, 0.09 + 0.18 * e, s.jointPan, s.jointLip ? 0.69 : 0.82)
      }
      if (s.floorHits > prev.floorHits) {
        const e = sat(s.floorStrength)
        this.cue(
          'floor',
          0.1 + 0.82 * Math.sqrt(e),
          0.11 + 0.98 * e,
          s.floorPan || 0,
          0.999 - 0.045 * sat(weight / (s.spec||truck).cap),
        )
      }
      if (w.brakeHits > prev.brakeHits || (locked && !prev.locked)) this.cue('brake', 0.245, 0.44, -0.31)
      if (prev.lockCount !== s.lockCount) this.lockBeep()
      // The contact microphone can also have picked up the detached steel.
      if (s.hitCount > prev.hitCount && !(clank && s.hitKind === 'steel')) {
        const e = sat(s.hitStrength)
        this.cue(s.hitKind, 0.115 + 0.7 * e, 0.105 + 0.885 * e, s.hitPan, 0.95 + 0.062 * e)
      }
      if (s.angle > 82 && prev.angle <= 82) this.cue('body', 0.86, 1, 0, 0.68)
    }
    this.last = {
      s,
      locked,
      wireMode: s.guidance?.mode,
      gate:s.gateFraction,runnerGrip:s.palletGripped,tether:s.tethered,cases:s.load?.cases?.length||0,
      brakeHits: w.brakeHits,
      mastHits: s.mastHits,
      floorHits: s.floorHits,
      jointHits: s.jointHits,
      hitCount: s.hitCount,
      lockCount: s.lockCount,
      angle: s.angle,
      steer: s.steer,
      clock: s.clock,
    }
  }
}
export function wireAudio(allowed, view) {
  let engine,
    muted = false,
    broken = false,
    active = false
  const holds = new Set()
  const levels = {
    volume: 'volValue',
    cueVolume: 'cueValue',
    motorVolume: 'motorValue',
    hydVolume: 'hydValue',
    hissVolume: 'hissValue',
    roadVolume: 'roadValue',
    hornVolume: 'hornValue',
  }
  const prefs = 'reachlab.mix.v1'
  const flags = ['alarm', 'room', 'wireSound']
  function mix() {
    if (engine)
      engine.level(
        muted || !allowed() ? 0 : +$('volume').value / 100,
        $('room').checked,
        +$('cueVolume').value / 100,
        {
          motor: +$('motorVolume').value / 100,
          hyd: +$('hydVolume').value / 100,
          hiss: +$('hissVolume').value / 100,
          road: +$('roadVolume').value / 100,
          horn: +$('hornVolume').value / 100,
          wireSound: $('wireSound').checked,
        },
      )
  }
  function fill(values = {}) {
    for (const id of Object.keys(levels)) {
      const e = $(id)
      e.value = Number.isFinite(values?.[id]) ? clamp(values[id], 0, +e.max) : e.defaultValue
      $(levels[id]).textContent = e.value + '%'
    }
    for (const id of flags)
      $(id).checked = typeof values?.[id] === 'boolean' ? values[id] : $(id).defaultChecked
    $('voice').value = values?.voice === 'electronic' ? 'electronic' : 'mechanical'
  }
  function persist() {
    const values = { voice: $('voice').value }
    for (const id of Object.keys(levels)) {
      values[id] = +$(id).value
      $(levels[id]).textContent = $(id).value + '%'
    }
    for (const id of flags) values[id] = $(id).checked
    try {
      localStorage.setItem(prefs, JSON.stringify(values))
    } catch {}
    mix()
  }
  try {
    fill(JSON.parse(localStorage.getItem(prefs)))
  } catch {
    fill()
  }
  for (const id of Object.keys(levels)) $(id).oninput = persist
  for (const id of [...flags, 'voice']) $(id).onchange = persist
  $('resetMix').onclick = () => {
    fill()
    $('warningSound').checked = true
    $('warningSound').dispatchEvent(new Event('change'))
    persist()
  }
  const config = mix
  function failed() {
    if (broken) return
    broken = true
    if (engine) engine.c.close().catch(() => {})
    engine = null
    $('mute').innerHTML = ico('quiet')
    $('mute').title = 'Audio unavailable'
    toast('Audio unavailable in this browser. The simulation will continue.')
  }
  function unlock() {
    if (broken || muted) return
    try {
      if (!engine) {
        const C = window.AudioContext || window.webkitAudioContext
        engine = new MachineAudio(new C({ latencyHint: 'interactive' }))
      }
      if (engine.c.state === 'suspended') engine.c.resume().catch(() => {})
      config()
    } catch {
      failed()
    }
  }
  const release = (key) => {
    holds.delete(key)
    if (!holds.size) {
      engine?.hornOff()
      $('horn').classList.remove('active')
    }
  }
  const hold = (key) => {
    if (!allowed() || broken || muted) return
    unlock()
    if (!engine) return
    holds.add(key)
    if (!engine.horn) engine.placeHorn(view.current, view.cam, true)
    engine.hornOn($('voice').value)
    $('horn').classList.add('active')
  }
  const hush = () => {
    holds.clear()
    $('horn').classList.remove('active')
    engine?.quiet()
    active = false
  }
  $('mute').onclick = () => {
    if (broken) return
    muted = !muted
    if (muted) hush()
    else unlock()
    $('mute').innerHTML = ico(muted ? 'quiet' : 'sound')
    $('mute').setAttribute('aria-pressed', String(muted))
    $('mute').title = (muted ? 'Unmute' : 'Mute') + ' audio (M)'
    $('mute').setAttribute('aria-label', $('mute').title)
    toast(muted ? 'Sound muted' : 'Sound on')
  }
  window.addEventListener('pointerdown', unlock, true)
  if (view?.touch) window.addEventListener('pointerup', unlock, true)
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    unlock()
    if (e.code === 'KeyB' && allowed() && !view.walker) {
      e.preventDefault()
      hold('key')
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyB') release('key')
  })
  window.addEventListener('blur', hush)
  $('horn').onpointerdown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    $('horn').setPointerCapture(e.pointerId)
    hold('mouse')
  }
  $('horn').onpointerup = $('horn').onlostpointercapture = $('horn').onpointercancel = () => release('mouse')
  $('horn').onclick = (e) => {
    if (!e.detail) {
      hold('accessible')
      release('accessible')
    }
  }
  return {
    hush,
    usbHorn: on => on ? hold('usb') : release('usb'),
    update(s, red = false, walker = null) {
      if (!engine) return
      try {
        if (!allowed() || muted || engine.c.state !== 'running') {
          if (active || holds.size) hush()
          return
        }
        if (!active) {
          config()
          active = true
        }
        if(walker) {
          engine.stopGuidance()
          engine.manualWire = null
          engine.fragmentSounds(s, view.cam)
          const step=Math.floor(walker.phase/Math.PI)
          if (step>0 && step!==engine.footstep && walker.speed>.3)
            engine.footfall(step,walker.speed,walker.x < -13 && walker.x > -18)
          engine.footstep=step
          return
        }
        if (engine.alertSource !== s) {
          engine.alertSource = s
          engine.alertWasRed = false
          engine.lastAlert = -Infinity
        }
        if (red && !engine.alertWasRed && s.clock - engine.lastAlert > 1.25 && $('warningSound').checked) {
          engine.warningChime()
          engine.lastAlert = s.clock
        }
        engine.alertWasRed = red
        engine.update(s, $('alarm').checked, view.cam)
      } catch {
        failed()
      }
    },
  }
}
