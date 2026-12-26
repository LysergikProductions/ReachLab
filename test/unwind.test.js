import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, TPS, DEG, setPhysicsRate } from '../src/spec.js'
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
function rig(angle,rpm=0,truck="4250") {
  const s=new Sim({truck,assist:false,tillerRatio:3.25})
  s.turnDisc(angle*s.cfg.tillerRatio,angle)
  for (const w of s.wheels) if (w.powered) w.rpm=rpm
  s.speed=s.wheels[3].radius*rpm*Math.PI/30
  s.groundSpeed=Math.abs(s.speed)
  for (let i=0;i<TPS;i++) sampleDriveRpm(s)
  return s
}

for (const hz of [60,120,240]) {
  test('4250 A/D preserves the initial 100 ms, then unwinds faster at '+hz+' TPS',()=>{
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

  test('4250 centre crossing splits the tick at the true crossing time at '+hz+' TPS',()=>{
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

test('4250 reversals and repeated inward taps start without carrying the previous boost',()=>{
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
  const s=rig(0,0,"7500")
  s.turnDisc(-8*Math.PI)
  s.turnDisc((s.spec.steerLimit+.9)*s.cfg.tillerRatio)
  near(s.steer,.9)
  assert.ok(s.discAngle<0)
  const start=s.discAngle
  for (let i=0;i<.5*TPS;i++) s.steering({keySteer:true,steer:-1})
  // A 100 ms tap, 350 ms ramp, then 50 ms on the return plateau.
  near(s.steer,.9-1.6*(.008+.35*.69+.05*1.3))
  near(s.discAngle-start,(s.steer-.9)*s.cfg.tillerRatio)
})

test('USB, scripted steering, mouse disc, F and auto-centre retain their inward response',()=>{
  setPhysicsRate(60)
  for (const input of [{usb:true,steer:-1},{steer:-.4}]) {
    const s=rig(1.4,200,"7500")
    for (let i=0;i<.6*TPS;i++) s.steering(input)
    near(s.steer,1.4-1.6*.6)
  }
  for (const assist of [true,false]) {
    const s=rig(.4,-200,"7500")
    s.steering({encoder:[-.1*s.cfg.tillerRatio]})
    near(s.steer,.3)
    s.cfg.assist=assist
    s.steering({center:!assist})
    near(s.steer,.3-2.6*DT)
    for (let i=0;i<TPS;i++) s.steering({})
    near(s.steer,0)
  }
})

for (const truck of ['7500','5500']) for (const hz of [60,120,240]) {
  test(truck+' carries a continuous lock-to-lock sweep through centre at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const sign of [-1,1]) for (const fine of [false,true]) {
      const s=rig(-sign*1.52,-sign*100,truck)
      const rate=(fine ? .35 : 1)*(truck==='7500' ? .64+.96/(1+(s.groundSpeed/2.5)**2) : 1)
      const u={keySteer:true,steer:sign,fine}
      // Both ramps have mean gain (.08 + 1.3) / 2 after the tap interval.
      const peakTime=truck==='7500' ? .45 : .55
      const toBand=peakTime+(1.52-14*DEG-rate*(.008+(peakTime-.1)*.69))/(rate*1.30)
      // Full lock retains the old centre speed through the first degree.
      const floor=.08+.92*smooth(1/3)
      const firstDegree=DEG/(rate*floor)
      const crossing=toBand + (14*DEG)/((1.3-floor)*rate)*Math.log(1.30/floor)
      let lastSpeed=Infinity, seen=0
      for(let i=1;i<=Math.ceil((crossing+1.05)*hz);i++){
        const angle=s.steer, t=i/hz
        s.steering(u)
        const speed=sign*(s.steer-angle)/DT
        assert.ok(speed>0,'steering should keep moving')
        if(t>=peakTime+DT && t<toBand) near(speed,1.3*rate)
        if(t>toBand+DT && t<crossing){
          assert.ok(speed<lastSpeed)
          lastSpeed=speed
          seen++
        }
        if(t>crossing){
          const age=t-crossing
          const span=Math.min(.2,Math.max(0,age-firstDegree))
          const gain=u=>floor+(1-floor)*smooth(u/.2)
          const rise=span*(gain(0)+4*gain(span/2)+gain(span))/6
          const after=Math.max(0,age-firstDegree-.2)
          near(sign*s.steer,rate*(floor*Math.min(firstDegree,age)+rise+after))
          near(s.steerExit,span)
          if(age>firstDegree+.2+DT) near(speed,rate)
        }
        near(s.discAngle,s.steer*s.cfg.tillerRatio)
      }
      assert.ok(seen>4 && lastSpeed>=floor*rate && lastSpeed<.40*rate)
    }
  })
}

test('7500 return reaches full rate in 450 ms, with a fresh ramp on a key reversal',()=>{
  for(const hz of [60,120,240]) for(const sign of [-1,1]) {
    setPhysicsRate(hz)
    const s=rig(-sign*1.52,0,'7500')
    const u={keySteer:true,steer:sign}
    for(let i=1;i<=hz/2;i++){
      const before=s.steer
      s.steering(u)
      const time=i/hz
      // Independently integrate the cubic between tap and peak.
      const span=Math.min(.35,Math.max(0,time-.1))
      const gain=t=>.08+1.22*smooth(t/.35)
      const area=.08*Math.min(time,.1)+span*(gain(0)+4*gain(span/2)+gain(span))/6
      near(sign*s.steer,-1.52+1.6*(area+1.30*Math.max(0,time-.45)))
      if(time>.45) near(sign*(s.steer-before)/DT,1.6*1.3)
    }
    s.steering({...u,steer:-sign})
    near(Math.abs(s.steerHold),DT)
    const before=s.steer
    s.steering({...u,steer:-sign})
    near(sign*(before-s.steer)/DT,1.6*.08)
  }
})

test('A short correction ending exactly at zero on a tick boundary retains the tap response',()=>{
  for (const hz of [60,120,240]) for (const truck of ['7500','5500']) {
    setPhysicsRate(hz)
    const slope=1.22/(14*DEG)
    for (const sign of [-1,1]) {
      const s=rig(-sign*.08/slope*Math.expm1(1.6*slope*DT),0,truck)
      const u={keySteer:true,steer:sign}
      s.steerHold=sign
      s.steering(u)
      near(s.steer,0)
      assert.ok(sign*s.steerHold>0)
      near(s.steerCarry,.08)
      near(s.steerExit,0)
      s.steering(u)
      near(s.steer,sign*.08*1.6*DT)
    }
  }
})

test('Through-centre speed builds progressively with the uninterrupted sweep and resets on release',()=>{
  for (const truck of ['7500','5500']) for (const hz of [60,120,240]) {
    setPhysicsRate(hz)
    let prior=0
    for (const degrees of [10,14,35,43,50,60,87]) {
      const s=rig(-degrees*DEG,0,truck)
      const key={steer:1,keySteer:true}
      let delta
      for (let i=0;i<3*hz && s.steer<0;i++) {
        const start=s.steer
        s.steering(key)
        delta=(s.steer-start)/DT
      }
      assert.ok(s.steer>=0)
      const credit=.40*smooth((degrees-14)/46)
      near(s.steerCarry,.08+.92*smooth((credit-.1)/.9))
      near(s.steerExit,0)
      if (degrees<=14) assert.ok(delta<.09*1.6)
      if (degrees>14 && degrees<=60) assert.ok(delta>prior)
      prior=delta
      const atRelease=s.steer
      s.steering({})
      near(s.steer,atRelease)
      near(s.steerHold,0)
      near(s.steerCarry,0)
      s.steering(key)
      near(s.steer-atRelease,.08*1.6*DT)
    }
  }
})

test('Releasing just before straight cancels the sweep, even for a same-tick re-press',()=>{
  for (const truck of ['7500','5500']) for (const dir of [-1,1]) {
    setPhysicsRate(120)
    const s=rig(-dir*1.52,100,truck)
    const cmd={keySteer:true,steer:dir}
    for (let i=0;i<3*TPS && -dir*s.steer>2*DEG;i++) s.steering(cmd)
    const start=s.steer
    const rate=truck==='7500' ? .64+.96/(1+(s.groundSpeed/2.5)**2) : 1
    near(s.steerCarry,.08+.92*smooth(1/3))
    s.steering({keyParts:[{steer:0,dt:0},{steer:dir,dt:DT}]})
    near(s.steerCarry,.08)
    near(s.steerExit,0)
    near((s.steer-start)*dir,.08*rate*DT)
    near(s.steerHold,dir*DT)
  }
})

test('A short correction keeps a one-degree catch and resumes quickly only while held',()=>{
  for (const hz of [60,120,240]) for (const truck of ['7500','5500']) for (const sign of [-1,1]) {
    setPhysicsRate(hz)
    const s=rig(-sign*10*DEG,0,truck)
    const key={keySteer:true,steer:sign}
    for(let i=0;i<hz && sign*s.steer<0;i++) s.steering(key)
    const start=sign*s.steer
    assert.ok(start>=0 && start<DEG)
    const untilRise=(DEG-start)/(.08*1.6)
    for(let i=1;i<=Math.floor((untilRise+.10)*hz);i++) {
      s.steering(key)
      const time=i/hz
      const t=Math.max(0,time-untilRise)
      const gain=u=>.08+.92*smooth(u/.2)
      const rise=t*(gain(0)+4*gain(t/2)+gain(t))/6
      near(sign*s.steer,start+1.6*(.08*Math.min(time,untilRise)+rise))
      near(s.steerExit,t)
    }
    const before=s.steer
    s.steering({keyParts:[{steer:0,dt:0},{steer:sign,dt:DT}]})
    near(s.steerCarry,0)
    near(s.steerExit,0)
    near(sign*(s.steer-before),.08*1.6*DT)
  }
})
