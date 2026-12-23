// The overlay and the cab mesh share the same continuous handwheel angle.
// Positive steering is a clockwise rotation when viewed from above.
import { truck as spec } from './spec.js'
export const homeKnob = -Math.PI * 0.805
export const dockKnob = -Math.PI * 0.38
export const pickerKnob = -.26

// On the 4250 only the short crank and its spinner turn. The triangular
// inset and raised rim are stationary parts of the steering console.
function dockCrank(g, knob, ellipse, shaded) {
  const rim = (scale, offset, fill, stroke, line) => {
    g.save()
    g.translate(0, offset)
    g.scale(scale, scale)
    g.beginPath()
    g.moveTo(-54, -48)
    g.quadraticCurveTo(-98, -46, -72, -12)
    g.lineTo(-25, 43)
    g.quadraticCurveTo(0, 69, 25, 43)
    g.lineTo(72, -12)
    g.quadraticCurveTo(98, -46, 54, -48)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.strokeStyle = stroke
    g.lineWidth = line
    g.stroke()
    g.restore()
  }
  rim(1, 5, '#121920c9', '#172432b8', 3)
  rim(1, 0, shaded(0, -4, 79, '#77848fae', '#495666ba', '#263343c9'), '#bfccd7ad', 1.5)
  rim(.85, -1, '#19232ebf', '#101820', 3)
  rim(.82, 0, shaded(0, 0, 67, '#75818f8a', '#4c586591', '#27313a95'), '#a8b5bf9e', 1.6)
  ellipse(0, 4, 33, 27, '#03080d8a')
  ellipse(0, 2, 30, 24, '#141a20', '#11161b')
  ellipse(0, 0, 28, 23, '#303942', '#687582')
  ellipse(0, 0, 25, 21, '#0e161e')
  g.save()
  g.scale(1, .825)
  g.rotate(knob)
  // The centres of the boss and smaller end of this tapered forging
  // remain concentric with the input centre and the spinner respectively.
  const arm = (fill, stroke, width) => {
    g.beginPath()
    g.arc(0, 0, 24, 1.48, 2 * Math.PI - 1.48)
    g.arc(70, 0, 17.5, -1.48, 1.48)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.strokeStyle = stroke
    g.lineWidth = width
    g.stroke()
  }
  g.save()
  g.translate(5 * Math.sin(knob), 5 * Math.cos(knob))
  arm('#050a11cc', '#050a1199', 3)
  g.restore()
  arm(shaded(18, 3, 70, '#56636f', '#313a44', '#10171e'), '#abb8c6', 1.65)
  g.restore()
  ellipse(0, 0, 17.5, 14.44, '#121920', '#929fad', 1.25)
  ellipse(0, -.8, 15, 12.38, shaded(0, 0, 17, '#55616e', '#283039', '#191e25'))
}

