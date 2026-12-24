import { strokeScale } from './fineControl.js'
import { clamp, DT, travelSign } from './spec.js'
import { travelDemand } from './coast.js'
import { $, toast } from './hud.js'

// One physical command for keyboard, mouse or calibrated USB controls.
// Keep the keyboard lever null so its mesh follows the motor handle ramp.
export function travelInput(s, keyboard, travel, usb) {
  const sign = travelSign(s)
  const drive = usb?.drive ?? (travel.on ? travel.command : keyboard)
  const position = usb?.drive ?? (travel.on ? travel.pos : null)
  return {drive: sign * drive || 0, joystick: position == null ? null : sign * position || 0}
}

// Normalized travel request. A small neutral band plus a progressive
// response gives fine control near centre and still reaches the speed cap.
export function mouseDemand(position) {
  const t = clamp((Math.abs(position) - 0.04) / 0.96, 0, 1)
  return t === 0 ? 0 : Math.sign(position) * t * (0.25 + 0.75 * t)
}
// Never clip the measured ordinate. Otherwise overshooting full travel
// would silently move the position corresponding to neutral.
export class Lever {
  constructor() {
    this.y = this.base = null
    this.pos = 0
    this.cancelButtons()
  }
  tare(y) {
    this.y = this.base = y
    this.pos = 0
  }
  move(y, range, brake, hold) {
    if (this.base === null || brake) return this.tare(y)
    if (hold) this.base += y - this.y
    this.y = y
    this.pos = clamp((this.base - this.y) / range, -1, 1)
  }
  cancelButtons() {
    this.buttons = 0
    this.tap = 0
    this.remaining = 0
  }
  press(mask) {
    this.buttons |= mask
    // A short click can begin and end between rendered frames. Let the
    // normal hydraulic ramp turn it into a small, repeatable nudge.
    if (mask & 3) {
      this.tap = (this.buttons & 3) === 3 ? 0 : mask
      this.remaining = this.tap ? Math.round(1 / (15 * DT)) : 0
    }
  }
  release(mask) {
    this.buttons &= ~mask
  }
  lift(up, down) {
    if (up || down) this.remaining = 0
    const held = this.buttons | (this.remaining > 0 ? this.tap : 0)
    if (this.remaining > 0) this.remaining--
    return Number(!!(up || held & 1)) - Number(!!(down || held & 2))
  }
}

