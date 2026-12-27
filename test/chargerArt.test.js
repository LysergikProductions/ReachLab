import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, CatmullRomCurve3, Euler, Group, Quaternion, Vector3 } from 'three'
import { chargerArt } from '../src/chargerArt.js'
import { cordPair, guideX, guideY, guideZ, restX, restY, restZ } from '../src/chargeCord.js'
import { cableRadius, chargeSocket, polePitch } from '../src/plugSpec.js'
import { bayWorld, localBays } from '../src/bayLayout.js'
import { Fleet } from '../src/fleet.js'
import { Sim } from '../src/physics.js'
import { bays } from '../src/spec.js'

// A browser gives back the same 2D context after initial atlas creation.
// Record text positions in physical pixels, including live bay updates.
function canvas() {
  const text=[], stack=[]
  let scale=1, dy=0
  const g={
    scale(x,y){assert.equal(x,y);scale*=x},
    translate(x,y){assert.equal(x,0);dy+=y},
    save(){stack.push(dy)},
    restore(){dy=stack.pop()},
    fillText(s,x,y){text.push([s,x*scale,(y+dy)*scale])},
    fillRect(){},beginPath(){},lineTo(){},moveTo(){},closePath(){},arc(){},fill(){},stroke(){},
  }
  return {text,getContext:()=>g}
}

test('Mobile charger textures use a quarter of the pixels with unchanged UVs and meter layout', () => {
  const old=globalThis.document
  try {
    globalThis.document={createElement:canvas}
    const fleet=new Fleet(new Sim({truck:'5500',spawn:'order',mass:29}))
    const render=touch=>{
      const bank=chargerArt(new Group(),touch)
      bank.update(fleet)
      const panels=[]
      bank.traverse(node=>{
        const image=node.material?.map?.image
        if(image)panels.push({image,uv:node.geometry.attributes.uv.array})
      })
      return panels
    }
    const desktop=render(), mobile=render(true)
    assert.deepEqual(desktop.map(({image})=>[image.width,image.height]),
      [[2048,206*bays.length],[512*bays.length,840],[2048,1024]])
    assert.equal(mobile.length,desktop.length)
    assert.ok(desktop[0].image.text.some(([s])=>s==='CHARGING'))
    for(const [i,{image,uv}] of desktop.entries()){
      const reduced=mobile[i].image
      assert.equal(reduced.width,image.width/2)
      assert.equal(reduced.height,image.height/2)
      assert.deepEqual(mobile[i].uv,uv)
      assert.deepEqual(reduced.text,image.text.map(([s,x,y])=>[s,x/2,y/2]))
    }
  } finally {
    if(old)globalThis.document=old
    else delete globalThis.document
  }
})

// Measure each jacket in the rendered, rotated assembly. At either end of
// a tube, average the vertices of its ring without the repeated UV seam.
function leadEnd(lead,side,end) {
  const {position,uv}=lead.geometry.attributes
  const start=side<0?0:position.count/2
  const centre=new Vector3()
  let count=0
  for(let i=start;i<start+position.count/2;i++) {
    if(uv.getX(i)!==end || uv.getY(i)===1) continue
    centre.add(new Vector3().fromBufferAttribute(position,i))
    count++
  }
  assert.ok(count>2)
  return lead.localToWorld(centre.divideScalar(count))
}

test('Both leads meet the truck sockets, holster and reel on the rotated bank', () => {
  const old=globalThis.document
  try {
    globalThis.document={createElement:canvas}
    const truck=new Sim({truck:'4250',spawn:'charging',mass:0})
    const fleet=new Fleet(truck), bank=chargerArt(new Group())
    const check=()=>{
      bank.update(fleet)
      for(const [i,{unit}] of fleet.chargers.entries()) {
        const lead=bank.getObjectByName('Charger 0'+(i+1)+' DC pair')
        const local=(dx,y,z)=>{
          const at=bayWorld(localBays[i].x+dx,z)
          return new Vector3(at.x,y,at.z)
        }
        for(const side of [-1,1]) {
          const offset=side*polePitch/2
          const socket=unit?chargeSocket(unit.sim,side):local(restX,restY+offset,restZ)
          const guide=local(guideX+offset,guideY,guideZ)
          assert.ok(leadEnd(lead,side,0).distanceTo(socket)<.00001)
          assert.ok(leadEnd(lead,side,1).distanceTo(guide)<.00001)
        }
      }
    }
    check()
    // Bay 05 starts empty. Park slightly off-centre with a compound
    // attitude so the cable must follow all three rotations at the plug.
    const {x,z}=bays[4]
    truck.o.set(x-.15,truck.o.y,z+.12)
    truck.q.setFromEuler(new Euler(.01,Math.PI/2+.1,-.02,'YXZ'))
    truck.com=truck.world(truck.mass.c)
    assert.ok(fleet.park())
    assert.equal(truck.chargingBay,4)
    check()
    assert.equal(fleet.board(fleet.units[0]),truck)
    assert.equal(truck.chargingBay,null)
    check()
  } finally {
    if(old)globalThis.document=old
    else delete globalThis.document
  }
})

for(const dock of [false,true])test((dock?'4250':'7500')+' DC pair clears the rear corner and reel holster',()=>{
  // Truck envelope in chassis axes, cabinet furniture in bay axes.
  const rear=dock ? .195 : .34
  const body=new Box3(new Vector3(-.55,0,-1),new Vector3(.55,2,rear))
  const rail=new Box3(new Vector3(-2,.1275,16.1485),new Vector3(2,.5525,16.252))
  const holster=new Box3(new Vector3(-.56,.946,16.175),new Vector3(-.45,1.062,16.33))
  for(const [shift,z,yaw] of [[0,15.2,0],[.7,15.63-rear,25],[-.7,14.25,-25]]){
    const o=new Vector3(shift,0,z), q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw*Math.PI/180)
    const local=q.clone().invert(), rearward=new Vector3(0,0,1).applyQuaternion(q)
    const s={dock,picker:false,o,q,world:v=>v.clone().applyQuaternion(q).add(o)}
    const paths=cordPair(0,s).map((points,i)=>{
      assert.ok(points[0].distanceTo(chargeSocket(s,i?1:-1))<1e-7)
      const start=points[0].clone().sub(o).applyQuaternion(local)
      assert.ok(start.x>.55)
      assert.ok(points[1].clone().sub(points[0]).normalize().dot(rearward)>.99)
      const samples=new CatmullRomCurve3(points).getSpacedPoints(160)
      for(const p of samples){
        const inTruck=p.clone().sub(o).applyQuaternion(local)
        assert.ok(body.distanceToPoint(inTruck)>cableRadius)
        assert.ok(rail.distanceToPoint(p)>cableRadius)
        assert.ok(holster.distanceToPoint(p)>cableRadius)
      }
      // Each swept ring should turn gradually through the bend.
      for(let j=1;j<points.length-1;j++){
        const a=points[j].clone().sub(points[j-1]), b=points[j+1].clone().sub(points[j])
        assert.ok(a.angleTo(b)<Math.PI/6)
      }
      return samples
    })
    for(const a of paths[0])for(const b of paths[1])assert.ok(a.distanceTo(b)>2*cableRadius)
  }
})
