import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3 as V} from 'three'
import {ForkFlex,spans} from '../src/flex.js'
import {seedCrack} from '../src/plastic.js'
import {forkMeshes,forkMinimum} from '../src/forkmesh.js'
import {fragmentMesh} from '../src/crackArt.js'

const points=g=>{
  const p=g.attributes.position
  const n=g.index ? p.count : g.drawRange.count
  return Array.from({length:n},(_,i)=>new V().fromBufferAttribute(p,i))
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)

test('A surface trace starts on its tensile face and follows the growing crack and the elastic section',()=>{
  const base=new Group(), pose=forkMeshes(base)
  const [left,right]=base.children
  for(const face of ['top','bottom','left','right']){
    const f=new ForkFlex(null), b=f.left
    const flaw=seedCrack(b,6,face,.45)
    pose(f)
    const detail=left.children[0]
    assert.ok(detail.visible)
    assert.equal(right.children.length,0)
    const depth=face==='top' ? p=>-p.y : face==='bottom' ? p=>.044+p.y :
      face==='left' ? p=>.051+p.x : p=>.051-p.x
    const end=()=>Math.max(...points(detail.geometry).map(depth))
    near(end(),.006)
    flaw.crack*=2
    pose(f)
    near(end(),.012)
    const before=points(detail.geometry)[0].y
    b.force=12000;b.at=.9
    pose(f)
    assert.ok(points(detail.geometry)[0].y<before-.001)
    pose(new ForkFlex(null))
    assert.equal(detail.visible,false)
  }
})

for(const [model,at,extension] of [['rounded heel',0,false],['taper',.84,false],['sleeve',1.29,true]]){
  test('The '+model+' separates at the material station with matching facets and no ghost geometry',()=>{
    const base=new Group(), pose=forkMeshes(base)
    const f=new ForkFlex(null,0,extension?'extensions':'forks',true)
    const b=f.right, stub=base.children[1]
    pose(f)
    const original=stub.geometry.attributes.position.array.slice()
    const flaw=seedCrack(b,2,'top',at)
    Object.assign(flaw,{broken:true,crack:1})
    pose(f)
    const centre=new V(.002,-.022,-.63)
    const piece=fragmentMesh({blade:b,centre})
    const skin=points(piece.geometry).map(p=>p.add(centre))
    near(Math.min(...points(stub.geometry).map(p=>p.z)),-flaw.at)
    near(Math.max(...skin.map(p=>p.z)),-flaw.at)
    near(Math.min(...skin.map(p=>p.z)),-f.length)
    const a=points(stub.children[0].geometry), b2=points(piece.children[0].geometry)
    assert.equal(a.length,b2.length)
    assert.ok(a.length>0)
    for(const p of b2)p.add(centre)
    // In an overhang cut, the six exposed triangles of each nine form
    // the mating rim. The recessed inner walls face opposite directions.
    for(let i=0;i<a.length;i+=3)if(!extension || i%27<18){
      for(let j=0;j<3;j++)near(a[i+j].distanceTo(b2[i+(3-j)%3]),0)
    }
    if(extension){
      near(Math.max(...a.map(p=>p.z)),-flaw.at+.04)
      near(Math.min(...b2.map(p=>p.z)),-flaw.at-.04)
      const inside=a.filter(p=>p.z>-flaw.at+.03)
      near(Math.max(...inside.map(p=>p.x)),.061-.009)
      near(Math.max(...inside.map(p=>p.y)),-.005)
    }
    assert.ok(piece.geometry.attributes.normal.array.every(Number.isFinite))
    pose(new ForkFlex(null,0,extension?'extensions':'forks',true))
    assert.deepEqual(stub.geometry.attributes.position.array,original)
    assert.equal(stub.geometry.drawRange.count,stub.geometry.index.count)
    assert.equal(stub.children[0].visible,false)
  })
}

test('A permanently bent tip travels with its fragment and no longer lowers the cab clearance plane',()=>{
  const base=new Group(), pose=forkMeshes(base), f=new ForkFlex(null)
  const b=f.left, flaw=seedCrack(b,2,'top',.16)
  b.plastic.Y=Float64Array.from({length:spans+1},(_,i)=>.23*(i/spans)**2)
  const axis=new V(0,1,0)
  assert.ok(forkMinimum(f,axis)<-.23)
  flaw.broken=true
  pose(f)
  const piece=fragmentMesh({blade:b,centre:new V()})
  assert.ok(Math.min(...points(piece.geometry).map(p=>p.y))<-.23)
  const bottom=Math.min(...base.children.flatMap(m=>points(m.geometry).map(p=>p.y)))
  assert.ok(bottom>-.06)
  near(forkMinimum(f,axis),bottom)
})
