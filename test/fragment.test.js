import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V,Quaternion} from 'three'
import {Sim} from '../src/physics.js'
import {face,forkRot,massProps} from '../src/inertia.js'
import {plasticDrop,drop} from '../src/flex.js'
import {fragmentRows,advanceFragments,nearFragments,makeFragment,unpackFragments,fragmentHulls} from '../src/fragment.js'
import {fragmentMass} from '../src/fragmentMass.js'
import {DT,TPS,G} from '../src/spec.js'
import {obb,palletBox} from '../src/geometry.js'
import {stockContacts,advanceStock} from '../src/stock.js'
import {installBodies,parkBody} from '../src/parkedBody.js'
import {parkedRows,bindParked,advanceParked} from '../src/parkedDynamics.js'

const truck=cfg=>new Sim({truck:'4250',spawn:'open',mass:0,height:1.5,tilt:0,...cfg})
const cut=(s,u=.02)=>{
  s.flex.left.plastic={fracture:{at:u,broken:true,crack:1}}
  return makeFragment(s,-1)
}
const tick=s=>{
  const rows=[]
  fragmentRows(s,rows)
  if(s.awake.size)stockContacts(s,rows)
  const groups=parkedRows(s,rows)
  bindParked(groups,rows)
  s.solveContacts(rows,28)
  advanceParked(s,groups,rows)
  if(s.awake.size)advanceStock(s,rows)
  advanceFragments(s,rows)
  s.clock+=DT
  return rows
}
const low=f=>Math.min(...fragmentHulls(f).map(b=>b.o.y-b.b))

test('Cut mass accounts for the tapered blade and extension, leaving the shank on the carrier',()=>{
  for(const model of ['4250','7500'])for(const attachment of ['forks','extensions']){
    const s=truck({truck:model,attachment})
    const mass=s.mass.mass
    for(const at of [.001,.45,.94,...(attachment==='extensions'?[1.25]:[])]){
      const piece=cut(s,at), cost=fragmentMass(s.flex.left)
      assert.ok(Math.abs(mass-massProps(s).mass-piece.mass)<1e-8)
      assert.equal(piece.mass,cost.core+cost.shell)
      assert.equal(cost.core===0,at>s.spec.forkLength)
      assert.equal(cost.shell===0,attachment==='forks')
      assert.ok(piece.mass>0&&cost.core<s.spec.forks/2)
      assert.ok(piece.radius>0&&piece.localInv.determinant()>0)
    }
  }
})

test('Separation relaxes recoverable sag in the frame of the loaded chord, preserving set and carrier velocity',()=>{
  const s=truck()
  const b=s.flex.left, L=s.spec.forkLength
  b.plastic={fracture:{at:.02,broken:true},Y:Float64Array.from({length:33},(_,i)=>.05*(i/32)**2)}
  b.force=15000
  b.at=.85
  s.act.h=.21
  s.omega.set(.09,.25,.03)
  s.v.set(-.1,.04,.33)
  const f=makeFragment(s,-1)
  const axis=(b,q)=>new V(0,drop(b,.02)-drop(b,L),.02-L).normalize().applyQuaternion(q)
  assert.ok(axis(b,s.q.clone().multiply(forkRot(s))).distanceTo(axis(f.blade,f.q))<1e-8)
  assert.equal(drop(f.blade,L),plasticDrop(b,L))
  assert.ok(drop(b,L)-drop(f.blade,L)>.02)
  assert.ok(f.omega.distanceTo(s.omega)<1e-9)
  const expected=s.v.clone().add(s.omega.clone().cross(f.o.clone().sub(s.com))).add(new V(0,.21,0).applyQuaternion(s.q))
  assert.ok(f.v.distanceTo(expected)<1e-9)
  b.plastic.Y.fill(0)
  assert.equal(drop(f.blade,L),.05)
})

test('Released steel falls, rings on impact, sleeps and survives independent worker and in-process copies',()=>{
  const s=truck(), f=cut(s)
  s.fragments=[f]
  const start=f.o.clone()
  advanceFragments(s,[])
  assert.deepEqual(f.o,start)
  const steps=Math.round(.2*TPS)
  for(let i=0;i<steps;i++)tick(s)
  assert.ok(Math.abs(f.v.y+G*DT*steps)<1e-10)
  assert.ok(Math.abs(start.y-f.o.y-G*DT**2*steps*(steps+1)/2)<1e-10)
  for(const raw of [s.fragments,structuredClone(s.fragments)]){
    const [peer]=unpackFragments(raw)
    assert.equal(peer.com,peer.o)
    assert.ok(peer.o.equals(f.o))
    assert.deepEqual(fragmentHulls(peer),fragmentHulls(f))
    peer.o.x+=1
    peer.blade.plastic.fracture.at=.42
    assert.equal(f.o.x,start.x)
    assert.equal(f.blade.plastic.fracture.at,.02)
  }
  for(let i=0;i<TPS*1.4;i++)tick(s)
  assert.ok(f.hitAt>.4&&f.hitJoules>1)
  assert.ok(f.sleep)
  assert.ok(Math.abs(low(f))<.0005)
  assert.equal(nearFragments(s),true)
  s.o.x+=20
  assert.equal(nearFragments(s),false)
  assert.equal(tick(s).length,0)
})

