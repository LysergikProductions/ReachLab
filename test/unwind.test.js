import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, TPS, setPhysicsRate } from '../src/spec.js'
import { SteeringKeys } from '../src/steeringKeys.js'
import { sampleDriveRpm } from '../src/steeringRate.js'

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b)
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x)
function speed(t,inward) {
  const ordinary=.12+.88*smooth(t/.55)
  return ordinary+(inward ? .30*smooth((t-.10)/.45) : 0)
}
// Independent reference. Simpson's rule is exact on each cubic span.
function distance(start,end,inward) {
  let total=0
  for (const boundary of [.10,.55,end]) {
    const stop=Math.min(boundary,end)
    if (stop<=start) continue
    total+=(stop-start)*(speed(start,inward)+4*speed((start+stop)/2,inward)+speed(stop,inward))/6
    start=stop
  }
  return total
}
function rig(angle,rpm=0) {
  const s=new Sim({assist:false,tillerRatio:3.25})
  s.turnDisc(angle*s.cfg.tillerRatio,angle)
  s.wheels[3].rpm=rpm
  s.speed=s.wheels[3].radius*rpm*Math.PI/30
  for (let i=0;i<TPS;i++) sampleDriveRpm(s)
  return s
}

for (const hz of [60,120,240]) {
  test('A/D preserves the initial 100 ms, then unwinds faster at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const sign of [-1,1]) for (const rpm of [-100,100]) {
      // At either sign of 100 rpm the regular steering plateau is 1 rad/s.
      const inward=rig(-sign*.9,rpm), outward=rig(sign*.4,rpm)
      const input={keySteer:true,steer:sign}
      for (let n=1;n<=Math.round(.6*hz);n++) {
        const before=inward.steer
        inward.steering(input)
        outward.steering(input)
        const t=n/hz
        near(sign*inward.steer,-.9+distance(0,t,true))
        near(sign*outward.steer,.4+distance(0,t,false))
        if (t<=.1) near(sign*(outward.steer-inward.steer),1.3)
        if (t>.55) near((inward.steer-before)/DT,sign*1.3)
      }
    }
  })

  test('A centre crossing splits the tick at the true crossing time at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const start of [.30,.55,.70]) for (const sign of [-1,1]) for (const fine of [false,true]) {
      const rate=.64*(fine ? .35 : 1) // 200 rpm
      const crossing=start+.375*DT
      const s=rig(-sign*rate*distance(0,crossing,true),-200)
      const input={keySteer:true,steer:sign,fine}
      for (let i=0;i<Math.round(start*hz);i++) s.steering(input)
      near(s.steer,-sign*rate*distance(start,crossing,true))
      s.steering(input)
      near(s.steer,sign*rate*distance(crossing,start+DT,false))
      near(s.discAngle,s.steer*s.cfg.tillerRatio)
      s.steering(input)
      near(s.steer,sign*rate*distance(crossing,start+2*DT,false))
    }
  })
}

test('Reversals and repeated inward taps start without carrying the previous boost',()=>{
  setPhysicsRate(120)
  const s=rig(.25)
  const k=new SteeringKeys()
  k.change(0,1,false)
  k.change(.602,-1,false)
  k.change(.692,0,false)
  k.change(.694,-1,false)
  k.change(.794,0,false)
  for (let i=0;i<TPS;i++) s.steering(k.sample({},i/TPS,DT))
  near(s.steer,.25+1.6*(distance(0,.602,false)-distance(0,.09,false)-distance(0,.1,false)))
  near(s.steerHold,0)
})

test('Unwinding from lock follows the axle angle even after the disc has made extra turns',()=>{
  setPhysicsRate(240)
  const s=rig(0)
  s.turnDisc(-8*Math.PI)
  s.turnDisc((s.spec.steerLimit+.9)*s.cfg.tillerRatio)
  near(s.steer,.9)
  assert.ok(s.discAngle<0)
  const start=s.discAngle
  for (let i=0;i<.6*TPS;i++) s.steering({keySteer:true,steer:-1})
  near(s.steer,.9-1.6*distance(0,.6,true))
  near(s.discAngle-start,(s.steer-.9)*s.cfg.tillerRatio)
})

test('USB, scripted steering, mouse disc, F and auto-centre retain their inward response',()=>{
  setPhysicsRate(60)
  for (const input of [{usb:true,steer:-1},{steer:-.4}]) {
    const s=rig(1.4,200)
    for (let i=0;i<.6*TPS;i++) s.steering(input)
    near(s.steer,1.4-1.6*.6)
  }
  for (const assist of [true,false]) {
    const s=rig(.4,-200)
    s.steering({encoder:[-.1*s.cfg.tillerRatio]})
    near(s.steer,.3)
    s.cfg.assist=assist
    s.steering({center:!assist})
    near(s.steer,.3-2.6*DT)
    for (let i=0;i<TPS;i++) s.steering({})
    near(s.steer,0)
  }
})
