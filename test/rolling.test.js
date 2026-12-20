import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 as V } from 'three'
import { trial } from './rolling-scene.js'
import { G, DT } from '../src/spec.js'
import { obb, overlap } from '../src/geometry.js'
import { rollingArm } from '../src/drum.js'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { cargoPose } from '../src/loadMarker.js'
const near = (x,y,tol = 1e-6) => assert.ok(Math.abs(x-y)<=tol, x+' vs '+y+' within '+tol)

test('A transverse shove spins up the drum, then the rim rolls without sliding or periodic vertical bounce', () => {
  for (const r of [0.20, 0.29, 0.32]) {
    const t = trial({r, vx:1.5, phase:0.643}), {a,b}=t
    let energy=Infinity
    for (let i=0;i<720;i++) {
      const c = t.step()
      assert.equal(c.length,2)
      for (const hit of c) {
        assert.ok(Math.abs(hit.roll.p) <= hit.normal.p * rollingArm + 1e-9)
        assert.ok(Math.hypot(hit.t.p,hit.u.p) <= hit.normal.p * hit.mu + 1e-9)
      }
      const E = a.v.lengthSq()/a.im + a.omega.dot(a.L)
      assert.ok(E <= energy+1e-7)
      energy = E
      near(a.com.y,r)
      near(a.v.z,0)
      const w=a.omega.dot(b.e[1])
      if (i===0) assert.ok(w<0 && a.v.x + r*w > 1)
      if (i>=60) {
        near(a.v.x + w*r,0)
        // Solid cylinder I = mr²/2. The slip impulse cancels when
        // taking angular momentum about the bottom point.
        near(a.v.x, (1.5 - G*rollingArm/r*(i+1)*DT)/1.5)
      }
    }
    assert.ok(Math.abs(t.radians)>2*Math.PI)
  }
})
test('Axial sliding and zero grip do not manufacture spin. Oblique shoves can roll and skid together', () => {
  const axial=trial({vz:1.5}), ice=trial({grip:0,vx:1.5}), mixed=trial({vx:1.5,vz:0.9})
  for(let j=0;j<300;j++){
    axial.step();ice.step();mixed.step()
    if (j===25) assert.ok(mixed.a.v.z>0.1 && mixed.a.omega.z < -0.5)
  }
  near(axial.radians,0)
  // Discrete slip integration differs by at most one step of travel.
  near(axial.a.com.z,1.5**2 / (2*0.8*axial.s.cfg.palletMu*G),1.5*DT)
  assert.equal(axial.s.awake.size,0)
  near(ice.radians,0)
  near(ice.a.v.x,1.5)
  // Pressure shifts between the rims during a diagonal skid, allowing
  // a yaw change. Resolve the final slip along the current drum axis.
  const axis = mixed.b.e[1]
  assert.ok(mixed.a.v.x>0.5)
  near(mixed.a.v.dot(axis),0)
  near(mixed.a.v.length(), Math.abs(mixed.a.omega.dot(axis)) * mixed.b.l[0])
})
test('A slowly rolling drum stops without reversal, a drum in flight keeps its axial spin', () => {
  const t=trial({r:0.25,vx:0.25,spin:-1})
  let vx=0.25
  for(let i=0;i<1200;i++) {
    t.step()
    assert.ok(t.a.v.x <= vx + 1e-7 && t.a.v.x >= -1e-7)
    vx=t.a.v.x
  }
  assert.equal(t.s.awake.size,0)
  near(t.a.com.x,0.25**2/(2*G*rollingArm/0.25/1.5),0.001)
  const f=trial({lift:2,spin:9})
  for(let j=0;j<100;j++) assert.equal(f.step().length,0)
  near(f.a.omega.z,9)
})
test('Drain grade starts a drum from rest and it eventually settles near the grate', () => {
  const t=trial({x:10.5,z:5,slope:3})
  for (let i=0;i<240;i++) t.step()
  assert.ok(t.a.v.x < -0.12 && t.a.omega.z>0.4)
  near(t.a.v.x + t.a.omega.z*0.29,0,0.001)
  for(let i=0; i<9000 && t.s.awake.size;i++) t.step()
  assert.equal(t.s.awake.size,0)
  near(t.a.com.x,8,0.2)
  const shallow=trial({x:10.5,z:5,slope:0.5})
  for(let i=0;i<120;i++) shallow.step()
  near(shallow.a.com.x,10.5,0.00001)
})
test('A standing drum can fall onto its rims, then roll from an oblique impact', () => {
  const t=trial({upright:true,vx:1.5,vz:1.3})
  t.a.L.z = -1.5 * 218 * 0.4
  t.a.omega.copy(t.a.L).applyMatrix3(t.a.inv)
  for(let i=0;i<720;i++) t.step()
  assert.ok(Math.abs(t.b.e[1].y)<0.002)
  near(t.a.com.y,0.29,0.001)
  assert.ok(Math.abs(t.radians)>4 && t.a.v.length()>0.2)
})
test('Drum contacts use the curved flank against a fork edge and transfer momentum to another drum', () => {
  for(const phase of [0,0.6,1.1]){
    const t=trial({phase,vx:1.2})
    const raised=obb(new V(0.33,0.505,0),new Quaternion(),0.12,0.05,0.6,'fork')
    assert.equal(overlap(t.b,raised),null)
    raised.o.y=0.41
    const hit=overlap(raised,t.b)
    near(hit.depth,0.29-Math.hypot(0.27,0.095))
    assert.ok(hit.n.y>0.3 && hit.n.x>0.8)
    const second=t.add(1.1,0,0.29,0.98)
    for(let i=0;i<300;i++) t.step()
    assert.ok(second.body.v.x > 0.15)
    assert.ok(second.body.omega.z < -0.5)
    assert.ok(second.o.x-t.b.o.x > 0.578)
    near(second.o.y,0.29,0.001)
  }
})
test('Side preset pushes with the actual truck and leaves the drum rolling after braking. Forecast remains independent', () => {
  const s=new Sim({spawn:'drum',drumSide:true,drumStack:true,drumDiameter:0.44})
  const b=s.stock.at(-1)
  assert.equal(s.cfg.drumStack,false)
  near(s.h,0.20)
  assert.equal(s.jaws.mode,'closed')
  let rolling=false
  for(let i=0;i<415;i++){
    s.step({drive:1,fine:true})
    if(s.pushText.includes('Rolling')) rolling=true
    assert.equal(s.load,null)
    near(s.netKg,0,0.1)
  }
  assert.ok(rolling)
  const f=branch(s), p=b.o.clone()
  for(let i=0;i<240;i++) f.step({brake:true})
  assert.ok(p.equals(b.o))
  for(let i=0;i<240;i++) s.step({brake:true})
  assert.ok(s.groundSpeed<0.01)
  assert.ok(b.body.v.z < -0.25 && p.z-b.o.z>0.30)
  assert.ok(cargoPose(s,b).rpm>10)
  assert.ok(f.stock.at(-1).o.equals(b.o))
  assert.ok(f.stock.at(-1).q.equals(b.q))
})
