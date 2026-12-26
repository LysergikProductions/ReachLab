import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DEG, TPS, setPhysicsRate } from '../src/spec.js'
import { baseRate } from '../src/steeringRate.js'
import { advanceSweep, sweepGain } from '../src/reachSweep.js'

const rate = angle=>baseRate*sweepGain(angle*DEG)/DEG
const near = (a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b)

test('7500 · one point at 35°/s and two different smooth shoulders',()=>{
  near(rate(0),35)
  for (const [x,incoming,outgoing] of [[1,65,54],[3,90,69],[5,104,78],[7,112,85],[10,118,89.5],[14,119.2,91.5]]) {
    near(rate(-x),incoming,1)
    near(rate(x),outgoing,1)
  }
  for(const [angle,peak] of [[-14,1.3],[18,1]]) {
    const top=baseRate*peak/DEG, dir=Math.sign(angle)
    near(rate(angle),top)
    near(rate(angle+dir*20),top)
    const h=.01
    const a=rate(angle-dir*h), b=rate(angle-dir*2*h)
    near((top-a)/h,0,.00001)
    near((top-2*a+b)/(h*h),0,.003)
    let prev=35
    for(let i=1;i<=1000;i++) {
      const v=rate(angle*i/1000)
      assert.ok(v>=prev && v<=top+1e-10)
      prev=v
    }
  }
})

test('7500 · a split tick integrates both sides of straight with the same result',()=>{
  for (const deg of [-20,-14,-8,-1,-.25,-.01,0,1,17.95]) {
    const x=deg*DEG, step=1.6/60
    const whole=advanceSweep(x,step)
    let split=x
    for(const part of [.12,.37,.31,.20])split=advanceSweep(split,part*step)
    near(split,whole,1e-12)
    // Independent midpoint quadrature checks the time, including the apex.
    const dx=(whole-x)/2000
    let integral=0
    for(let i=0;i<2000;i++)integral+=dx/sweepGain(x+(i+.5)*dx)
    near(integral,step,2e-7)
  }
})

test('7500 · identical held sweeps at every shared tick, both directions and with Shift',t=>{
  const old=TPS
  t.after(()=>setPhysicsRate(old))
  for(const fine of [false,true])for (const kmh of [0,8]) {
    let ref
    for (const hz of [60,120,240])for (const direction of [-1,1]) {
      setPhysicsRate(hz)
      const s=new Sim({truck:'7500',assist:false})
      s.groundSpeed=kmh/3.6
      s.steer=-direction*s.spec.steerLimit
      s.discAngle=s.steer*s.cfg.tillerRatio
      const samples=[]
      for(let i=1; i<=hz*10; i++) {
        s.steering({keySteer:true,steer:direction,fine})
        if(i%(hz/60)===0)samples.push(direction*s.steer)
      }
      near(samples.at(-1),s.spec.steerLimit)
      if(ref) samples.forEach((angle,i)=>near(angle,ref[i],1e-10))
      ref=samples
    }
  }
})
