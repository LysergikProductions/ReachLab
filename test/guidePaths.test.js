import test from 'node:test'
import assert from 'node:assert/strict'
import { aisleCentres, rackRuns, depot, ground, warehouse, pickerTruck } from '../src/spec.js'
import { guidePaths, guideMagnetOffset, guideSlowDistance } from '../src/guidePaths.js'
import { wireInlays } from '../src/guideArt.js'
import { orderLines } from '../src/picker.js'
import { Sim } from '../src/physics.js'

test('Paired guide wires serve both faces of A–O across the centre cross aisle', () => {
  assert.equal(guidePaths.length,30)
  for (const [i,path] of guidePaths.entries()) {
    const {id, side, z, xMin, xMax} = path
    const row = i >> 1
    assert.equal(id,String.fromCharCode(65+row))
    assert.equal(side,i%2 ? 1 : -1)
    assert.equal(z,aisleCentres[row]+side*.936)
    assert.equal(xMin,rackRuns[0][0]-3)
    assert.equal(xMax,rackRuns.at(-1)[1]+3)
    assert.ok(xMin>warehouse.west && xMax<warehouse.east)
    for (let x=xMin; x<=xMax; x+=.25) assert.equal(ground(x,z),0)
    // The 102 mm load legs are the widest part of the picker. Leave
    // at least 20 mm outside them, including at the rack end guards.
    for(const s of depot.solid) {
      if(s.x+s.w/2<xMin || s.x-s.w/2>xMax) continue
      assert.ok(Math.abs(s.z-z)-s.d/2>pickerTruck.front+.051+.020, id+' '+s.kind)
    }
  }
})

test('Order 01 starts on its wire with every case in picking range', () => {
  const path = guidePaths[0]
  const sim = new Sim({truck:'5500',spawn:'order'})
  assert.equal(sim.o.z,path.z)
  assert.ok(sim.o.x>=path.xMin && sim.o.x<path.xMax)
  for (const {x,z} of orderLines) {
    assert.ok(x>path.xMin && x<path.xMax)
    const gap = Math.abs(z-path.z)-.60-.496
    assert.ok(Math.abs(gap-.318)<1e-6)
  }
})

test('The slab has two flush slowdown magnets 114 mm either side, 6.1 m in from each end', () => {
  const m = wireInlays()
  const {position:p, normal:n} = m.geometry.attributes
  assert.equal(guideMagnetOffset,.114)
  assert.equal(guideSlowDistance,6.1)
  assert.ok(!m.castShadow && m.receiveShadow && m.material.polygonOffset)
  const vertices = new Set()
  const key=(x,z)=>Math.round(x*1000)+','+Math.round(z*1000)
  for (let i=0;i<p.count;i++) {
    assert.equal(p.getY(i),0)
    assert.ok(n.getY(i)>.99)
    vertices.add(key(p.getX(i),p.getZ(i)))
  }
  for (const {xMin,xMax,z} of guidePaths)
    for (const x of [xMin+6.1,xMax-6.1])
      for (const dz of [-.114,.114]) assert.ok(vertices.has(key(x,z+dz)))
})
