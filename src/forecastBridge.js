import { Predictor, matches, agrees, stepsAhead, summarize, point, spare } from './forecast.js'
import { snapshot } from './snapshot.js'
import { DT, TPS } from './spec.js'

// No URL fetches, including when opened via file://. Fall back to the
// synchronous solver in a sandbox which doesn't permit blob workers.
export function localWorker() {
  if (typeof Worker === 'undefined' || typeof __FORECAST_CODE__ !== 'string') return null
  const url = URL.createObjectURL(new Blob([__FORECAST_CODE__],{type:'text/javascript'}))
  try {
    return new Worker(url, {name:'ReachLab stability'})
  } finally {
    URL.revokeObjectURL(url)
  }
}
const tickAt = s => Math.round(s.clock / DT)
const sameConfig = (c, d) => c.assist===d.assist && c.coast===d.coast && c.acceleration===d.acceleration && c.deadman===d.deadman &&
  c.turnAngle1===d.turnAngle1 && c.turnAngle2===d.turnAngle2 && c.turnAngle3===d.turnAngle3 &&
  c.turnSpeed1===d.turnSpeed1 && c.turnSpeed2===d.turnSpeed2 && c.turnSpeed3===d.turnSpeed3 &&
  c.deadmanDelay===d.deadmanDelay && c.limits===d.limits && c.snow===d.snow &&
  c.dockJoints===d.dockJoints && c.suspension===d.suspension && c.trailerHeight===d.trailerHeight &&
  c.mu===d.mu && c.forkMu===d.forkMu && c.palletMu===d.palletMu &&
  c.slope===d.slope && c.tillerRatio===d.tillerRatio && c.liquidMotion===d.liquidMotion

function samePoint(a,b) {
  for (const k in a) if (k!=='line' && k!=='polygon' && a[k]!==b[k]) return false
  return a.line?.x===b.line?.x && a.line?.z===b.line?.z && a.line?.margin===b.line?.margin
}

export class ForecastBridge {
  constructor(create = localWorker) {
    this.create = create
    this.worker = this.job = null
    this.local = new Predictor()
    this.sync = this.failed = false
    this.reset()
  }
  reset() {
    this.local.reset()
    this.cache = this.previous = this.lastResult = null
    this.serial = (this.serial || 0) + 1
    this.previousTick = -1
    this.pending = false
  }
  setSync(enabled) {
    this.sync = enabled
    this.reset()
  }
  disable() {
    this.worker?.terminate()
    this.worker = this.job = null
    this.reset()
  }
  fallback() {
    this.disable()
    this.failed = true
  }
  connect() {
    this.worker = this.create()
    if (!this.worker) return this.fallback()
    this.worker.onerror = e => {
      e.preventDefault()
      this.fallback()
    }
    this.worker.onmessageerror = () => this.fallback()
    this.worker.onmessage = e => {
      const job = this.job
      this.job = null
      // Drop responses to runs or command sequences that have ended.
      if (!job) return
      job.points = job.points.concat(e.data)
      // A response overtaken by new inputs can still complete a CSV row
      // for its original tick. Never send that historical result to the HUD.
      for (const {offset, observed, write} of job.records) {
        if (offset + stepsAhead > job.points.length) continue
        if (offset && !samePoint(observed,job.points[offset-1])) continue
        write(summarize(job.points.slice(offset,offset+stepsAhead)))
      }
      job.records.length = 0
      if (job.serial === this.serial) this.cache = job
    }
  }
  // Observe every input, including a short brake press entirely within
  // a render frame. A brief departure from a trajectory invalidates it.
  track(s, input) {
    if (this.sync || this.failed) return
    const t = tickAt(s)
    if (this.previous && (t !== this.previousTick || this.previous !== input) &&
        !matches(this.previous, input, t - this.previousTick)) this.reset()
    this.previous = input
    this.previousTick = t
  }
  record(s,write) {
    const job=this.job
    if (!this.pending || !job || job.source!==s || this.serial!==job.serial ||
        !sameConfig(job.cfg,s.cfg) || job.recoveries!==s.recoveries) return
    const offset=tickAt(s)-job.tick
    if (offset>=0 && offset<=spare) job.records.push({offset, observed:offset ? point(s) : null, write})
  }
  read(s, input = {}) {
    this.pending = false
    if (s.tip) {
      if (this.cache || this.previous) this.reset()
      return null
    }
    if (this.failed || this.sync) return this.local.read(s, input)
    try {
      if (!this.worker) this.connect()
      if (this.failed) return this.local.read(s, input)
      this.track(s, input)
      const tick = tickAt(s)
      const c = this.cache
      const delta = c ? tick - c.tick : 0
      const valid = c && c.source===s && s.recoveries===c.recoveries &&
        sameConfig(c.cfg,s.cfg) && delta>=0 && delta<=c.points.length &&
        (delta===0 ? c.input===input || matches(c.input,input,0) :
          matches(c.input,input,delta) && agrees(c.points[delta-1],s))
      // Keep one task in flight. While busy, intermediate command changes
      // just invalidate the old job. The next request uses the newest pose.
      if (!this.job && (!valid || delta>=TPS/20)) {
        const advance = valid ? delta : 0
        const state = valid ? null : snapshot(s)
        this.job = {serial:this.serial, tick, input, records:[], source:s, cfg:{...s.cfg},
          recoveries:s.recoveries, points:valid ? c.points.slice(delta) : []}
        this.worker.postMessage({state, advance, input, hz:TPS})
      }
      if (!valid || delta + stepsAhead > c.points.length) {
        this.pending = true
        return null
      }
      if (this.lastResult?.tick===tick && this.lastResult.cache===c) return this.lastResult.value
      const value = summarize(c.points.slice(delta, delta + stepsAhead))
      this.lastResult = {tick, cache:c, value}
      return value
    } catch {
      this.fallback()
      return this.local.read(s, input)
    }
  }
}
