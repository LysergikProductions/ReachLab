import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 as V } from 'three'
import { DT, TPS, setPhysicsRate } from '../src/spec.js'
import { loadBase, loadRot } from '../src/inertia.js'
import { obb, palletBox } from '../src/geometry.js'
import { Sim } from '../src/physics.js'
import { stepSpills } from '../src/caseSpills.js'
import { caseStock, orderLines } from '../src/picker.js'
import { placeCase } from '../src/casePacking.js'

const box = (x,y,z) => ({x,y,z,w:.444,h:.3,d:.36,kg:14,q:new Quaternion(),v:new V(),omega:new V()})
const empty = (...spills) => ({cfg:{},fixed:[],spills})
function run(s,t) {
  for (let i=0;i<Math.round(t/DT);i++) stepSpills(s)
}

test('Detached cartons fall, tumble, settle and sleep on all three simulation clocks', () => {
  const saved = TPS
  try {
    for (const hz of [60,120,240]) {
      setPhysicsRate(hz)
      const c = box(0,9,0), s = empty(c)
      c.v.x = 1
      c.omega.set(1,0,1)
      run(s,.5)
      assert.ok(Math.abs(c.x-.5)<1e-8 && c.y>7.7 && c.y<7.8)
      assert.ok(Math.abs(c.q.w)<.99)
      run(s,3)
      assert.ok(c.sleeping && c.v.length()===0 && c.omega.length()===0)
      assert.ok(Math.abs(c.q.length()-1)<1e-8)
      const hull = obb(new V(c.x,c.y,c.z),c.q,c.w,c.h,c.d)
      assert.ok(Math.abs(c.y-hull.b)<.001)
      const before = JSON.stringify(c)
      run(s,.5)
      assert.equal(JSON.stringify(c),before)
    }
  } finally { setPhysicsRate(saved) }
})

test('An off-centre collision transfers momentum and spin, floor friction stops the slide', () => {
  const a=box(-.55,2,.075), b=box(0,2,0), s=empty(a,b)
  a.v.x=2
  run(s,.1)
  assert.ok(b.v.x>.6 && b.omega.y>.1)
  assert.ok(Math.abs(a.v.x+b.v.x-2)<1e-8)
  assert.ok(Math.abs(a.v.z+b.v.z)<1e-8)
  run(s,2)
  assert.ok(a.sleeping && b.sleeping && b.x<.8)
})

test('Loose cartons land on one another, on rack beams and on neighbouring pallets', () => {
  const a=box(0,.15,0), b=box(0,1.1,0), c=box(2,2,0), d=box(-2,2,0)
  const s=empty(a,b,c,d)
  s.fixed=[obb(new V(2,1,0),new Quaternion(),2.8,.12,1.1,'shelf')]
  s.stock=[obb(new V(-2,.4,0),new Quaternion(),1,.8,1.2,'stock')]
  run(s,3)
  for(const [item,y] of [[a,.15],[b,.45],[c,1.21],[d,.95]]) {
    assert.ok(Math.abs(item.y-y)<.001 && item.sleeping)
  }
})

test('A partially picked pallet catches one spill on cardboard and another on the exposed deck', () => {
  const a=box(-.23,1,0), b=box(.23,1,0), s=empty(a,b)
  s.stock=[palletBox({x:0,y:0,z:0,height:.45,yaw:0,kind:'cartons',cases:[box(-.23,.30,0)]})]
  run(s,2)
  assert.ok(a.sleeping && Math.abs(a.y-.60)<.001)
  assert.ok(b.sleeping && Math.abs(b.y-.30)<.001)
})

test('A carton past the order pallet edge tips off while a supported carton remains on the deck', () => {
  const s=new Sim({spawn:'order'})
  const q=s.q.clone().multiply(loadRot(s)), base=s.world(loadBase(s))
  const placed=x=>{
    const p=new V(x,.3,0).applyQuaternion(q).add(base)
    return {...box(p.x,p.y,p.z),q:q.clone()}
  }
  const safe=placed(0), loose=placed(.57)
  s.spills=[safe,loose]
  const top=safe.y
  run(s,2)
  assert.ok(safe.sleeping && Math.abs(safe.y-top)<.001)
  assert.ok(loose.sleeping && loose.y<top-.1)
  assert.ok(Math.abs(loose.y-loose.w/2)<.001 && Math.abs(loose.q.dot(q))<.8)
})

test('The mixed twelve-case drop settles without persistent upper-layer rocking at 120 TPS', () => {
  const saved=TPS
  try {
    setPhysicsRate(120)
    const s=new Sim({spawn:'order'}), packed=[]
    for (const l of orderLines)
      for (const c of caseStock(l).slice(0,2)) packed.push(placeCase(packed,c))
    s.spills=packed.map((c,i)=>({...c,x:9+c.x,y:3.4+c.y,z:-10+c.z,
      q:new Quaternion(),v:new V(.27*(i%3-1),0,.1),omega:new V(.07*i,.03,-.09)}))
    run(s,4)
    assert.equal(s.spills.length,12)
    assert.ok(s.spills.every(c=>c.sleeping && c.v.lengthSq()===0 && c.omega.lengthSq()===0))
  } finally { setPhysicsRate(saved) }
})
