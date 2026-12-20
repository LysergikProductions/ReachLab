import test from 'node:test'
import assert from 'node:assert/strict'
import { LoadDisplay } from '../src/loadDisplay.js'
import { G } from '../src/spec.js'
import { Sim } from '../src/physics.js'
import { assess } from '../src/forecast.js'
import { sample } from '../src/telemetry.js'

function frame(kg) {
  return {
    netN:kg*G, netKg:kg, backrestKg:kg*0.1, h:kg/100, reach:0, tilt:0, shift:0,
    load:{}, bearingShare:0.5,
    flex:{left:{force:kg,at:0.3,tip:kg*1e-6},right:{force:3*kg,at:0.7,tip:kg*2e-6}},
  }
}
function near(a,b,tol=1e-8) { assert.ok(Math.abs(a-b) < tol, a+' vs '+b) }
test('24 Hz publishes a rolling 100-tick arithmetic mean with no startup zeros', () => {
  const g = new LoadDisplay()
  g.reset(frame(500))
  near(g.netKg, 500)
  let prev = g.netN
  let count = 0
  for (let i=1; i<=2400; i++) {
    const s = frame(i)
    g.tick(s)
    if (i%10) assert.equal(g.netN,prev)
    else {
      count++
      const mean = (i + Math.max(i-99,1))/2
      near(g.netKg,mean)
      near(g.netN,mean*G)
      near(g.backrestKg,mean*0.1)
      near(g.flex.left.force,mean)
      near(g.flex.right.tip,mean*2e-6)
      near(g.h,s.h)
      prev = g.netN
    }
  }
  assert.equal(count,240)
})
test('A one-tick impulse enters and leaves exactly once at both ring boundaries', () => {
  const g = new LoadDisplay()
  g.configure(100,true)
  g.reset(frame(0))
  for (let i=0; i<240; i++) g.tick(frame(0))
  g.tick(frame(1000))
  near(g.netKg,10)
  for (let j=0;j<99;j++) { g.tick(frame(0)); near(g.netKg,10) }
  g.tick(frame(0))
  near(g.netKg,0)
})
test('Changing the averaging period reuses the live history even during pause, then reset clears it', () => {
  const g = new LoadDisplay()
  g.reset(frame(20))
  for (let i=1; i<=300; i++) g.tick(frame(i))
  for (const n of [1,30,60,100,120,240]) {
    g.configure(n,true,frame(300))
    near(g.netKg,300-(n-1)/2)
  }
  g.tick(frame(301))
  near(g.netKg,181.5)
  g.reset(frame(218))
  assert.equal(g.size,0)
  near(g.netKg,218)
  g.tick(frame(21))
  near(g.netKg,21)
  g.configure(0,false,frame(21))
  assert.equal(g.window,100)
  for (let j=0;j<8;j++) g.tick(frame(30))
  g.publish(frame(30))
  near(g.netKg,29)
})
test('The blade marker uses total moment and force and ignores stale positions', () => {
  const g = new LoadDisplay()
  g.configure(100,true)
  const a=frame(100), b=frame(300), c=frame(0)
  b.flex.left.at=0.9
  c.flex.left.at=1.06
  c.bearingShare=1
  g.tick(a)
  g.tick(b)
  g.tick(c)
  near(g.flex.left.at,0.75)
  near(g.flex.right.at,0.7)
  near(g.flex.left.force,400/3)
  near(g.flex.right.force,400)
  near(g.bearingShare,2/3)
})
test('Changing gauge refresh and window leaves the solver, warnings and all CSV fields unchanged', () => {
  const s = new Sim({spawn:'drum'}), g = new LoadDisplay()
  g.reset(s)
  let maxDifference = 0
  for(let j=0;j<600;j++) {
    const u = j===20 ? {grip:true} : j>165 && j<310 ? {lift:1} : j>385 ? {lift:-1} : {}
    s.step(u)
    const row=sample(s,u), warning=assess(s,null)
    if (j===250) g.configure(60,true,s)
    if (j===440) g.configure(100,false,s)
    g.tick(s)
    maxDifference=Math.max(maxDifference,Math.abs(g.netKg-s.netKg))
    assert.deepEqual(assess(s,null),warning)
    assert.deepEqual(sample(s,u),row)
  }
  assert.ok(maxDifference>60)
})
