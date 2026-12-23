// Tractor strobe on the switched supply. A parked fleet truck is keyed off.
export function beaconPowered(s) {
  return !!s.picker && !s.onFoot && s.chargingBay==null && !s.powerLoss &&
    !s.pack?.depleted && !s.operatorInput?.powerLoss
}
export function beaconOutput(s) {
  if (!beaconPowered(s)) return 0
  // The first pair starts at 255 ms. Keep the lens and bloom in sync with
  // pause and replay by deriving both flashes from simulation time.
  const phaseMs=((s.clock||0)*1000+470)%725
  return phaseMs<135 || (phaseMs>=200 && phaseMs<420) ? 1 : 0
}
