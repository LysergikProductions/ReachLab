import {test} from 'node:test'
import assert from 'node:assert/strict'
import {G, DEG, truck} from '../src/spec.js'
import {stressField} from '../src/strainField.js'
import {strainLoads} from '../src/strainLoads.js'
import {stressColour} from '../src/strain.js'
import {solveBars} from './strain-study/bars.js'

const close=(value,ref,tol=1e-8)=>assert.ok(Math.abs(value-ref)<tol,`${value} vs ${ref}`)
const pose=(kg=2041, shift=0, tilt=0, left=.5, a=.6, b=.6)=>({
  tilt,shift,flex:{left:{force:kg*G*left,at:a},right:{force:kg*G*(1-left),at:b}}})

test('3D fork bars · reduced stress uses signed superposition and tracks complete 27-node brick solves',()=>{
  // Rebuild three pairs of bars at asymmetric, interior and endpoint positions.
  for(const q of [pose(),pose(1170,-.0574,-2,.31,.89,.51),pose(2041,.102)]) {
    const original=JSON.stringify(q)
    const r=stressField(q)
    const bars=solveBars({modes:r.load.modes,shift:q.shift*1000,ec:210,nu:.3})
    for (const [index, name] of ['upper','lower'].entries()) {
      const b=bars[index]
      assert(b.balance.relative<1e-8)
      close(r[name+'Peak'], b.stressMPa, 1)
      close(r[name+'Twist'], (b.twistRangeRad[1]-b.twistRangeRad[0])/DEG, .002)
      for (let j=0;j<33;j++) {
        const local=Math.max(...b.vm.subarray(Math.max(0,j*3-1)*45,(j*3+2)*45))
        close(r[name][j],local,2)
      }
    }
    const guides=bars.flatMap(b=>b.patches.filter(v=>v.kind==='bearing')
      .map(p=>p.name==='Shelf pad'?p.forceN[1]:p.forceN[0]*(p.name==='Captive liner'?-1:1)))
    guides.forEach((n,i)=>close(r.guides[i],n,25))
    assert.equal(JSON.stringify(q),original)
  }
})

test('3D fork bars · side shift mirrors section fields only when both contact resultants are swapped',()=>{
  for(const x of [0,.0002,.022,.032,.102]) {
    const q=pose(1511,x,2,.27,.77,.45)
    const a=stressField(q)
    q.shift=-x
    q.flex={left:q.flex.right,right:q.flex.left}
    const b=stressField(q)
    for(const k of ['upper','lower'])assert.deepEqual(a[k],b[k].reverse())
  }
})
test('3D fork bars · pressure balances torque on the reconstructed 76.2 mm piston',()=>{
  for(const theta of [-3,0,1.75,4]) {
    const a=strainLoads(pose(0,0,theta)), b=strainLoads(pose(1100,0,theta))
    // Effective arm from the derivative of cylinder length at this angle.
    const length=t=>Math.hypot(170-11*Math.cos(t)+476*Math.sin(t),476-11*Math.sin(t)-476*Math.cos(t))
    const t=theta*DEG, delta=.00001
    const lever=(length(t+delta)-length(t-delta))/(2*delta)
    close(b.arm,lever,1e-6)
    const m=(738+603*Math.tan(t))*1100*G
    close((b.tiltMPa-a.tiltMPa)*Math.PI*38.1**2*lever,m,.1)
  }
})
test('3D fork bars · optional fields retain tare and flag loss of guide engagement',()=>{
  assert.equal(truck.forkOffset,.271)
  const a=stressField(pose(0))
  assert(a.upperPeak>0 && a.lowerPeak>0 && a.load.tiltMPa>0)
  assert.equal(a.unseated,false)
  assert.equal(stressField(pose(1100,.102,0,0)).unseated,true)
  const b=stressField(pose())
  assert(b.upperPeak>a.upperPeak)
  assert(stressField(pose(2041,.102)).lowerTwist>20*b.lowerTwist)
  assert.equal(stressColour(0),0x3b77c5)
  assert.equal(stressColour(300),stressColour(450))
})
