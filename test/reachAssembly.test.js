import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { DEG } from '../src/spec.js'
import { face, tiltPivot } from '../src/inertia.js'
import { forkMeshes } from '../src/forkmesh.js'
import { reachAssembly, linkLength, barSurface } from '../src/reachAssembly.js'
import { stressColour } from '../src/strain.js'

function fixture(finish) {
  const chassis = new T.Group(), head = new T.Group()
  const rig = reachAssembly(chassis, head, finish)
  return {
    chassis, head,
    pose(reach, tilt, shift, mastDX = 0, mastDZ = 0) {
      const s = { h: 1.27, reach, tilt, shift, mastDX, mastDZ }
      rig.update(s)
      head.position.copy(face(s))
      head.rotation.x = tilt * DEG
      chassis.updateMatrixWorld()
      head.updateMatrixWorld()
      return s
    },
  }
}
const xyz = (g, x = 0, y = 0, z = 0) => new T.Vector3(x,y,z).applyMatrix4(g.matrixWorld)
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-10, a+' vs '+b)
test('7500 · rigid links, shared pin, rod angles and roller engagement at every mm of reach', () => {
  const {chassis, head, pose} = fixture()
  const parts = {}
  let calls = 0, triangles = 0
  for (const root of [chassis,head]) root.traverse(m=>{
    if (m.name) parts[m.name] = m
    if (m.isMesh) {
      calls++
      triangles += m.geometry.index.count / 3
    }
  })
  assert.ok(calls <= 14)
  assert.ok(triangles < 12000)
  const inner = parts['Inner arms'], outer = parts['Outer arms']
  const L = linkLength / 1000
  for (let m = 0; m <= 577; ++m) {
    for (const tilt of [-3,0,4]) for (const shift of [-0.102,0.102]) {
      const s = pose(m/1000, tilt, shift, 0.017, -0.032)
      const a = xyz(inner), b = xyz(outer)
      const c = xyz(inner,0,-L), d = xyz(outer,0,-L)
      close(a.distanceTo(c), L)
      close(b.distanceTo(d), L)
      close(a.z - b.z, s.reach - 0.033)
      close(a.y,b.y)
      close(a.z,d.z)
      close(c.z,b.z)
      close(xyz(inner,0,-L/2).distanceTo(xyz(outer,0,-L/2)), 0)
      close(c.distanceTo(xyz(parts['Front rollers'])), 0)
      close(d.distanceTo(xyz(parts['Rear rollers'])), 0)
      const drop = b.y - c.y
      assert.ok(drop <= 0.749 && drop >= 0.46325)
      assert.ok(0.46325 + 0.035 - drop <= 0.0228)
      assert.ok(drop <= 0.777 && drop >= 0.44985)
      const pivot = tiltPivot(s)
      close(xyz(parts['Tilt cradle']).distanceTo(pivot), 0)
      close(xyz(head,-shift,0.603,0.138).distanceTo(pivot), 0)
      close(xyz(inner,0,-0.531*L,0.099).distanceTo(xyz(parts['Reach rod'])), 0)
      close(xyz(parts['Tilt cradle'],0,-0.476,0.011).distanceTo(xyz(parts['Tilt rod'])), 0)
      for (const ram of ['Reach', 'Tilt']) {
        const barrel = parts[ram+' cylinder'], rod = parts[ram+' rod']
        const axis = xyz(rod).applyMatrix4(barrel.matrixWorld.clone().invert())
        close(axis.x, 0)
        close(axis.y, 0)
        const span = -axis.z
        const [min,max] = ram === 'Reach' ? [0.349,0.529] : [0.120,0.214]
        assert.ok(span > min && span < max)
      }
    }
  }
})