const masks = [1, 4, 2]
export class Travel extends Lever {
  constructor(view, keys, allowed, takeOver) {
    super()
    this.view = view
    this.canvas = view.el
    this.keys = keys
    this.on = this.captured = false
    this.lastY = null
    const b = $('mouseDrive')
    b.onclick = (e) => {
      if (this.on) {
        this.off()
        return
      }
      if (!allowed()) {
        toast('Resume the run before enabling mouse travel.')
        return
      }
      takeOver()
      this.cancelButtons()
      // A keyboard-triggered .click() reports clientY=0. In that case
      // use the last real pointer position, including motion before J.
      this.tare(e.detail ? e.clientY : this.lastY)
      this.on = this.view.mouseTravel = true
      this.view.drag = this.view.clickedMonitor = false
      this.canvas.style.cursor = ''
      this.canvas.classList.add('leverOn')
      $('stick').hidden = false
      $('travelKeys').hidden = true
      $('leverKeys').hidden = false
      b.setAttribute('aria-pressed', 'true')
      $('mouseHelp').textContent = 'J exits'
      this.drawLift()
      toast(
        e.detail
          ? 'Hold Space to reposition the mouse · Release to set neutral'
          : 'Mouse Y · Left raises · Right lowers · Space sets neutral',
      )
      if (!$('captureMouse').checked || !this.canvas.requestPointerLock) return
      try {
        this.canvas.requestPointerLock()?.catch(() => this.freeCursor())
      } catch {
        this.freeCursor()
      }
    }
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.canvas) {
        if (this.view.walker) return
        if (!this.on) {
          document.exitPointerLock()
          return
        }
        // Switching to relative mode can reposition the system cursor.
        // Always start the virtual lever at its original neutral.
        if (!this.captured) this.tare(this.base ?? 0)
        this.captured = true
      } else if (this.captured) this.off()
    })
    document.addEventListener('pointerlockerror', () => this.freeCursor())

    // Pointer capture routes release back to the scene after a drag across
    // the HUD. Mouse down/up events distinguish chorded left/right buttons.
    this.canvas.addEventListener('pointerdown', (e) => {
      if (
        this.on &&
        !document.pointerLockElement &&
        e.pointerType === 'mouse' &&
        this.canvas.hasPointerCapture(e.pointerId) === false
      ) {
        try {
          this.canvas.setPointerCapture(e.pointerId)
        } catch {}
      }
    })
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.on || !masks[e.button]) return
      e.preventDefault()
      this.press(masks[e.button])
      this.drawLift()
    })
    window.addEventListener(
      'mouseup',
      (e) => {
        if (!this.on || !masks[e.button]) return
        this.release(masks[e.button])
        this.drawLift()
      },
      true,
    )
    this.canvas.addEventListener('pointercancel', () => {
      this.cancelButtons()
      this.drawLift()
    })
    for (const type of ['contextmenu', 'auxclick', 'dblclick']) {
      this.canvas.addEventListener(type, (e) => {
        if (this.on) e.preventDefault()
      })
    }
    document.addEventListener(
      'mousemove',
      (e) => {
        const locked = document.pointerLockElement === this.canvas
        if (!locked) this.lastY = e.clientY
        if (!this.on || locked !== this.captured) return
        // In pointer lock the browser freezes clientY. Retain an unbounded
        // virtual Y so returning to the original height still yields zero.
        // Ignore viewport-sized vertical warps generated by pointer lock.
        if (locked && Math.abs(e.movementY) > innerHeight * 0.36) return
        const y = locked ? this.y + e.movementY : e.clientY
        // Some browsers report zero buttons on generated motion under
        // pointer lock. Use the explicit up event while captured.
        if (!locked && this.buttons && (this.buttons & e.buttons) !== this.buttons) {
          this.buttons &= e.buttons
          this.drawLift()
        }
        const camera = !!(this.buttons & 4)
        if (camera) this.view.dragBy(e.movementX, e.movementY, e.altKey && this.view.mode === 'Cab')
        this.move(y, +$('mouseRange').value, keys.has('Space'), camera)
      },
      true,
    )
    // Steering disc interaction is a separate control. Its pointerdown
    // suppresses compatibility mouse events until the drag ends.
    $('disc').addEventListener('pointermove', (e) => {
      if (!this.on || this.captured || !(e.buttons & 1)) return
      this.lastY = e.clientY
      this.move(e.clientY, +$('mouseRange').value, keys.has('Space'), true)
    })
    // Track the pointer for keyboard activation even before the first drag.
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!document.pointerLockElement && e.pointerType === 'mouse') this.lastY = e.clientY
      },
      true,
    )
    window.addEventListener('blur', () => {
      this.lastY = null
    })
    $('mouseRange').oninput = () => ($('rangeLabel').textContent = $('mouseRange').value + ' px')
  }
  drawLift() {
    $('leftLift').classList.toggle('pressed', !!(this.buttons & 1))
    $('rightLift').classList.toggle('pressed', !!(this.buttons & 2))
  }
  freeCursor() {
    if (this.on && !this.captured) toast('Mouse Y active · Space sets neutral · J exits')
  }
  off(keepLook=false) {
    this.on = this.view.mouseTravel = false
    this.tare(null)
    this.cancelButtons()
    this.captured = false
    this.canvas.classList.remove('leverOn')
    $('stick').hidden = true
    $('travelKeys').hidden = false
    $('leverKeys').hidden = true
    $('mouseDrive').setAttribute('aria-pressed', 'false')
    if (!keepLook && document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  get command() {
    return this.on ? mouseDemand(this.pos) : 0
  }
  draw(s) {
    if (!this.on) return
    if (s.tip) {
      this.off()
      return
    }
    const c = this.command
    const h = c === 0 ? 0 : this.pos
    const fine = s.travelFine ?? +(this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))
    const percent = 50 - 50 * h * strokeScale(fine)
    $('stick').style.setProperty('--accent', c < 0 ? '#ffd084' : c > 0 ? '#71f6e1' : '#eef5fb')
    $('grip').style.top = percent + '%'
    $('stroke').style.top = Math.min(percent, 50) + '%'
    $('stroke').style.height = Math.abs(percent - 50) + '%'
    const pct = Math.round(Math.abs(c) * 100)
    $('request').textContent = c === 0 ? 'N' : (c > 0 ? 'F ' : 'R ') + pct + '%'
    $('setSpeed').textContent = (Math.abs(travelDemand(s, c, fine)) * 3.6).toFixed(2)
  }
}
