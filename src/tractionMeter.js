// 7500 motor-current estimates. See REFERENCE.md for the two calibration
// points from Raymond 1112860E, Test A11, and the limits of this analogy.
// Keep the signed torque channel separate from the magnitude at the motor
// and from DC-link power. Neither sensor reads contact forces.
export const reachNPerAmp = 30
export const reachMotorAmps = forceN => forceN / reachNPerAmp

// Simple AC current-vector approximation. With a 78 A field component,
// ~500 N of steady road effort gives 80 A. A 7.9 kN plug gives 274.65 A.
// At rest with no traction request the motor can be de-energised. No
// motor-specific flux map or switching waveform is available.
export function reachPhaseAmps(w) {
  if (w.brakeMode === 'locked') return 0
  const iq = reachMotorAmps(w.driveForce)
  const field = w.brakeMode === 'neutral' ? 0 : 78
  return Math.hypot(iq, field)
}
