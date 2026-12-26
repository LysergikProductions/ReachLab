import test from 'node:test'
import assert from 'node:assert/strict'
import {ForecastBridge} from '../src/forecastBridge.js'
import {makeTask,spare} from '../src/forecastTask.js'
import {Predictor} from '../src/forecast.js'
import {Sim} from '../src/physics.js'

function controlled() {
  const solve=makeTask()
  const jobs=[]
  const w={
    postMessage(data) {
      assert.equal(jobs.length,0,'only one job should be outstanding')
      jobs.push(structuredClone(data))
    },
    deliver(){
      const data=jobs.shift()
      this.onmessage({data:structuredClone(solve(data))})
    },
    terminate(){jobs.length=0}
  }
  return {bridge:new ForecastBridge(()=>w),w,jobs}
}

const run=(s,n,u,p)=>{
  for(let i=0;i<n;i++){
    s.step(u)
    p?.track(s,u)
  }
}
test('Delayed responses still describe the next 120 ticks from the current collision state',()=>{
  const s=new Sim({spawn:'trailer'}), {bridge,w,jobs}=controlled()
  const drive={drive:1}
  run(s,77,{drive:1,lift:1})
  // Begin the delayed prediction during the collision, regardless of launch timing.
  while(s.clock<7 && s.awake.size<2)s.step(drive)
  assert.ok(s.awake.size>1)
  assert.equal(bridge.read(s,drive),null)
  assert.ok(bridge.pending)
  for(const delay of [18,20,13,16]) {
    run(s,delay,drive,bridge)
    w.deliver()
    const actual=bridge.read(s,drive)
    assert.ok(!bridge.pending)
    assert.deepEqual(actual,new Predictor().read(s,drive))
    assert.equal(jobs.length,1)
    assert.equal(jobs[0].state,null)
  }
})
test('Old predicted crossings cannot survive a new command, reset or interrupted hold',()=>{
  const s=new Sim({spawn:'trailer'}), {bridge,w,jobs}=controlled()
  const drive={drive:1}
  bridge.read(s,drive)
  run(s,1,{brake:true},bridge)
  run(s,1,drive,bridge)
  assert.equal(bridge.read(s,drive),null)
  w.deliver()
  assert.equal(bridge.read(s,drive),null)
  assert.ok(jobs[0].state)
  bridge.reset()
  const next=new Sim({spawn:'open'})
  w.deliver()
  assert.equal(bridge.read(next,drive),null)
  w.deliver()
  assert.deepEqual(bridge.read(next,drive),new Predictor().read(next,drive))
  next.cfg.coast='short'
  assert.equal(bridge.read(next,drive),null)
  w.deliver()
  assert.deepEqual(bridge.read(next,drive),new Predictor().read(next,drive))
})
test('Expired prediction tails never report a shorter horizon',()=>{
  const s=new Sim({spawn:'open'}), {bridge,w}=controlled()
  const u={drive:-0.6}
  bridge.read(s,u)
  run(s,spare+1,u,bridge)
  w.deliver()
  assert.equal(bridge.read(s,u),null)
  assert.equal(bridge.pending,true)
  w.deliver()
  assert.deepEqual(bridge.read(s,u),new Predictor().read(s,u))
})
test('A failed or blocked worker falls back to full synchronous forecasts',()=>{
  const s=new Sim({spawn:'open'}),u={drive:0.7}
  const {bridge,w}=controlled()
  bridge.read(s,u)
  w.onerror({preventDefault(){}})
  const expected=new Predictor().read(s,u)
  assert.deepEqual(bridge.read(s,u),expected)
  const blocked=new ForecastBridge(()=>{throw Error('Blocked')})
  assert.deepEqual(blocked.read(s,u),expected)
  const local=controlled()
  local.bridge.setSync(true)
  assert.deepEqual(local.bridge.read(s,u),expected)
  assert.equal(local.jobs.length,0)
})
test('The completed portion of a short pulse is never replayed in the worker',()=>{
  const s=new Sim({spawn:'pick',testInsertion:0.2, testSide:'left', mass:1800})
  const {bridge,w}=controlled()
  let u={lift:1,liftTicks:14}
  bridge.read(s,u)
  for(let i=1;i<=14;i++) {
    s.step({lift:1})
    u={lift:1,liftTicks:14-i}
    bridge.track(s,u)
  }
  w.deliver()
  assert.deepEqual(bridge.read(s,u),new Predictor().read(s,u))
  run(s,8,{},bridge)
  w.deliver()
  assert.deepEqual(bridge.read(s,{}),new Predictor().read(s,{}))
})

test('An overtaken prediction can only update the original matching rows',async()=>{
  const {runSample,completePrediction}=await import('../src/telemetry.js')
  const s=new Sim({spawn:'trailer'}), {bridge,w}=controlled(), u={drive:0.6}
  const save=()=>{
    const row=runSample(s,u,bridge.read(s,u))
    bridge.record(s,p=>completePrediction(row,p))
    const expected=runSample(s,u,new Predictor().read(s,u))
    return ()=>assert.deepEqual(row,expected)
  }
  const first=save()
  run(s,12,u,bridge)
  const second=save()
  run(s,1,{drive:-0.2},bridge)
  w.deliver()
  assert.equal(bridge.cache,null)
  first()
  second()
})
