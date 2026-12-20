export const scriptLength = 10
export function inputsAt(t) {
  if (t < 0.45) return { brake: true }
  if (t < 5.3) return { drive: -1 }
  if (t < 6.9) return { drive: -1, steer: 0.72 }
  return { brake: true, center: true }
}
export const phase = (t) => (t < 0.45 ? 'Settling' : t < 5.3 ? 'Reverse' : t < 6.9 ? 'Steering' : 'Braking')
