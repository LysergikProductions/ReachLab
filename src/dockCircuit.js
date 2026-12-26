// A repeatable cab benchmark. Only the initial alignment changes. Every
// motion after that comes from the live fleet and its normal controls.
import { def, dockTruck, TPS } from './spec.js'

const cues = [
  [2.5, 'Approach dock 07', {drive:.60}],
  [5.5, 'Cross the plate', {drive:.60}],
  [7.5, 'Enter trailer', {drive:.60}],
  [8.75, 'Plug to reverse', {drive:-1}],
  [12.75, 'Back out', {drive:-.64}],
  [16, 'Clear the dock', {drive:-.64}],
  [17, 'Brake', {brake:true}],
]
export const dockReplay = {
  name:'Dock 07',
  seconds:cues.at(-1)[0],
  camera:'Cab',
  config:()=>({...def, truck:'4250', spawn:'dock', dockDoor:7, mass:0, height:.17, snow:false,
    deadman:'immediate', tillerRatio:3.25, battery:dockTruck.battery, carriage:dockTruck.carriage}),
  cueAt:(tick,hz=TPS)=>cues.find(row=>tick < row[0]*hz) || cues.at(-1),
}
