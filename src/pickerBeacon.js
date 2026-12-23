// Tractor strobe on the switched supply. A parked fleet truck is keyed off.
// The 2021 OPC30TT side view gives seven bright windows, starting at roughly
// 0.26, 0.98, 1.70, 2.46, 3.14, 3.90 and 4.62 s. Model the visible envelope,
// ignoring isolated dark frames within it. Pause and replay use the sim clock.
export function beaconPowered(s) {
  return !!s.picker && !s.onFoot && s.chargingBay==null && !s.powerLoss &&
    !s.pack?.depleted && !s.operatorInput?.powerLoss
}
export function beaconOutput(s) {
  if (!beaconPowered(s)) return 0
  const phase=((s.clock||0)+.47)%.725
  // Only two changes per cycle in the stationary render cache.
  return phase<.42 ? 1 : 0
}
