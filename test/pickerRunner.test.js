import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, MeshBasicMaterial, Quaternion, Vector3 } from 'three'
import { blockX, runnerWidth } from '../src/palletDims.js'
import { obb, overlap, palletBox, stockShapes } from '../src/geometry.js'
import { inspectionPallet } from '../src/forkmesh.js'
import { drawFreight } from '../src/freightArt.js'

test('5500 centre member follows the pallet type, including the two four-way decks', () => {
  assert.equal(runnerWidth(null), 0)
  for (const kind of ['ibc', 'drum'])
    assert.equal(runnerWidth({kind, runnerWidth:.08}), 0)
  for (const kind of ['cartons', 'crate', 'drums'])
    assert.equal(runnerWidth({kind}), .110)
  for (const kind of ['salt', 'chep']) {
    const p = {kind, x:0, y:0, z:0, yaw:0, runnerWidth:.08}
    assert.equal(runnerWidth(p), blockX)
    const parts = stockShapes({pocketPart:'clamp'}, palletBox(p))
    const block = parts.find(m=>m.o.x===0 && m.o.y>.021 && m.o.y<.111 && m.o.z>0)
    assert.equal(block.l[0]*2, runnerWidth(p))
  }
})

test('5500 centre timber, floor contact and reusable blade cutaway share the same width', t => {
  const previous = globalThis.document
  t.after(()=>{globalThis.document=previous})
  const ink = new Proxy({}, {get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ink})}
  const cutaway=inspectionPallet(new Group())
  const barcode=new MeshBasicMaterial()
  for(const [props,width] of [
    [{cases:[]},.094], [{source:0,picked:true},.089], [{},.110],
    [{runnerWidth:.032},.032], [{cases:[],runnerWidth:.127},.127],
    [{runnerWidth:.14},.14], [{runnerWidth:NaN},.110],
  ]){
    const p={kind:'cartons', mass:29, x:0, y:0, z:0, yaw:0, ...props}
    assert.equal(runnerWidth(p),width)
    const [,left,centre,right]=stockShapes({pocketPart:'clamp'},palletBox(p))
    assert.equal(centre.l[0]*2,width)
    assert.equal(left.l[0]*2,.11)
    assert.equal(right.l[0]*2,.11)
    for(const sign of [-1,1]){
      const tip=gap=>obb(new Vector3(sign*(width/2+.002+gap),.073,.47),
        new Quaternion(),.004,.012,.004,'clamp')
      assert.ok(!overlap(tip(.0001),centre))
      assert.ok(overlap(tip(-.0001),centre))
    }
    for(const hero of [false,true]){
      const wood=new Group()
      drawFreight(wood,p,hero,false,barcode)
      const members=wood.children.filter(m=>m.position.x===0 && m.position.y<.127)
      assert.equal(members.length,2)
      for(const m of members)assert.equal(m.scale.x,width)
    }
    cutaway.userData.setRunner(p)
    const plank=cutaway.children.find(m=>m.position.x===0 && m.position.y<.127)
    const b=new Box3().setFromObject(plank,true)
    assert.ok(Math.abs(b.max.x-b.min.x-width)<1e-7)
  }
})
