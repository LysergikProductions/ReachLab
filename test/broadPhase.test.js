import test from 'node:test'
import assert from 'node:assert/strict'
import {fixed,fixedNear} from '../src/geometry.js'
import {trailerWorld} from '../src/trailerWorld.js'

test('Ordered fixture candidates contain every possible padded contact across both maps',()=>{
  for(const list of [fixed,trailerWorld()]){
    const s={fixed:list}
    for(let i=0;i<1200;i++){
      const x=(i%60)-37, z=((i*19)%41)-20
      const a=[0.65,1.1,3.75,4.34,5.1,7][i%6],c=a-0.04
      const inside=b=>Math.abs(x-b.o.x)<=a+b.a && Math.abs(z-b.o.z)<=c+b.c
      const all=list.filter(inside), subset=fixedNear(s,x,z,a,c).filter(inside)
      assert.equal(all.length,subset.length)
      for(let j=0;j<all.length;j++)assert.equal(all[j],subset[j])
    }
  }
})
