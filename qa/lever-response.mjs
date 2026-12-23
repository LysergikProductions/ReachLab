// Feed the actual mouse mapping and calibrated Gamepad adapter synthetic
// lever positions. Compare opposing force limits on the same moving truck.
import assert from 'node:assert/strict'
import { branch } from '../src/forecast.js'
import { Sim } from '../src/physics.js'
import { TPS, travelSign } from '../src/spec.js'
import { mouseDemand, travelInput } from '../src/travel.js'
import { profile, readUSB } from '../src/usb.js'

const pad = {id:'Travel test', index:0, axes:[0,0], buttons:[]}
const settings = profile(pad)
settings.marks = [[-.72,.08,.91],[-1,0,1]]
function input(s,usb,pos) {
  const y = .08 + pos * (pos<0 ? .80 : .83)
  pad.axes[0] = y
  const mouse = {on:!usb,pos,command:mouseDemand(pos)}
  return travelInput(s,0,mouse,usb ? readUSB([pad],settings) : null)
}
const force = s => s.wheels.filter(w=>w.powered).reduce((sum,w)=>sum+w.maxP*TPS,0)
console.log('truck input direction | coast N | opposing lever fraction 0.10 0.25 0.50 0.75 1.00 (N)')
for (const truck of ['7500','4250','5500']) for(const sign of [1,-1]) {
  const s = new Sim({truck,spawn:'open',mass:0,coast:'medium'})
  for (let i=0;i<2*TPS;i++) s.step({drive:sign * travelSign(s) * .6})
  const n = branch(s)
  n.step()
  for (const usb of [false,true]) {
    const low = branch(s)
    low.step(input(low,usb,sign*.25))
    assert.equal(low.speed,n.speed)
    const samples = [force(n)]
    for(const pos of [.10,.25,.5,.75,1]){
      const r = branch(s)
      const u = input(r,usb,-pos*sign)
      r.step(u)
      assert.ok(r.pack.plugActive && !r.pack.plugAuto)
      assert.ok(force(r)>samples.at(-1))
      assert.ok(Math.abs(force(r) - force(n) - Math.abs(u.drive)*(10300-force(n)))<1e-6)
      samples.push(force(r))
    }
    assert.equal(Math.round(samples.at(-1)),10300)
    console.log(truck,usb?'USB':'mouse',sign>0?'forward':'reverse',...samples.map(Math.round))
  }
}
