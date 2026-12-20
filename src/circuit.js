// Inputs expressed in simulated seconds. Boundaries land exactly on all clocks.
// Always use tick / hz as the time source. No controller reads the outcome.
import { resetDriveRpm } from './steeringRate.js'
import { Sim } from './physics.js'
import { def, TPS, setPhysicsRate } from './spec.js'
export const circuitName = 'Pallet 01'
export const circuitSeconds = 12
export function circuitConfig() {
  return {...def, spawn:'pick', height:.092, mass:1100, kind:'cartons',
    assist:false, charge:50, coast:'medium', deadman:'immediate'}
}
const cues = [
  [1.75, 'Enter pockets', {drive:1, fine:true}],
  [2.50, 'Brake', {brake:true}],
  [3.50, 'Take weight', {lift:1}],
  [4.25, 'Reach out', {extend:1, lift:1, tilt:1}],
  [5.00, 'Side shift', {extend:1, lift:1, side:1}],
  [5.75, 'Centre load', {extend:1, lift:1, side:-1}],
  [6.25, 'Extend', {extend:1, lift:1}],
  [7.50, 'Transfer mast', {lift:1}],
  [8.25, 'Tilt down', {extend:-1, tilt:-1}],
  [9.50, 'Retract', {extend:-1, lift:-1}],
  [10.50, 'Reverse', {drive:-.72, extend:-1, lift:-1}],
  [11.25, 'Steer', {drive:-.72, steer:.4, lift:-1}],
  [12, 'Brake', {brake:true, center:true}],
]
export const cueAt = (tick,hz=TPS) => cues.find(row=>tick < row[0]*hz) || cues.at(-1)
export function settleStart(s) {
  for(let i=0; i < TPS/20; i++) s.step()
  s.clock=0
  resetDriveRpm(s)
  s.events=[]
  s.minMargin=s.line?.margin ?? 1
  s.firstLift=null
  s.lastImpact=-1
}
export function finishCircuit(s) {
  const result = {
    x:s.o.x, z:s.o.z, lift:s.h, tilt:s.tilt, reach:s.reach, shift:s.shift,
    yaw:s.yaw(), peakLean:s.peak, mass:s.load?.mass??s.pickup?.mass??0,
    support:s.pickup?.state || (s.load?'carried':'none'),
    stageChanges:s.mastHits, usedWh:s.pack.usedWh, tip:s.tip,
  }
  for(const v of Object.values(result)) if(typeof v==='number'&&!Number.isFinite(v))
    throw new Error('Invalid state at '+TPS+' TPS')
  return result
}
export function runCircuit(hz, inspect) {
  setPhysicsRate(hz)
  const s=new Sim(circuitConfig())
  settleStart(s)
  const n=hz*circuitSeconds
  let cue=0
  const t=performance.now()
  for(let i=0; i<n; ++i){
    if(i>=cues[cue][0]*hz) ++cue
    s.step(cues[cue][2])
    if(inspect) inspect(s,i+1)
  }
  const ms=performance.now()-t
  return {hz,ticks:n,ms,msPerSecond:ms/circuitSeconds,msPerTick:ms/n,
    realtime:circuitSeconds*1000/ms, state:finishCircuit(s)}
}
export function median(xs){
  const a=xs.slice().sort((a,b)=>a-b)
  return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2
}
export const cycles = [[60,120,240],[120,240,60],[240,60,120],[240,120,60],[60,240,120],[120,60,240]]
export function summary(runs) {
  return [60,120,240].map(hz=>{
    const a=runs.filter(r=>r.hz===hz)
    const ms=median(a.map(r=>r.ms))
    return {hz,n:a.length,ms,msPerSecond:ms/circuitSeconds,
      msPerTick:ms/(circuitSeconds*hz),realtime:circuitSeconds*1000/ms,
      min:Math.min(...a.map(r=>r.ms)),max:Math.max(...a.map(r=>r.ms)),state:a[0].state}
  })
}
