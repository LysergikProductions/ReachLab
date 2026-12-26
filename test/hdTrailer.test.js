import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Raycaster, Vector3 } from 'three'
import { cabinLamps, trailers } from '../src/trailerArt.js'
import { vans } from '../src/shipment.js'
import { joint } from '../src/dockSurface.js'

function fleet(t) {
  const old=globalThis.document
  t.after(()=>{ globalThis.document=old })
  const noop=()=>{}
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},
    {get:(obj,key)=>obj[key]??noop})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  return trailers(new Group(),new Map(vans.map(v=>[v.centre,new Group()])))
}

function first(group,eye,dir) {
  return new Raycaster(new Vector3(...eye),new Vector3(...dir)).intersectObject(group,true)[0]
}

test('HD bodies load on demand, preserve cutaways and restore the original van exactly',t=>{
  for (const a of fleet(t)) {
    const {body,root,yard,roof,deck}=a
    assert.equal(a.detailed,undefined)
    a.frame('Overhead',new Vector3(-26,9,a.centre),new Vector3(-26,0,a.centre))
    a.setHD(true)
    assert.ok(!a.roof.visible && !a.sill.visible && !a.side.some(g=>g.visible))
    const hdRoof=a.roof
    assert.notEqual(hdRoof,roof)
    assert.equal(roof.parent,null)
    a.frame('Walk',new Vector3(-26,1.6,a.centre),null)
    a.setHD(false)
    assert.ok(a.roof.visible && a.sill.visible && a.side.every(g=>g.visible))
    assert.ok(a.liner.every(m=>m.visible) && !a.skin.some(m=>m.visible))
    assert.equal(a.roof,roof)
    assert.equal(a.deck,deck)
    a.setHD(true)
    a.setHD(true)
    assert.equal(a.roof,hdRoof)
    assert.equal(a.body.children.length,6)
    assert.equal(a.body,body)
    assert.equal(a.root,root)
    assert.equal(a.yard,yard)
  }
})

test('HD light positions coincide with visible lenses and each cargo deck retains the lip seat',t=>{
  const floors=new Set()
  for(const [i,a] of fleet(t).entries()) {
    a.setHD(true)
    a.root.updateMatrixWorld(true)
    const {door,centre,ceiling}=vans[i]
    const lamps=cabinLamps.filter(l=>l.door===door)
    assert.equal(lamps.length,[4,3,5,0,2][i])
    for(const {x,color,power} of lamps) {
      assert.ok(power>=.4 && power<=1)
      const hit=first(a.roof,[x+.001,1.4,centre+(door===7?.037:.004)],[0,1,0])
      assert.equal(hit.object.material.emissive.getHex(),color)
      assert.ok(Math.abs(hit.point.y-ceiling)<.0002)
    }
    const deck=first(a.deck,[joint.toe-.01,1.3,centre],[0,-1,0])
    assert.ok(Math.abs(deck.point.y)<1e-6)
    assert.ok(deck.object.material.map)
    floors.add(deck.object.material.map)
    const seat=first(a.deck,[joint.toe+.08,1.3,centre],[0,-1,0])
    assert.ok(seat.point.y<-.005)
    // A nearly horizontal ray grazing the top of the liner must meet
    // the wall or ceiling, not pass through a hairline gap to the yard.
    assert.ok(first(a.body,[-24,ceiling+.020,centre],[0,0,1]))
  }
  assert.equal(floors.size,vans.length)
})

test('Door 09 has no light sources and recessed corrugations clear every contact plane',t=>{
  const a=fleet(t).find(a=>a.door===9)
  const {mouth,inside,ceiling,centre,length}=vans.find(v=>v.door===9)
  a.setHD(true)
  a.root.updateMatrixWorld(true)
  a.body.traverse(m=>{
    if (m.isMesh) assert.ok(!m.material.isMeshBasicMaterial && !m.material.emissive?.getHex())
  })
  for (const s of [-1,1]) {
    const samples=[]
    for(let j=0;j<40;j++) {
      const hit=first(a.body,[mouth-4.35-j*.012,1.51,centre],[0,0,s])
      assert.equal(hit.object.name,'Inner liner')
      samples.push(hit.distance-inside/2)
    }
    assert.ok(Math.abs(Math.min(...samples))<1e-5)
    assert.ok(Math.max(...samples)>.04 && Math.max(...samples)<.05)
  }
  const eye=[mouth-5,1.51,centre+.05]
  assert.ok(first(a.body,eye,[0,1,0]).point.y>=ceiling-1e-6)
  assert.ok(first(a.body,eye,[-1,0,0]).point.x<=mouth-length+1e-6)
  a.update({cfg:{trailerHeight:60},empty9Bed:{centre,y:.045,slope:.002}})
  a.root.updateMatrixWorld(true)
  const floor=first(a.body,eye,[0,-1,0])
  assert.ok(Math.abs(floor.point.y-(.045-.002*5))<1e-6)
  assert.equal(a.yard.position.y,.06)
})
