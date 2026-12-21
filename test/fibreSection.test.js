import test from 'node:test'
import assert from 'node:assert/strict'
import { compliance, dockCompliance } from '../src/flex.js'
import { heelStress, updatePlastic } from '../src/plastic.js'

const L = 1.067, E = 210e9, fy = 825e6
const near = (a,b,tol) => assert.ok(Math.abs(a-b) <= tol, `${a} vs ${b} ± ${tol}`)
function cycle(blade, down, lateral=0, u=L, hz=120) {
  const load = [{x:lateral, y:-down, z:0, u, dx:0, dy:0}]
  for(let i=0;i<2*hz;i++) updatePlastic(blade,load,1/hz)
  const p = blade.plastic
  assert.ok(!p.flowing && !p.limited)
  for(let i=0;i<hz;i++) updatePlastic(blade,[],1/hz)
  assert.ok(!p.pending && !p.flowing)
  return p
}

test('CarriageLab 02.1 fine Q9 heel sample H under half the 1,100 kg load', () => {
  // continuum/results.json. The pressure patch is centred 600 mm from the shank.
  const F = 550*9.80665
  near(heelStress(0,F,.6*F),122.33668789,5e-6)
  const blade = {dock:false}
  const patch = [.575,.625].map(u=>({x:0,y:-F/2,z:0,dx:0,dy:0,u}))
  for(let i=0;i<60;i++) updatePlastic(blade,patch,1/120)
  near(blade.plastic.heelMPa,122.33668789,5e-6)
  assert.equal(blade.plastic.version,0)
})

// Independent continuous rectangular section. Integrating a bilinear stress law
// through the depth gives M/My = b k + (1-b)(3 - 1/k²)/2 past first yield,
// k = curvature / first-yield curvature. Unloading removes M/EI. The regular
// beam omits the local heel correction, which is checked separately above.
function benchmark(gauge, from) {
  const ds = L/9600, b = .01
  let elastic = 0, residual = 0, outside = 0
  for(let j=0;j<9600;j++) {
    const u = (j+.5)*ds, arm = L-u
    const h = .010+(gauge-.010)*Math.min(1,arm/.4)
    const w = arm>=.03 ? .102 : .042+2*Math.sqrt(.03**2-(.03-arm)**2)
    const m = 30000*arm*6/(fy*w*h*h)
    const weight = 2*fy/(E*h)*arm*ds
    elastic += weight*m
    if(m<=1) continue
    let lo=1, hi=m/b
    for(let n=0;n<42;n++) {
      const k=(lo+hi)/2
      if(b*k+(1-b)*(3-1/(k*k))/2<m) lo=k
      else hi=k
    }
    residual += weight*(lo-m)
    if(u>=from) outside += weight*(lo-m)
  }
  return {elastic,residual,outside}
}

for(const dock of [true,false]) {
  test((dock?'4250':'7500')+' · 30 kN tip load agrees with the continuous bilinear beam away from the heel', () => {
    const h = dock ? .0381 : .044
    const p = cycle({dock},30000)
    const ds = L/p.zones.length, from = Math.round(.020/ds)*ds
    const ref = benchmark(h,from)
    near(30000*(dock?dockCompliance:compliance)(L,L),ref.elastic,1e-8)
    near(1000*ref.residual,dock?81.6223:.6090,.0001)
    // Extract the same first moment of residual curvature outside the heel.
    // For this load all yielded sections are upstream of the taper.
    let outside = 0
    p.zones.forEach((z,j) => {
      const u = (j+.5)*ds
      if(!z || u<from) return
      assert.ok(u < L-.4)
      outside += z.y*1e6/E*Math.sqrt(12)/h*(L-u)*ds
    })
    near(outside,ref.outside,.025*ref.outside)
    // Include the short S0 heel zone and finite rotation of the centreline.
    // The thinner arm develops a much larger bend, so bound its error relatively.
    near(p.tipY,ref.residual,dock ? .022*ref.residual : .00042)
    near(p.tipX,0,1e-12)
    for(const hz of [60,240]) near(cycle({dock},30000,0,L,hz).tipY,p.tipY,2e-8)
  })
}

test('Elastic cycling, identical overloads and a small reversal leave no extra set', () => {
  const blade = {dock:true}
  for(const f of [30000,-30000,30000]) assert.equal(cycle(blade,f,0,.42).version,0)
  const p = cycle(blade,28500)
  const set = p.Y.slice()
  assert.ok(p.tipY>.025 && p.tipY<.035)
  for(const f of [28500,8000,-1500,28500]) {
    cycle(blade,f)
    p.Y.forEach((value,i)=>near(value,set[i],1e-9))
  }
  cycle(blade,-28500)
  near(p.tipY,-set.at(-1),1e-6)
})

test('Two elastic bending components together yield a corner and mirror under lateral reversal', () => {
  for(const [y,x] of [[12000,0],[0,30000]]) assert.equal(cycle({dock:true},y,x).version,0)
  const a = cycle({dock:true},12000,30000), b = cycle({dock:true},12000,-30000)
  assert.ok(a.tipX>.00003 && a.tipY>.00009)
  near(a.tipX,-b.tipX,1e-10)
  near(a.tipY,b.tipY,1e-10)
})
