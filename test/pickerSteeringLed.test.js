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

test('5500 • guide triangles seek, all five blink while aligning, then stay solid until wire loss or MAN',()=>{
  // Read the final panel texture, including unlit lenses. The steering
  // LEDs are circles and must remain independent of the guide pattern.
  const before=globalThis.document, green='#45ff75', yellow='#ffe133'
  let vertices,triangles,bars,steering,message,grip,paints=0
  const paint=new Proxy({
    measureText:()=>({width:800}),
    beginPath(){vertices=[]},
    moveTo(x,y){vertices.push([x,y])},
    lineTo(x,y){vertices.push([x,y])},
    arc(x,y,r){if(r===8)steering?.push(this.fillStyle)},
    fill(){
      if(vertices.length===3)triangles?.push([this.fillStyle,vertices])
    },
    fillRect(x,y,w,h){
      if(w===480&&h===320){
        paints++;triangles=[];bars=[];steering=[];message=''
      }
      if(w===12&&h===18)bars?.push([this.fillStyle,x,y])
    },
    fillText(label,x,y){
      if(this.fillStyle==='#ff3d39')message=label
      if(label==='><')grip=[this.fillStyle,x]
    }
  },{get:(t,k)=>t[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>paint})}
  try{
    const cab=new PickerCab(new Group())
    const s={picker:true,steer:12*DEG,palletGripped:true,groundSpeed:2}
    const check=(mode,elapsed,lit,text)=>{
      s.guidance={mode,elapsed,detected:true}
      cab.update(s)
      assert.equal(cab.wireSwitch.rotation.x<0,mode!=='off')
      assert.equal(message,text)
      assert.deepEqual(triangles.map(t=>t[0]),Array(2).fill(lit?green:'#374b46'))
      assert.deepEqual(bars.map(b=>b[0]),Array(3).fill(lit===5?yellow:'#4d4b3e'))
      const powered=!s.powerLoss&&!s.pack?.depleted
      assert.equal(steering[3],powered?yellow:'#464850')
      assert.equal(grip[0],powered?'#d4fc45':'#676c73')
    }
    check('off',0,0,'7.2 km/h')
    check('search',0,2,'SEEKING')
    const count=paints
    check('search',.30,2,'SEEKING')
    assert.equal(paints,count)
    check('search',.4,0,'SEEKING')
    check('search',.7,2,'SEEKING')
    check('acquiring',0,5,'ALIGNING')
    check('acquiring',.4,0,'ALIGNING')
    check('acquiring',.7,5,'ALIGNING')
    check('locked',0,5,'7.2 km/h')
    const steady=paints
    check('locked',.4,5,'7.2 km/h')
    assert.equal(paints,steady)
    // Inward pointers flank the dashed vertical wire. Pallet feedback
    // lives outside the diagram even when gripping under auto guidance.
    const [left,right]=triangles.map(t=>t[1])
    assert.ok(left[0][0]<left[1][0]&&right[0][0]>right[1][0])
    assert.ok(bars.every(([,x])=>x===bars[0][1]&&x>left[1][0]&&x+12<right[1][0]))
    assert.equal(new Set(bars.map(b=>b[2])).size,3)
    assert.ok(grip[1]>right[0][0])
    s.gateOpen=true
    check('search',0,2,'GATE')
    check('lost',0,0,'LOST WIRE')
    s.gateOpen=false;s.powerLoss=true
    check('lost',0,0,'')
    s.powerLoss=false;s.pack={depleted:true}
    check('locked',0,0,'')
    s.pack.depleted=false;s.groundSpeed=0
    check('locked',1,5,'0.20 m')
    check('off',0,0,'0.20 m')
  }finally{
    if(before)globalThis.document=before
    else delete globalThis.document
  }
})
