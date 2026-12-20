import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { dockTruck as D } from '../src/spec.js'
import { face, forkRot, dockPivot } from '../src/inertia.js'
import { mastExtension } from '../src/mast.js'
import { dockCarriage, dockBarSurface } from '../src/dockCarriage.js'
import { stressColour } from '../src/strain.js'

const near = (a,b,e=1e-8) => assert.ok(Math.abs(a-b)<e, a+' vs '+b)
const xyz = (node,x=0,y=0,z=0) => new T.Vector3(x,y,z).applyMatrix4(node.matrixWorld)
const box = node => new T.Box3().setFromObject(node,true)
function fixture() {
  const s={spec:D,cfg:{truck:'4250'},h:D.minLift,tilt:0,shift:0}
  const pivot=new T.Group(), rails=new T.Group()
  pivot.add(rails)
  pivot.position.copy(dockPivot)
  rails.position.copy(dockPivot).negate()
  const {slide, rest, update}=dockCarriage(rails,s)
  return {
    s,slide,rest,
    pose(h,tilt,shift) {
      Object.assign(s,{h,tilt,shift})
      pivot.quaternion.copy(forkRot(s))
      rest.quaternion.copy(pivot.quaternion)
      rest.position.copy(face(s))
      update(s)
      pivot.updateMatrixWorld(true)
      rest.updateMatrixWorld(true)
    }
  }
}

test('4250 • guide bearings stay in the inner channels and the double-ended ram stays on axis',()=>{
  const {s,slide,rest,pose}=fixture()
  const barrel=slide.getObjectByName('Integral sideshift cylinder')
  const rod=rest.getObjectByName('Sideshift through rod')
  const upper=slide.getObjectByName('Upper carriage rollers')
  const lower=slide.getObjectByName('Lower carriage rollers')
  const locked=rest.getObjectByName('Left fork hooks and locking pin')
  const local=new T.Matrix4()
  for (const h of [D.minLift,D.free,D.handoff,2.01,D.lift]) {
    for (const tilt of [-3,0,5]) for(let mm=-102;mm<=102;++mm) {
      const shift=mm*.001
      pose(h,tilt,shift)
      const stroke=xyz(rod).applyMatrix4(local.copy(barrel.matrixWorld).invert())
      near(stroke.x,shift)
      near(stroke.z,0)
      near(stroke.y,0)
      // Piston ring fits in the bore. Its caps stay between the yoke
      // thrust pads and the rigid polished through rod remains captured.
      assert.ok(Math.abs(stroke.x)+.010<.143)
      assert.ok(.355-Math.abs(stroke.x)>.159)
      near(xyz(locked).distanceTo(xyz(rest,-D.forkOffset)),0)
      const travel=s.h-mastExtension(s)
      near(upper.rotation.x,-(travel-D.minLift)/.038)
      near(lower.rotation.x,(travel-D.minLift)/.038)
      assert.ok(travel+lower.position.y-.038>.068)
      assert.ok(travel+upper.position.y+.038<D.collapsed)
    }
  }
})

test('4250 • fork hooks, guard and beam dimensions agree with moving limits',()=>{
  const {rest,slide,pose}=fixture()
  pose(D.minLift,0,0)
  const guard=box(rest.getObjectByName('Bolt-on load backrest')).translate(new T.Vector3(0,-D.minLift,0))
  near(guard.max.y,D.extended-D.lift,1e-7)
  near(guard.min.y,-.008)
  near(guard.max.x,.450,1e-7)
  near(guard.min.x,-.450,1e-7)
  const lower=box(rest.getObjectByName('4250 lower hook bar'))
  near(lower.min.y,D.minLift+.059)
  near(lower.min.z+D.head,D.shank)
  near(lower.max.x,.402,1e-7)
  for(const node of [rest,slide]) node.traverse(m=>{
    if (m.geometry) {
      m.geometry.computeBoundingSphere()
      assert.ok(Number.isFinite(m.geometry.boundingSphere.radius))
    }
  })
  for (const key of ['Upper','Lower']) {
    const rollers=box(slide.getObjectByName(key+' carriage rollers'))
    near(rollers.max.z,-1.454)
    near(rollers.min.z,-1.530)
  }
})

