import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 as V } from 'three'
import { obb } from '../src/geometry.js'
import { pipeContact } from '../src/pipeContact.js'

const r = .052, pipe = {o:new V(25,10.574,31), c:48, pipeRadius:r}
const x = .995/2, y = .051/2, z = .734/2
const guard = (offset, q = new Quaternion()) =>
  obb(pipe.o.clone().add(offset), q, 2*x, 2*y, 2*z, 'carriage')
const close = (v,w) => assert.ok(Math.abs(v-w) < 1e-8, v+' vs '+w)
const same = (v,w) => close(v.distanceTo(w),0)

test('lifting into a pipe gives a downward reaction along the guard, independent of argument order', () => {
  const box = guard(new V(.09,-r-y+.001,6))
  for (const flip of [false,true]) {
    const hit = pipeContact(box,pipe,0,flip)
    close(hit.depth,.001)
    same(hit.n,new V(0,flip ? 1 : -1,0))
    same(hit.point,pipe.o.clone().add(new V(0,-r+.0005,6)))
    assert.equal(hit.line.length,2)
    for (const [i,p] of hit.line.entries()) {
      same(p.n,hit.n)
      same(p.point,hit.point.clone().add(new V(0,0,i ? z : -z)))
    }
  }
})

test('sideways travel has a signed contact gap and no square corners on the pipe', () => {
  const beside = guard(new V(x+r+.002,0,0))
  assert.equal(pipeContact(beside,pipe),null)
  const near = pipeContact(beside,pipe,.003)
  close(near.depth,-.002)
  same(near.n,new V(1,0,0))
  const corner = guard(new V(x+.040,-y-.040,0))
  assert.equal(pipeContact(corner,pipe),null)
  const hit = pipeContact(guard(new V(x+.030,-y-.040,0)),pipe)
  close(hit.depth,.002)
  same(hit.n,new V(.6,-.8,0))
})

test('a tilted guard makes contact at its high end', () => {
  const angle = .1, c = Math.cos(angle), s = Math.sin(angle)
  const q = new Quaternion().setFromAxisAngle(new V(1,0,0),angle)
  const box = guard(new V(0,-y*c-z*s-r+.001,0),q)
  const hit = pipeContact(box,pipe)
  assert.equal(hit.line.length,1)
  close(hit.depth,.001)
  same(hit.n,new V(0,-1,0))
  close(hit.point.z,pipe.o.z+y*s-z*c)
})

test('oblique corners at known shallow penetration give the corresponding radial normals', () => {
  for (let i=1; i<=40; i++) {
    const q = new Quaternion().setFromAxisAngle(new V(.6,1,-.3).normalize(),i*.23)
    const n = new V(Math.cos(i),Math.sin(i),0)
    const box = guard(n.clone().multiplyScalar(r-.0001),q)
    // Place the supporting corner on this radius, with the rest of the
    // box on the far side of the tangent plane through the corner.
    for (let j=0;j<3;j++) box.o.addScaledVector(box.e[j], Math.sign(box.e[j].dot(n))*box.l[j])
    const hit = pipeContact(box,pipe)
    close(hit.depth,.0001)
    same(hit.n,n)
    same(hit.point,pipe.o.clone().addScaledVector(n,r-.00005))
  }
})

test('the response keeps pushing down when the guard reaches the pipe axis', () => {
  for (const dy of [-y-.001,-y,-y+.001,-.010]) {
    const hit = pipeContact(guard(new V(0,dy,0)),pipe)
    same(hit.n,new V(0,-1,0))
    close(hit.depth,r+y+dy)
  }
})

test('finite pipes stop at their wall ends and clip the contact line', () => {
  for (const sign of [-1,1]) {
    const end = sign*pipe.c
    assert.equal(pipeContact(guard(new V(0,0,end+sign*(z+.001))),pipe),null)
    const cap = pipeContact(guard(new V(0,0,end+sign*(z-.001))),pipe)
    same(cap.n,new V(0,0,sign))
    same(cap.point,pipe.o.clone().add(new V(0,0,end-sign*.0005)))
    close(cap.depth,.001)
    const side = pipeContact(guard(new V(0,-r-y+.001,end-sign*.2)),pipe)
    close(side.line[sign>0 ? 1 : 0].point.z,pipe.o.z+end)
  }
})