// Each part is contained by its convex side projection times the full
// lateral interval. Disjoint projections suffice to prove separation
// for that pose. Cylinders inside their own bearings are expected.
const cross = (u,v,w) => (v[0]-u[0])*(w[1]-u[1]) - (v[1]-u[1])*(w[0]-u[0])
function hull(vertices) {
  const points = vertices.map(([x,y,z])=>[y,z]).sort((a,b)=>a[0]-b[0] || a[1]-b[1])
  function lower() {
    const chain = []
    for (const p of points) {
      while (chain.length>1 && cross(chain.at(-2),chain.at(-1),p)<=1e-15) chain.pop()
      chain.push(p)
    }
    chain.pop()
    return chain
  }
  const left = lower()
  points.reverse()
  return left.concat(lower())
}
function separated(a,b) {
  for (let i=0; i<a.length; ++i) {
    const p = a[i], q = a[(i+1)%a.length]
    const eps = 1e-6 * Math.hypot(q[0]-p[0],q[1]-p[1])
    if (b.every(v=>cross(p,q,v)<=eps)) return true
  }
  return false
}
const seats = [
  ['Fork slide',9.525,'Tilt cradle'],
  ['Inner arms',11.1,'Rear carriage'], ['Rear carriage',12,'Reach cylinder'],
  ['Travelling head',11,'Outer arms'], ['Travelling head',18,'Tilt cradle'],
  ['Travelling head',15,'Tilt cylinder'], ['Outer arms',12,'Rear rollers'],
  ['Outer arms',15,'Inner arms'], ['Inner arms',12,'Front rollers'],
  ['Tilt rod',12,'Tilt cradle'], ['Reach rod',12,'Inner arms'],
  ['Tilt rod',19.05,'Tilt cylinder'], ['Reach rod',14.2875,'Reach cylinder'],
]
function seated(a,b) {
  return seats.some(([part,radius,seat])=> a.name===part && a.mesh.geometry.type==='CylinderGeometry' &&
    Math.abs(a.mesh.scale.x*1000-radius)<1e-7 && b.name===seat)
}
function projection(object) {
  const {position} = object.geometry.attributes
  const points = new Map()
  for (let k=0; k<position.count; ++k) {
    const p = new T.Vector3().fromBufferAttribute(position,k)
    points.set(p.toArray().map(v=>v.toFixed(7)).join(),p)
  }
  const local = [...points.values()]
  return {
    name: object.name || object.parent.name, mesh:object,
    update() {
      const box = new T.Box3()
      const vertices = local.map(p=>{
        const v = p.clone().applyMatrix4(object.matrixWorld)
        box.expandByPoint(v)
        return v.toArray()
      })
      // Ignore contact over a face or line within 1 micrometre.
      this.box = box.expandByScalar(-0.5e-6)
      this.vertices = vertices
      this.hull = null
    },
  }
}
test('7500 · rendered moving parts clear one another outside pin and cylinder fits', () => {
  const {chassis,head,pose} = fixture(()=>{})
  const parts = []
  for (const top of [chassis,head]) top.traverse(m=>{ if(m.isMesh) parts.push(projection(m)) })
  assert.ok(parts.length > 200)
  let fits=0
  for (const reach of [0,0.033,0.1,0.3,0.577]) {
    for (const tilt of [-3,-1,0,2,4]) for (const shift of [-0.102,-0.051,0,0.051,0.102]) {
      pose(reach,tilt,shift)
      for (const a of parts) a.update()
      for (let i=0; i<parts.length; ++i) for (let j=i+1; j<parts.length; ++j) {
        const a = parts[i], b = parts[j]
        if (a.name===b.name || !a.box.intersectsBox(b.box)) continue
        a.hull ??= hull(a.vertices)
        b.hull ??= hull(b.vertices)
        if (separated(a.hull,b.hull) || separated(b.hull,a.hull)) continue
        if (seated(a,b) || seated(b,a)) { fits++; continue }
        assert.fail(`${a.name} #${i} vs ${b.name} #${j} at ${reach},${tilt},${shift}`)
      }
    }
  }
  assert.ok(fits>1000)
})

test('7500 · station palette is reversible and only the Reach has painted shanks', () => {
  const bars = new T.Group(), update = barSurface(bars)
  const field = {revision:1,upper:Array.from({length:33},(_,n)=>n*5),lower:Array(33).fill(80)}
  update(field)
  for (const bar of bars.children) {
    assert.ok(bar.material.isMeshBasicMaterial)
    const {position,color} = bar.geometry.attributes
    for (let i=0; i<position.count; ++i) {
      const n = Math.round(16 + position.getX(i)/0.027)
      const mpa = bar.name.startsWith('upper') ? n*5 : 80
      assert.equal(new T.Color().fromBufferAttribute(color,i).getHex(),stressColour(mpa))
    }
  }
  update(null)
  assert.ok(bars.children.every(m=>m.material.isMeshStandardMaterial))
  const head = new T.Group()
  const bend = forkMeshes(head)
  const original = head.children[0].geometry.attributes.color.array.slice()
  const blade = {force:0,at:0}
  const forks = {left:blade,right:blade}
  bend({...forks,dock:true})
  assert.notDeepEqual(head.children[0].geometry.attributes.color.array,original)
  bend(forks)
  assert.deepEqual(head.children[0].geometry.attributes.color.array,original)
})
