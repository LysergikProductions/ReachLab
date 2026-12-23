import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Raycaster,Vector3 as V} from 'three'
import {installGrip} from '../src/handle.js'
import {pickerHandle} from '../src/pickerHandle.js'
import {DEG} from '../src/spec.js'

// Probe the moulding in the roller frame, in metres.
const axis=new V(0,0,1)
function capDepth(mesh,x,z,angle){
  const start=new V(x,.04,z).applyAxisAngle(axis,angle)
  const down=new V(0,-1,0).applyAxisAngle(axis,angle)
  return new Raycaster(start,down).intersectObject(mesh)[0].distance
}

test('5500 • all three caps have a thumb hollow and a blind pin bore',()=>{
  const grip=pickerHandle(new Group())
  let last=Infinity
  for(const [,,lift] of grip.levels){
    const cap=lift.children[0].clone()
    const geo=cap.geometry
    assert.ok(geo.index.count<last)
    last=geo.index.count
    // The saddle is lower than both cheeks and rises toward the neck.
    const depth=(x,z=-.015)=>capDepth(cap,x,z,15*DEG)
    for(const side of [-1,1])assert.ok(depth(0)-depth(side*.011)>.003)
    assert.ok(depth(0)-depth(0,-.005)>.002)
    const pin=z=>capDepth(cap,0,z,116*DEG)
    assert.ok(pin(-.019)-pin(-.015)>.004)
    geo.computeBoundingBox()
    assert.ok(geo.boundingBox.max.z<-.001) // stays clear of the fixed grip
  }
})

test('5500 • lift motion matches the shared grip without replacing its paddle',()=>{
  const before=installGrip(new Group())
  const grip=pickerHandle(new Group())
  const after=installGrip(new Group())
  for(const lift of [-1,-.5,0,.5,1]){
    const command={operatorInput:{lift,joystick:-lift}}
    grip.update(command)
    after.update(command)
    for(const [i,[,,roller]] of grip.levels.entries()){
      const other=after.levels[i][2],original=before.levels[i][2]
      assert.equal(roller.rotation.z,other.rotation.z)
      assert.equal(original.rotation.z,0)
      assert.equal(original.children[0].geometry,other.children[0].geometry)
      assert.notEqual(roller.children[0].geometry,other.children[0].geometry)
    }
  }
})
