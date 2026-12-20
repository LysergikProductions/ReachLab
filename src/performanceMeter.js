import { DT } from './spec.js'

// Sample cumulative counts at most four times per second. The uncapped
// animation timestamp includes stalls even if the simulation drops elapsed
// time. Keep about one second of samples, or the last interval if longer.
export class PerformanceWindow {
  constructor() {
    this.points = []
  }
  reset() {
    this.points.length = 0
  }
  sample(ms, frames, ticks, speed) {
    const target = Math.round(speed / DT)
    const p = this.points
    const prev = p[p.length - 1]
    if (!prev || target !== prev.target || ms < prev.ms || frames < prev.frames || ticks < prev.ticks) {
      this.reset()
      p.push({ ms, frames, ticks, target })
      return { fps: null, tps: null, target }
    }
    if (ms - prev.ms < 250) return null
    while (p.length > 1 && ms - p[1].ms >= 1000) p.shift()
    const start = p[0]
    p.push({ ms, frames, ticks, target })
    const scale = 1000 / (ms - start.ms)
    return {
      fps: Math.round((frames - start.frames) * scale),
      tps: Math.round((ticks - start.ticks) * scale),
      target,
    }
  }
}

export function wirePerformance($) {
  const checkbox = $('showPerformance')
  const panel = $('performanceMeter')
  const counter = new PerformanceWindow()
  const set = (id, n) => {
    const text = n === null ? '—' : String(n)
    if ($(id).textContent !== text) $(id).textContent = text
  }
  const key = 'reachlab.showPerformance'
  try {
    checkbox.checked = localStorage.getItem(key) === 'on'
  } catch {}
  panel.hidden = !checkbox.checked
  checkbox.onchange = () => {
    panel.hidden = !checkbox.checked
    counter.reset()
    try {
      localStorage.setItem(key, checkbox.checked ? 'on' : 'off')
    } catch {}
  }
  let stoppedRate
  return (ms, frames, ticks, speed, active, restart) => {
    if (panel.hidden) return
    if (!active && stoppedRate === speed) return
    if (restart || !active) counter.reset()
    const reading = active ? counter.sample(ms, frames, ticks, speed)
      : { fps: null, tps: null, target: Math.round(speed / DT) }
    if (!reading) return
    stoppedRate = active ? undefined : speed
    const { fps, tps, target } = reading
    set('fpsValue', fps)
    set('tpsValue', tps)
    set('tpsTarget', target)
    panel.classList.toggle('behind', tps !== null && tps < target * 0.95)
  }
}
