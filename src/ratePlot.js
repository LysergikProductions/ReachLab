import { steeringRate, baseRate } from './steeringRate.js'
import { unwindFactor } from './steeringKeys.js'
import { DEG } from './spec.js'

// Both curves share an RPM window and a vertical scale. Each marker shows
// the rate reached after 550 ms. The larger marker indicates the active path.
export function drawRatePlot(canvas, rpm, fine, active) {
  if (canvas.lastRpm === rpm && canvas.lastFine === fine && canvas.lastActive === active) return
  canvas.lastRpm = rpm
  canvas.lastFine = fine
  canvas.lastActive = active
  const factor = fine ? 0.35 : 1
  const max = Math.max(300, Math.ceil(rpm/150)*150)
  const x = r => 41 + 196*r/max
  const y = (r,m) => 60 - 51*steeringRate(r)*m/(baseRate*unwindFactor)
  const g = canvas.getContext('2d')
  g.setTransform(2,0,0,2,0,0)
  g.clearRect(0,0,260,82)
  g.lineWidth = 1
  g.strokeStyle = '#ffffff20'
  g.fillStyle = '#b0bfcd'
  g.font = '10px Plex,monospace'
  g.textAlign = 'right'
  for (const v of [0,0.5,1]) {
    const y0 = 60 - v*51
    g.beginPath()
    g.moveTo(x(0),y0); g.lineTo(x(max),y0); g.stroke()
    g.fillText((v*baseRate*unwindFactor*factor/DEG).toFixed(1),33,y0+3.5)
  }
  g.textAlign = 'center'
  for (let n=0;n<=3;n++) {
    const at = max*n/3
    g.beginPath()
    g.moveTo(x(at),9); g.lineTo(x(at),60); g.stroke()
    g.fillText(String(at)+(n===3?' rpm':''),x(at),76)
  }
  const mid = x(rpm)
  g.beginPath()
  g.moveTo(mid,60); g.lineTo(mid,y(rpm,unwindFactor))
  g.setLineDash([2,2]);g.strokeStyle='#c0d2de';g.stroke();g.setLineDash([])
  for (const which of ['turn','return']) {
    const m = which === 'turn' ? 1 : unwindFactor
    const color = which === 'turn' ? '#63e5d3' : '#ffd17e'
    g.beginPath()
    for (let i=0;i<=196;i++) {
      const r = max*i/196
      if (!i) g.moveTo(x(r),y(r,m))
      else g.lineTo(x(r),y(r,m))
    }
    g.lineWidth = active === which ? 2.4 : 1.6
    g.strokeStyle = color
    g.stroke()
  }
  // At high rpm the two curves approach each other. Shrink dots enough to
  // keep both visible and draw the active one last.
  const gap = y(rpm,1)-y(rpm,unwindFactor)
  for (const which of active === 'turn' ? ['return','turn'] : ['turn','return']) {
    const m = which === 'turn' ? 1 : unwindFactor
    const radius = Math.min(gap * .44,3.2)
    g.beginPath()
    g.arc(mid,y(rpm,m),radius*(active === which ? 1.2 : active ? .8 : 1),0,Math.PI*2)
    g.fillStyle = which === 'turn' ? '#63e5d3' : '#ffd17e'
    g.strokeStyle='#101a22';g.lineWidth=1
    g.stroke();g.fill()
  }
}