test('4250 • both visible bars use all 33 left-to-right readings and restore original steel',()=>{
  const rest=new T.Group(), label={visible:true}
  const display=dockBarSurface(rest,label)
  const bars=rest.children.map(g=>g.children[0])
  const cold=bars.map(m=>m.geometry.attributes.color.array.slice())
  const upper=Array.from({length:33},(_,k)=>8*k),lower=upper.slice().reverse()
  display({revision:1,upper,lower})
  assert.equal(label.visible,false)
  for(const [i,m] of bars.entries()) {
    const {position,color}=m.geometry.attributes
    const seen=new Set()
    for(let p=0;p<position.count;++p) {
      const x=position.getX(p)
      const j=Math.round(16+x/.025125)
      if(Math.abs(x-(j-16)*.025125)>1e-6) continue
      seen.add(j)
      const rgb=new T.Color().fromBufferAttribute(color,p)
      assert.equal(rgb.getHex(),stressColour((i?lower:upper)[j]))
    }
    assert.equal(seen.size,33)
  }
  display(null)
  assert.equal(label.visible,true)
  for(const [i,m] of bars.entries()) {
    assert.equal(m.material.isMeshStandardMaterial,true)
    assert.deepEqual(m.geometry.attributes.color.array,cold[i])
  }
})

// In the untilted frame, all poses of the side-shifting assembly are one
// translation. Each face swept through [-102,102] mm is a triangular prism.
// Test every prism against the lifting frame. This includes the annular
// barrel, end glands, piston, rod, wear pads and sliding keepers.
function triangles(root) {
  const result=[]
  root.updateMatrixWorld(true)
  root.traverse(mesh=>{
    if(!mesh.isMesh) return
    const {attributes:{position},index}=mesh.geometry
    const vertices=Array.from({length:position.count},(_,i)=>
      new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld))
    for(let j=0;j<index.count;j+=3) {
      const points=[0,1,2].map(k=>vertices[index.getX(j+k)])
      const edges=points.map((p,i)=>points[(i+1)%3].clone().sub(p))
      const normal=new T.Vector3().crossVectors(edges[0],edges[1])
      if(normal.lengthSq()<1e-26) continue
      const {min,max}=new T.Box3().setFromPoints(points)
      result.push({min,max,points,edges,normal,name:mesh.parent.name})
    }
  })
  return result
}
const unitX=new T.Vector3(1,0,0), axis=new T.Vector3()
function separated(a,b,n) {
  const a0=n.dot(a.points[0]),a1=n.dot(a.points[1]),a2=n.dot(a.points[2])
  const b0=n.dot(b.points[0]),b1=n.dot(b.points[1]),b2=n.dot(b.points[2])
  const stroke=D.side*Math.abs(n.x)
  return Math.max(a0,a1,a2)<Math.min(b0,b1,b2)-stroke ||
    Math.min(a0,a1,a2)>Math.max(b0,b1,b2)+stroke
}
function interferes(a,b) {
  if (separated(a,b,a.normal)||separated(a,b,b.normal)) return false
  for(const e of b.edges) if(separated(a,b,axis.crossVectors(e,unitX))) return false
  for(const e of a.edges) {
    if(separated(a,b,axis.crossVectors(e,unitX))) return false
    for(const q of b.edges) if(separated(a,b,axis.crossVectors(e,q))) return false
  }
  return true
}
test('4250 • complete sideshift sweep clears fixed yoke, bearings, cylinder and glands',()=>{
  const {rest,slide,pose}=fixture()
  pose(D.minLift,0,0)
  const moving=triangles(rest), fixed=triangles(slide)
  // Group by Y to skip nearly all triangle pairs before the axis tests.
  const rows=new Map(), row=y=>Math.floor(y*100)
  for(const f of fixed) for(let k=row(f.min.y);k<=row(f.max.y);k++) {
    if(!rows.has(k)) rows.set(k,[])
    rows.get(k).push(f)
  }
  let checks=0
  for(const m of moving) {
    for(let k=row(m.min.y);k<=row(m.max.y);k++) {
      const faces=rows.get(k)
      if(!faces) continue
      for(const f of faces) {
        if(f.prev===m) continue
        f.prev=m
        if(f.max.z<m.min.z || f.min.z>m.max.z || f.max.y<m.min.y || f.min.y>m.max.y ||
          f.max.x<m.min.x-D.side || f.min.x>m.max.x+D.side) continue
        ++checks
        if(interferes(f,m)) assert.fail(f.name+' × '+m.name+' at '+JSON.stringify(m.points))
      }
    }
  }
  assert.ok(checks>1000)
})
