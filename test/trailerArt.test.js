import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Group, Raycaster, Vector3 } from 'three'
import { trailers } from '../src/trailerArt.js'
import { steelwork } from '../src/warehouseArt.js'
import { vans } from '../src/shipment.js'
import { depot } from '../src/spec.js'
import { REAR_X } from '../src/pushSpec.js'

function shells(t, scene=new Group()) {
  const old = globalThis.document
  t.after(() => { globalThis.document = old })
  const noop = () => {}
  const ctx = new Proxy({createLinearGradient:() => ({addColorStop:noop})},
    {get:(obj,key) => obj[key] ?? noop})
  globalThis.document = {createElement:() => ({getContext:() => ctx})}
  const fleet = trailers(scene, steelwork(scene))
  scene.updateMatrixWorld(true)
  return fleet
}

function cast(objects, eye, direction) {
  return new Raycaster(new Vector3(...eye),new Vector3(...direction)).intersectObjects(objects,true)
}

test('Dock shelter ends project clear of the warehouse wall on both sides of every opening', t => {
  for (const [i,trailer] of shells(t).entries()) {
    const {mouth, centre} = vans[i]
    for (const sign of [-1, 1]) {
      // Sample the exposed black strip outside the jamb and under the cap.
      const eye = [mouth+2, 3.62, centre+sign*1.81]
      const [header,wall] = cast([trailer.portal], eye, [-1,0,0])
      assert.ok(wall.distance-header.distance > .01)
    }
  }
})

test('Trailer side walls present one surface in each direction, and roof ribs clear the light lenses', t => {
  for (const [i,trailer] of shells(t).entries()) {
    const {mouth, centre, inside, ceiling} = vans[i]
    for (const [j,wall] of trailer.side.entries()) {
      const sign = j ? 1 : -1
      const eye = [mouth-7.23,1.2,centre]
      const liner = cast([wall],eye,[0,0,sign])
      assert.equal(liner.length,1)
      assert.ok(liner[0].object.material.map)
      assert.ok(Math.abs(liner[0].distance-inside/2)<1e-5)
      const outside = [eye[0],eye[1],centre+sign*6]
      const skin = cast([wall],outside,[0,0,-sign])
      assert.equal(skin.length,1)
      assert.ok(Math.abs(skin[0].distance-4.70)<1e-5)
      for (const [position,visible,hidden] of [[outside,skin,liner],[eye,liner,skin]]) {
        trailer.frame('Walk',new Vector3(...position),null)
        assert.ok(visible[0].object.visible && !hidden[0].object.visible)
      }
    }
    const [light, next] = cast([trailer.roof],[mouth-.75,1.2,centre],[0,1,0])
    assert.ok(Math.abs(light.point.y-ceiling)<1e-5)
    assert.ok(next.distance-light.distance>.004)
  }
})

test('Docks 01–11 share number plates, hoists and working-state lights, with no shutter on 12', t => {
  const scene=new Group()
  shells(t,scene)
  function faceAt(y,z) {
    const [hit]=cast([scene],[-16,y,z],[-1,0,0])
    const colour=new Color()
    hit.object.getColorAt(hit.instanceId, colour)
    return colour.getHex()
  }
  for(const [index,z] of depot.docks.entries()) {
    const id=String(index+1).padStart(2,'0')
    const board=scene.getObjectByName('Dock number '+id)
    const door=scene.getObjectByName('Sectional door '+id)
    if(id==='12'){
      assert.ok(!board && !door)
      continue
    }
    const open=vans.some(v=>v.centre===z)
    assert.equal(door.position.y,open?3.05:0)
    const centre=new Vector3(REAR_X+.087,3.27,z)
    assert.ok(board.getWorldPosition(new Vector3()).distanceTo(centre)<1e-6)
    assert.ok(board.material.polygonOffset && board.material.polygonOffsetUnits<0)
    for(const side of [-1,1]) {
      assert.equal(faceAt(3.02,z+side*1.38),0xe7a132)
      assert.equal(faceAt(2.52,z+side*1.74),open?0x382228:0xfc3732)
      assert.equal(faceAt(2.29,z+side*1.74),open?0x46f6a0:0x0b483d)
    }
  }
})
