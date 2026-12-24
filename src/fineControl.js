import { DT, onRateChange } from './spec.js'

// Two cascaded first-order filters, integrated exactly for a held input.
// The response keeps its velocity on rapid reversals. At 34/s it reaches
// 90% in 114 ms and 98% in 172 ms, independent of render or physics rate.
let step, decay
onRateChange(() => {
  step = 34 * DT
  decay = Math.exp(-step)
})

export function resetFine(s) {
  s.travelFine = s.travelFineFilter = s.liftFine = s.liftFineFilter = null
}

function advance(s, value, filter, active, target) {
  // Select the initial range before moving an idle control. Pressing
  // Shift and a travel or lift key together must never give a full burst.
  if (!active || s[value] == null) {
    s[value] = s[filter] = active ? target : null
    return
  }
  const x = s[filter] - target, y = s[value] - target
  if (x === 0 && y === 0) return
  s[filter] = target + decay * x
  s[value] = target + decay * (y + step * x)
  if (Math.abs(s[value] - target) < .00025 && Math.abs(s[filter] - target) < .00025)
    s[value] = s[filter] = target
}

export function updateFine(s, u) {
  const target = +!!u.fine
  // Releasing Shift and travel together must never lengthen the lever
  // stroke while the handle is springing back to neutral.
  if (!u.drive && !u.joystick && s.handle) s.travelFineFilter = s.travelFine
  else advance(s, 'travelFine', 'travelFineFilter', u.drive || u.joystick, target)
  advance(s, 'liftFine', 'liftFineFilter', u.lift, target)
}

// The half-length physical strokes have separate speed and valve maps.
export const strokeScale = blend => 1 - .5 * blend
export const liftScale = blend => blend === 1 ? .23 : 1 - .77 * blend
