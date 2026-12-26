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

for (const hz of [60,120,240]) {
  test('7500 crosses straight in one continuous sweep at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const sign of [-1,1]) for (const fine of [false,true]) {
      const s=rig(-sign*1.52,-sign*100,'7500')
      const rate=(fine ? .35 : 1)*(.64+.96/(1+(s.groundSpeed/2.5)**2))
      const u={keySteer:true,steer:sign,fine}
      let crossed=0, lowest=Infinity
      for(let i=1;i<=10*hz;i++){
        const before=sign*s.steer
        s.steering(u)
        const after=sign*s.steer
        assert.ok(after>before, 'a held key should never pause at centre')
        near(s.discAngle,s.steer*s.cfg.tillerRatio)
        if(before<0 && after>=0) crossed++
        if(after<0) assert.equal(s.steerCross,null)
        else near(s.steerCross,Math.min(1,after/(18*DEG)))
        if(after===s.spec.steerLimit) break
        const speed=(after-before)/DT
        if(i/hz>=.45+DT && after<=-14*DEG) near(speed,1.3*rate)
        if(before>=18*DEG) near(speed,rate)
        if(before>=-14*DEG && after<=18*DEG)
          lowest=Math.min(lowest,speed*1.6/(rate*DEG))
      }
      // Finite ticks sample an average around the point minimum.
      assert.ok(lowest>=35-1e-5 && lowest<52, String(lowest))
      assert.equal(crossed,1)
      near(sign*s.steer,s.spec.steerLimit)
    }
  })

  test('5500 catches straight and resumes a held lock-to-lock sweep at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const sign of [-1,1]) for (const fine of [false,true]) {
      const s=rig(-sign*1.52,-sign*100,'5500')
      const rate=fine ? .35 : 1
      const u={keySteer:true,steer:sign,fine}
      // Both ramps have mean gain (.08 + 1.3) / 2 after the tap interval.
      const peakTime=.55
      const toBand=peakTime+(1.52-6*DEG-rate*(.008+(peakTime-.1)*.69))/(rate*1.30)
      // Constant angular deceleration from 130% to 8% across the last 6°.
      const braking=6*DEG/(.69*rate)
      const crossing=toBand+braking
      const blend=smooth(s.groundSpeed*3.6/12)
      const pause=.040+.020*blend
      const ramp=.100+.060*blend
      let caught=0
      for(let i=1;i<=Math.ceil((crossing+pause+ramp+.10)*hz);i++){
        const angle=s.steer, t=i/hz
        s.steering(u)
        const speed=sign*(s.steer-angle)/DT
        assert.ok(speed>0 || (angle===0 && s.steer===0))
        if(t>=peakTime+DT && t<toBand) near(speed,1.3*rate)
        if(t>=toBand && t<crossing){
          const elapsed=t-toBand
          const mean=1.30-.5*1.22*elapsed/braking
          near(sign*s.steer,-6*DEG+rate*elapsed*mean)
        }
        if(t>=crossing && t<crossing+pause){
          assert.equal(s.steer,0)
          near(s.steerCross,-1+(t-crossing)/pause)
          caught++
        }
        if(t>=crossing+pause){
          const age=t-crossing-pause
          const span=Math.min(ramp,age)
          const rise=span*(4*smooth(span/(2*ramp))+smooth(span/ramp))/6
          near(sign*s.steer,rate*(rise+age-span))
          near(s.steerCross,span/ramp)
          if(age>ramp+DT) near(speed,rate)
        }
        near(s.discAngle,s.steer*s.cfg.tillerRatio)
      }
      assert.ok(caught>=Math.floor(pause*hz))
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

test('7500 continues immediately when a held sweep starts a tick exactly at straight',()=>{
  for (const hz of [60,120,240]) for(const sign of [-1,1]) {
    setPhysicsRate(hz)
    const s=rig(0,0,'7500')
    s.steerHold=sign*.45
    s.steerCross=0
    s.steering({keySteer:true,steer:sign})
    assert.ok(sign*s.steer>35*DEG*DT && sign*s.steer<1.6*DT)
    near(s.steerCross,sign*s.steer/(18*DEG))
    near(s.discAngle,s.steer*s.cfg.tillerRatio)
  }
})

test('5500 reaching straight exactly at a tick boundary catches there',()=>{
  for (const hz of [60,120,240]) for(const sign of [-1,1]) {
    setPhysicsRate(hz)
    // Reverse the constant-deceleration trajectory for exactly one tick.
    const decel=1.6**2 * (1.3**2-.08**2)/(12*DEG)
    const s=rig(-sign*(1.6*.08*DT+.5*decel*DT**2),0,'5500')
    const u={keySteer:true,steer:sign}
    s.steerHold=sign
    s.steering(u)
    assert.equal(s.steer,0)
    near(s.steerCross,-1)
    s.steering(u)
    assert.equal(s.steer,0)
    near(s.steerCross,-1+DT/.040)
  }
})

test('A short inward tap stops at straight and a new key press starts at tap rate',()=>{
  for (const hz of [60,120,240]) for (const truck of ['7500','5500']) for(const sign of [-1,1]){
    setPhysicsRate(hz)
    const s=rig(-sign*.01*DEG,0,truck)
    for(let i=0;i<hz*.1;i++) s.steering({keySteer:true,steer:sign})
    near(s.steer,0)
    s.steering({})
    assert.equal(s.steerCross,null)
    near(s.steerHold,0)
    near(s.steer,0)
    s.steering({keySteer:true,steer:sign})
    near(s.steer,sign*.08*1.6*DT)
  }
})

test('5500 catch length and recovery use travel speed, regardless of wheel rpm',()=>{
  for(const direction of [1,-1]) for(const sign of [1,-1]){
    for(const [kmh,pause,ramp] of [[0,.04,.10],[6,.05,.13],[12,.06,.16],[15,.06,.16]]){
      const s=rig(-sign*10*DEG,0,'5500')
      s.speed=direction*kmh/3.6
      s.groundSpeed=Math.abs(s.speed)
      const rate=1.6
      // Use the same held input across all boundaries, with fractional steps.
      for(let i=0;i<250 && s.steer!==0;i++) s.steerFor(sign,.005,true,false)
      assert.equal(s.steer,0)
      assert.ok(s.steerCross<0)
      s.steerFor(sign,-s.steerCross*pause,true,false)
      near(s.steer,0)
      near(s.steerCross,0)
      s.steerFor(sign,ramp/2,true,false)
      near(s.steerCross,.5)
      near(sign*s.steer,rate*ramp*.09375)
      s.steerFor(sign,ramp/2+.005,true,false)
      near(s.steerCross,1)
      near(sign*s.steer,rate*(ramp/2+.005))
    }
  }
})

test('Releasing or reversing around centre clears the held command',()=>{
  for (const truck of ['7500','5500']) for(const sign of [-1,1]) for (const age of [0,.08]){
    for(const next of [sign,-sign]){
      setPhysicsRate(120)
      const s=rig(-sign*10*DEG,0,truck)
      const key={keySteer:true,steer:sign}
      for(let i=0;i<TPS && sign*s.steer<0;i++) s.steering(key)
      if(truck==='5500') assert.equal(s.steer,0)
      else assert.ok(sign*s.steer>=0 && sign*s.steer<DEG)
      if(age) s.steerFor(sign,age,true,false)
      if (truck==='5500') assert.ok(age ? s.steerCross>0 : s.steerCross<0)
      else assert.ok(s.steerCross!=null && s.steerCross>=0 && s.steerCross<1)
      const start=s.steer
      if(next===sign) s.steering({keyParts:[{steer:0,dt:0},{steer:next,dt:DT}]})
      else s.steering({keySteer:true,steer:next})
      near(s.steerHold,next*DT)
      // A new inward tap can run out of angle before the tick ends.
      const tap=.08*1.6*DT
      const straight=next*start<0 && Math.abs(start)<=tap
      assert.equal(s.steerCross,straight ? 0 : null)
      near((s.steer-start)*next,straight ? Math.abs(start) : tap)
    }
  }
})

test('7500 changes speed and Shift without losing position on a continuous sweep',()=>{
  for(const sign of [-1,1]) for(const direction of [-1,1]){
    const s=rig(-sign*1.52,0,'7500')
    const ref=rig(-sign*1.52,0,'7500')
    for(let n=0;n<300 && sign*s.steer<-9*DEG;n++){
      s.steerFor(sign,.005,true,false)
      ref.steerFor(sign,.005,true,false)
    }
    assert.ok(sign*s.steer<0 && sign*s.steer>=-9*DEG)
    // Elapsed time scales with the current ground-speed governor. The
    // same integrated input must reach the same point at standstill.
    for(let i=0;i<300 && sign*s.steer<20*DEG;i++){
      const kmh=[0,6,9,12,15][i%5], fine=i%2===0
      s.speed=direction*kmh/3.6
      s.groundSpeed=Math.abs(s.speed)
      const scale=(.40+.60/(1+(kmh/9)**2))*(fine ? .35 : 1)
      s.steerFor(sign,.005,true,fine)
      ref.steerFor(sign,.005*scale,true,false)
      near(s.steer,ref.steer)
      assert.equal(s.steerCross===null,ref.steerCross===null)
      if(s.steerCross!==null) near(s.steerCross,ref.steerCross)
    }
    assert.ok(sign*s.steer>=20*DEG)
    near(s.steerCross,1)
  }
})

test('5500 changing speed during a catch or recovery preserves progress',()=>{
  const s=rig(-.01*DEG,0,'5500')
  s.steerHold=.3
  s.steerFor(1,.005,true,false)
  assert.equal(s.steer,0)
  const phase=s.steerCross
  s.groundSpeed=12/3.6
  s.steerFor(1,.015,true,false)
  near(s.steerCross,phase+.25)
  const left=-s.steerCross*.06
  s.steerFor(1,left+.08,true,false)
  near(s.steerCross,.5)
  s.groundSpeed=0
  const before=s.steer
  s.steerFor(1,.05,true,false)
  near(s.steerCross,1)
  near(s.steer-before,1.6*.10*(.5-.09375))
})
