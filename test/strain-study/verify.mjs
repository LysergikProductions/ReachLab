// Compare the compact run-time field with independent full-field solves.
// Cases are off the training grid and use independent blade pressures.
import assert from 'node:assert/strict'
import {solveBars as solveReach} from './bars.js'
import {solveDockBars} from './dock-bars.js'
import {dockStress} from '../../src/dockStress.js'
const dock=process.argv.includes('--4250')
const solveBars=dock?solveDockBars:solveReach
import {stressField as reachField} from '../../src/strainField.js'
const stressField=dock?q=>dockStress(q):reachField
import {DEG,G} from '../../src/spec.js'
let seed=741389
function random() {
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  return seed/4294967296
}
const rows=[]
for (let i=0;i<60;++i) {
 const shift= i<3 ? [0,.0508,.102][i] : (random()-.5)*.204
 const tilt=i<3?0:random()*(dock?8:7)-3
 const weight=i<3?(dock?1814:2041)*G:random()*31000
 const split=i<3?.5:random()
 const left={force:weight*split, at:i<3?(dock?.61:.6):random()*1.02+.03}
 const right={force:weight*(1-split), at:i<3?(dock?.61:.6):random()*1.02+.03}
 const field=stressField({tilt,shift,flex:{left,right}},i%2&&i>2?399:363)
 const direct=solveBars({shift:shift*1000,modes:field.load.modes,ec:210,nu:.3})
 for (let b=0;b<2;b++){
  const name=b?'lower':'upper', bar=direct[b]
  const angle=(bar.twistRangeRad[1]-bar.twistRangeRad[0])/DEG
  const twistError=Math.abs(angle-field[name+'Twist'])
  const peakError=Math.abs(bar.stressMPa-field[name+'Peak'])
  const relative=100*peakError/bar.stressMPa
  let bandError=0
  for (let j=0;j<33;j++){
    const actual=Math.max(...bar.vm.subarray(Math.max(0,j*3-1)*45,(j*3+2)*45))
    bandError=Math.max(bandError,Math.abs(actual-field[name][j]))
  }
  let row={i,name,shift,tilt,weight,split,peak:bar.stressMPa,twist:angle,relative,peakError,twistError,bandError}
  rows.push(row)
  if(i<3)console.log(row)
  assert(bar.balance.relative<1e-8)
 }
}
console.log('Results,',rows.length,'bar cases')
for(const attr of ['peakError','relative','twistError','bandError']){
 rows.sort((a,b)=>a[attr]-b[attr])
 console.log(attr,'median',rows[60][attr],'95th',rows[113][attr],'max',rows[119][attr],'case',rows[119].i,rows[119].name)
}