let last = ''
export function drawTiller(s) {
  const el = document.getElementById('disc')
  if (el.hidden || (!document.body.classList.contains('cabview') && !document.body.classList.contains('rlTouch'))) return
  const dock = s.cfg.truck === '4250'
  const picker = s.cfg.truck === '5500'
  const key = [s.cfg.truck, s.steer, s.discAngle, s.cfg.assist].join('/')
  if (key === last) return
  last = key
  const a = s.discAngle,
    knob = (dock ? dockKnob : picker ? pickerKnob : homeKnob) + a
  const g = el.getContext('2d')
  const locked = Math.abs(s.steer) >= (s.spec || spec).steerLimit - 1e-9
  const colour = locked ? '#ff936b' : s.cfg.assist ? '#71f6e1' : '#ffd17e'
  const pi = Math.PI
  g.setTransform(2, 0, 0, 2, 0, 0)
  g.clearRect(0, 0, 224, 212)
  g.save()
  g.translate(112, 109)
  function ellipse(x, y, rx, ry, fill, stroke, width = 1) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, pi * 2)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.strokeStyle = stroke
      g.lineWidth = width
      g.stroke()
    }
  }
  const shaded = (x, y, r, light, mid, dark) => {
    const shade = g.createRadialGradient(x - r * 0.27, y - r * 0.48, 0, x, y, 1.05 * r)
    shade.addColorStop(0, light)
    shade.addColorStop(0.62, mid)
    shade.addColorStop(1, dark)
    return shade
  }
  // The fixed scale tracks steering angle independently of the input.
  g.save()
  g.scale(1, 0.825)
  g.beginPath()
  g.arc(0, 0, 102, -pi + 0.04, -0.04)
  g.strokeStyle = '#0c141bd6'
  g.lineWidth = 12
  g.stroke()
  for (let j = -6; j <= 6; j++) {
    const u = (j * pi) / 12 - pi / 2
    g.beginPath()
    for (const r of [j % 3 === 0 ? 97 : 100, 106]) g.lineTo(Math.cos(u) * r, Math.sin(u) * r)
    g.strokeStyle = '#e6edf4'
    g.lineWidth = j % 3 === 0 ? 2.3 : 1.1
    g.stroke()
  }
  g.beginPath()
  g.arc(0, 0, 102, -pi / 2, s.steer - pi / 2, s.steer < 0)
  g.lineWidth = 5
  g.strokeStyle = colour
  g.stroke()
  // This marker follows the axle, even when the 7500 or 5500 spinner
  // keeps turning at lock.
  const markerX = Math.sin(s.steer) * 102
  const markerY = -Math.cos(s.steer) * 102
  ellipse(markerX, markerY, 7, 8, '#ffda31', '#0a141b', 2)
  g.restore()
  ellipse(0, 6, 93, 77, '#111821be', '#d7e3ee7d', 1.5)
  ellipse(0, 0, 93, 77, shaded(0, 0, 92, '#6876835c', '#303b478a', '#0a111cd9'), '#e2efffc2', 1.6)
  if (dock) {
    dockCrank(g, knob, ellipse, shaded)
  } else if (picker) {
    // Shallow solid dish, with a near-vertical axis in the cab's image.
    ellipse(0, -1, 87, 71, '#12171bec', '#848f98', 1.5)
    ellipse(0, -1, 83, 68, shaded(0, -5, 82, '#5e656ced', '#394148eb', '#24282eef'), '#171b1f', 2)
    ellipse(0, -2, 37, 30, shaded(0,-3,38,'#535d66','#4a535b','#384049'))
  } else {
    ellipse(0, -1, 86, 70, null, '#121a21cd', 2.9)
    ellipse(0, -2, 84, 68, null, '#919ead80', 1.2)
    g.save()
    g.scale(1,.825)
    g.beginPath()
    g.arc(0,0,69,knob+1.79,knob+2*pi-1.79)
    g.lineCap='round'
    g.strokeStyle='#11171f'
    g.lineWidth=21
    g.stroke()
    g.strokeStyle='#58616b'
    g.lineWidth=14
    g.stroke()
    g.restore()
    for (const u of [1.79, 2*pi-1.79]) {
      const x = Math.cos(knob + u) * 69,
        y = Math.sin(knob + u) * 57
      ellipse(x, y, 4.5, 3.6, '#12171cda', '#bbc5ce66', 1)
    }
    g.save()
    g.scale(1, 0.825)
    g.rotate(a)
    g.font = 'bold 12px Arial'
    g.textAlign = 'center'
    g.fillStyle = '#e7f1f892'
    g.fillText('REACHWORKS', 0, 4, 79)
    g.restore()
  }
  const x = Math.cos(knob) * (picker ? 67 : 70),
    y = Math.sin(knob) * (picker ? 55 : dock ? 70 * .825 : 57)
  ellipse(x, y + 3, 23, 18, '#03060877')
  ellipse(x, y, 16, 13, '#0b111a', '#9eabbc')
  g.fillStyle = '#1f262e'
  g.fillRect(x - 12, y - 23, 24, 22)
  ellipse(x, y - 19, 20.5, 19, '#121821', '#0d151a', 3)
  ellipse(x, y - 22, 20.5, 18.5, shaded(x, y - 22, 21, '#79818a', '#272e36', '#070b10'), colour, 2.65)
  ellipse(x - 4, y - 28, 6.5, 2.5, '#ffffff39')
  // At high steering ratios the knob passes over the scale. Keep the
  // yellow axle reference visible through the crossing.
  if ((x - markerX) ** 2 + (y - 22 - markerY * 0.825) ** 2 < 32 ** 2)
    ellipse(markerX, markerY * 0.825, 7, 6.6, '#ffda31', '#0a141b', 2)
  g.fillStyle = '#0b121aeb'
  g.beginPath()
  g.roundRect(-42, 63, 84, 29, 8)
  g.fill()
  const degrees = Number(Math.abs(s.steer * 180 / pi).toFixed(1))
  g.font = '500 17px Plex,monospace'
  g.fillStyle = colour
  g.textAlign = 'center'
  g.fillText((degrees === 0 ? '' : s.steer > 0 ? 'R ' : 'L ') + degrees + '°', 0, 83)
  if (locked) {
    g.fillStyle = '#151c22e8'
    g.beginPath()
    g.roundRect(-29, -15, 58, 28, 6)
    g.fill()
    g.font = 'bold 16px Inter'
    g.fillStyle = colour
    g.fillText('LOCK', 0, 5)
  }
  g.restore()
}

// Keep the event ordering even when a reversal occurs between two frames.
export function wireDisc(allowed, takeOver) {
  const el = document.getElementById('disc')
  let id = null,
    angle = null,
    queue = []
  const heading = (e) => {
    const r = el.getBoundingClientRect()
    const x = ((e.clientX - r.left) * 224) / r.width - 112
    const y = (((e.clientY - r.top) * 212) / r.height - 109) / 0.825
    return Math.hypot(x, y) < 20 ? null : Math.atan2(y, x)
  }
  const cancel = () => {
    if (id !== null && el.hasPointerCapture(id)) el.releasePointerCapture(id)
    queue = []
    id = null
    angle = null
  }
  el.addEventListener('pointerdown', (e) => {
    if (!allowed() || e.button !== 0 || id !== null) return
    e.preventDefault()
    takeOver()
    id = e.pointerId
    angle = heading(e)
    el.setPointerCapture(id)
  })
  el.addEventListener('pointermove', (e) => {
    if (id !== e.pointerId || !allowed()) return
    for (const sample of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const next = heading(sample)
      if (angle !== null && next !== null) {
        const d = next - angle
        queue.push(Math.atan2(Math.sin(d), Math.cos(d)))
      }
      angle = next
    }
  })
  el.addEventListener('lostpointercapture', (e) => {
    if (id === e.pointerId) id = null
  })
  el.addEventListener('pointercancel', e => { if (id === e.pointerId) cancel() })
  return {
    cancel,
    get held() {
      return id !== null
    },
    take() {
      if (!queue.length && id === null) return null
      if (!queue.length) return held
      const deltas = queue
      queue = []
      return deltas
    },
  }
}
const held = Object.freeze([])