test('A different truck bears the loose piece across both blades, then lifts it through real contact',()=>{
  const f=cut(truck())
  const s=truck({height:.32})
  f.o.copy(s.world(face(s))).add(new V(0,.05,-.70))
  f.q.setFromAxisAngle(new V(0,1,0),Math.PI/2)
  s.fragments=[f]
  for(let n=0;n<TPS/2;n++)s.step({})
  const y=f.o.y
  assert.ok(Math.abs(s.netKg-f.mass)<.25)
  for(let n=0;n<TPS;n++)s.step({lift:1})
  assert.ok(f.o.y>y+.4)
  assert.ok(Math.abs(s.netKg-f.mass)<.25)
  assert.ok(s.flex.left.contactFy< -85&&s.flex.right.contactFy< -85)
  assert.equal(s.load,null)
  assert.equal(s.pickup?.box??null,null)
})

test('Lowered tips can push a sleeping fragment across the floor',()=>{
  const s=truck({height:.055,tilt:-3,acceleration:'hard'})
  const f=cut(truck())
  f.o.copy(s.world(face(s))).add(new V(0,.04,-1.27))
  f.q.setFromAxisAngle(new V(0,1,0),Math.PI/2)
  s.fragments=[f]
  for(let n=0;n<TPS*.65;n++)s.step({})
  assert.ok(f.sleep)
  const z=f.o.z
  for(let n=0;n<TPS;n++)s.step({drive:1,fine:true})
  assert.ok(!f.sleep&&f.o.z<z-.18)
  assert.ok(Math.abs(low(f))<.001)
})

test('The same piece can strike fixed scenery or wake a pallet, a parked truck and another detached blade',()=>{
  for(const target of ['fixture','pallet','parked','loose']){
    const s=truck(), f=cut(s)
    s.stock=[]
    s.fragments=[f]
    f.o.set(0,1.52,0)
    f.q.identity()
    let obstacle
    if(target==='fixture'){
      s.fixed=[obb(new V(0,1,0),new Quaternion(),1.5,.10,1.5,'shelf')]
    }else if(target==='pallet'){
      obstacle=palletBox({x:0,y:0,z:0,yaw:0,kind:'cartons',mass:1200,height:1})
      s.stock.push(obstacle)
    }else if(target==='parked'){
      const p=truck({height:1})
      const b=parkBody({id:'D-05',sim:p})
      installBodies(s,[b],[])
      f.o.copy(p.world(face(p))).add(new V(.27,.32,-.7))
      obstacle=b
    }else{
      obstacle=cut(truck())
      obstacle.o.set(0,.021,0)
      obstacle.q.identity()
      s.fragments.unshift(obstacle)
    }
    let impulse=0
    for(let i=0;i<TPS*.7;i++){
      const rows=tick(s)
      for(const c of rows)if(c.fragment===f&&c.normal.b===(obstacle?.body||obstacle||null)&&!c.floor)
        impulse+=c.normal.p
      if(impulse>1)break
    }
    assert.ok(impulse>1,target)
    if(target==='pallet')assert.ok(s.awake.has(obstacle))
    if(target==='parked')assert.equal(obstacle.awake,true)
  }
})

test('A second Dockstocker scoops bowed steel off the floor through the gap left by its permanent bend',()=>{
  // Synthetic smooth bend, chosen to resemble a severely overloaded tine.
  // Put the detached piece crosswise and let it settle on its ends.
  const source=truck(), s=truck({height:.055,tilt:-2.2,acceleration:'hard'})
  source.flex.left.plastic={
    fracture:{at:.02,broken:true,crack:1},
    Y:Float64Array.from({length:33},(_,i)=>.22*(i/32)**2),
    Z:Float64Array.from({length:33},(_,i)=>.048*(i/32)**3),
  }
  const f=makeFragment(source,-1)
  f.o.copy(s.world(face(s))).add(new V(.075,.07,-1.27))
  f.q.setFromAxisAngle(new V(0,1,0),Math.PI/2).multiply(new Quaternion().setFromAxisAngle(new V(1,0,0),.255))
  s.fragments=[f]
  for(let n=0;n<4*TPS;n++){
    if(n===TPS)assert.ok(f.sleep&&Math.abs(low(f))<.001)
    s.step(n>TPS&&n<1.52*TPS ? {drive:1,fine:true} : n>2*TPS&&n<3.25*TPS ? {lift:1,fine:true} : {})
  }
  assert.ok(low(f)>.1)
  assert.ok(Math.abs(s.netKg-f.mass)<.25)
  assert.ok(s.flex.left.contactFy< -85&&s.flex.right.contactFy< -85)
  assert.equal(s.load,null)
})
