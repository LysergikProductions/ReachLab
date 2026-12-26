import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Group} from 'three'
import {Sim} from '../src/physics.js'
import {forkMeshes} from '../src/forkmesh.js'
import {heel,shankHeight,spans} from '../src/flex.js'
import {stressColour} from '../src/strain.js'
import {bladeStress} from '../src/pickerStress.js'

function colour(mesh,index){
  const attr=mesh.geometry.attributes.color
  return new Color().fromBufferAttribute(attr,index<0?attr.count+index:index).getHex()
}
function at(mesh,y,z=0){
  const pos=mesh.geometry.attributes.position
  for(let i=0;i<pos.count;i++)
    if(Math.abs(pos.getY(i)-y)<1e-6 && Math.abs(pos.getZ(i)-z)<1e-6)return colour(mesh,i)
  assert.fail('Missing fork section at '+[y,z])
}

// Each camera sees the same meshes. Switching Stress on a paused run must
// recolour both forks independently and restore the exact original finishes.
test('Blade colours track both loads, including across truck changes and a paused toggle',()=>{
  const parent=new Group(), bend=forkMeshes(parent)
  for(const truck of ['7500','4250','5500','7500']){
    const s=new Sim({truck,spawn:'open',mass:0,height:.4})
    const f=s.flex
    const field=bladeStress({flex:{left:{force:8200,at:.6},right:{force:2500,at:.46}}},s)
    bend(f)
    const steel=parent.children.map(m=>m.geometry.attributes.color.array.slice())
    const shank=colour(parent.children[0],0)
    if(!s.picker)assert.equal(shank,s.dock?0x596570:0xb62535)
    bend(f,field,stressColour)
    for(const [i,values] of [field.upper,field.lower].entries()){
      const mesh=parent.children[i]
      if(!s.picker){
        const shank=i===0?field.shanks.upper:field.shanks.lower
        for(const j of [2,8,16,24,31,32])
          assert.equal(at(mesh,shankHeight*j/spans),stressColour(shank[j]))
      }
      assert.equal(at(mesh,0,s.picker?0:-heel),stressColour(values[0]))
      assert.equal(colour(mesh,-1),stressColour(0))
      assert.notDeepEqual(mesh.geometry.attributes.color.array,steel[i])
    }
    assert.notEqual(stressColour(field.upper[0]),stressColour(field.lower[0]))
    const version=parent.children[0].geometry.attributes.color.version
    bend(f,field,stressColour)
    assert.equal(parent.children[0].geometry.attributes.color.version,version)
    bend(f,null,stressColour)
    for(const [i,mesh] of parent.children.entries())assert.deepEqual(mesh.geometry.attributes.color.array,steel[i])
  }
})

test('Shank updates preserve blade colours and blend around the forged heel',()=>{
  const parent=new Group(), bend=forkMeshes(parent)
  const s=new Sim({truck:'4250',spawn:'open',mass:0,height:.4})
  const series=mpa=>new Float64Array(spans+1).fill(mpa)
  const field={upper:series(200),lower:series(100)}
  const [left,right]=parent.children
  bend(s.flex,field,stressColour)
  assert.equal(at(left,shankHeight/2),0x596570)
  field.shanks={upper:series(40),lower:series(260)}
  bend(s.flex,field,stressColour)
  const arc=heel*(1-Math.SQRT1_2)
  assert.equal(at(left,shankHeight/2),stressColour(40))
  assert.equal(at(right,shankHeight/2),stressColour(260))
  assert.equal(at(left,arc,-arc),stressColour(120))
  assert.equal(at(right,arc,-arc),stressColour(180))
  assert.equal(at(left,0,-heel),stressColour(200))
  assert.equal(at(right,0,-heel),stressColour(100))
})
