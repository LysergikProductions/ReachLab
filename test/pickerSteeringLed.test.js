import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {PickerCab} from '../src/pickerCab.js'
import {DEG, pickerTruck} from '../src/spec.js'

test('5500 • five steering lamps show yellow from 5° through 30° on either side and go dark without power',()=>{
  // Capture the actual circular lamp fills in the changing display texture.
  const before=globalThis.document, fills=[]
  let circle=false
  const paint=new Proxy({
    measureText:()=>({width:800}),
    beginPath(){circle=false},
    arc(x,y,r,start,end){circle=end-start===2*Math.PI},
    fill(){if(circle)fills.push(this.fillStyle)}
  },{get:(t,k)=>t[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>paint})}
  try{
    const cab=new PickerCab(new Group())
    fills.length=0
    const s={picker:true,pack:{charge:85},steer:0,discAngle:0}
    const off='#464850', green='#45ff75', yellow='#ffe133', red='#ff4138'
    const check=(angle,index,colour)=>{
      s.steer=angle*DEG
      cab.update(s)
      const expected=Array(5).fill(off)
      if(colour)expected[index]=colour
      // An unchanged lamp band can reuse the previously painted texture.
      assert.deepEqual(fills.slice(-5),expected,angle+'°')
    }
    check(0,2,green)
    for(const side of [-1,1]){
      check(side*4.999,2,green)
      check(side*5,2+side,yellow)
      check(side*30,2+side,yellow)
      check(side*30.001,2+2*side,red)
      const count=fills.length
      s.discAngle=side*13*Math.PI
      check(side*pickerTruck.steerLimit/DEG,2+2*side,red)
      assert.equal(fills.length,count)
      check(side*30,2+side,yellow)
      check(side*4.999,2,green)
    }
    s.powerLoss=true
    check(0)
    s.powerLoss=false
    check(0,2,green)
    s.pack.depleted=true
    check(-60)
    s.pack.depleted=false
    check(-60,0,red)
  }finally{
    if(before)globalThis.document=before
    else delete globalThis.document
  }
})
