import test from 'node:test'
import assert from 'node:assert/strict'
import {HDResolution} from '../src/hdResolution.js'

function frames(r,n,ms,active=true){
  let changes=0
  for(let i=0;i<n;i++) if(r.observe(ms,active))changes++
  return changes
}

test('1440p Auto starts with 1920 × 1080 and adjusts after sustained active draws',()=>{
  const r=new HDResolution()
  r.configure(2560,1440,'auto')
  assert.equal(r.scale,.75)
  assert.equal(frames(r,42,25),0)
  assert.equal(frames(r,2,25),1)
  assert.equal(r.scale,.6875)
  assert.equal(frames(r,120,16.67),0)
  assert.equal(frames(r,430,16.67),1)
  assert.equal(r.scale,.75)
  frames(r,200,45)
  assert.equal(r.scale,.625)
  assert.equal(frames(r,1850,16.67),6)
  assert.equal(r.scale,1)
})
test('Skipped draws, long interruptions and isolated stutters cannot lower Auto',()=>{
  const r=new HDResolution()
  r.configure(2560,1440,'auto')
  for(let i=0;i<20;i++){
    frames(r,7,80)
    frames(r,1,40,false)
    frames(r,7,80)
    frames(r,1,800)
  }
  frames(r,1,130)
  frames(r,60,16.67)
  assert.equal(r.scale,.75)
  assert.equal(frames(r,55,20),1)
  assert.equal(r.scale,.6875)
})
test('Fixed, native and small buffers keep their chosen pixel budgets',()=>{
  const r=new HDResolution()
  for(const [mode,w,h,want] of [['75',2560,1440,.75],['native',2560,1440,1],['auto',1152,700,1],['auto',1280,720,1]]){
    r.configure(w,h,mode)
    assert.equal(r.scale,want)
    assert.equal(frames(r,300,55),0)
    assert.equal(frames(r,500,16),0)
    assert.equal(r.scale,want)
  }
})
