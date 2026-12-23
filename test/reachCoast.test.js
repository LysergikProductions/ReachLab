import test from 'node:test'
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {TPS,setPhysicsRate} from '../src/spec.js'
import {coastLimit, stoppedSpeed} from '../src/coast.js'

for(const hz of [60,120,240]){
  test('7500 • empty Medium coasts from 6 km/h to rest in the measured interval at '+hz+' TPS',()=>{
    const previous=TPS
    try {
      setPhysicsRate(hz)
      for(const sign of [1,-1]){
        const s=new Sim({truck:'7500',mass:0,spawn:'open',coast:'medium'})
        assert.equal(s.load,null)
        while(s.groundSpeed*3.6<6 && s.clock<3)s.step({drive:sign})
        assert.ok(Math.abs(s.speed*3.6-sign*6)<.08)
        const start=s.clock
        do s.step()
        while(s.groundSpeed>.05/3.6 && s.clock-start<7)
        const r=s.coastMeter.run
        assert.ok(!r.active && !r.partial && r.profile==='medium')
        assert.ok(r.elapsed>=5.6 && r.elapsed<=6.1,'coast meter')
        assert.ok(s.clock-start>=5.6 && s.clock-start<=6.1,'displayed 0.0 km/h')
        assert.ok(r.distance>4.7 && r.distance<5.2)
        for(let i=0;i<TPS/2;i++)s.step()
        assert.ok(s.groundSpeed<.002)
      }
    } finally { setPhysicsRate(previous) }
  })
}
test('7500 • Short matches the previous Medium envelope during handle return and at low speed',()=>{
  for(const handle of [-1,0,.02,.75])for(const rolling of [-2,-.115,-.025,0,.025,.05,1.67]){
    const s={dock:false,picker:false,handle,cfg:{coast:'short'}}
    assert.equal(coastLimit(s,{rolling}),Math.abs(rolling)<=stoppedSpeed?11500:3000)
  }
})
test('4250 and 5500 retain all three release profiles and their Short handoff',()=>{
  for(const truck of ['4250','5500']){
    const s={dock:truck==='4250',picker:truck==='5500',handle:0,cfg:{}}
    for(const [mode,force] of [['short',4300],['medium',3000],['long',1850]]){
      s.cfg.coast=mode
      s.handle=0
      assert.equal(coastLimit(s,{rolling:1.5}),force)
      s.handle=-.7
      assert.equal(coastLimit(s,{rolling:-1.5}),mode==='short'?7400:force)
      assert.equal(coastLimit(s,{rolling:.1}),mode==='short'?11500:force)
      assert.equal(coastLimit(s,{rolling:.02}),11500)
    }
  }
})
test('7500 • a small disturbance keeps a stopped drive in hold without cutting a moving coast short',()=>{
  const s={dock:false,picker:false,cfg:{coast:'long'}}
  for(const sign of [-1,1]){
    const w={rolling:sign*.05,tread:sign*.04,brakeMode:'neutral'}
    assert.equal(coastLimit(s,w),11500)
    w.brakeMode='coast'
    assert.equal(coastLimit(s,w),50)
    w.brakeMode='neutral'
    w.rolling=sign*.125
    assert.equal(coastLimit(s,w),50)
  }
})
