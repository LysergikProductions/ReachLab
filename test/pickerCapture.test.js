import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { TPS, setPhysicsRate } from '../src/spec.js'
import { rest, open } from '../src/pickerClamp.js'
import { runnerWidth } from '../src/palletDims.js'
import { palletBox } from '../src/geometry.js'
import { chepFreight, saltFreight } from '../src/shipment.js'

const gap = s => s.jawLeft + s.jawRight
const near = (a,b,tol=.0004) => assert.ok(Math.abs(a-b)<tol, a+' vs '+b)
function run(s,seconds,input={}) {
  for(let i=0;i<Math.round(seconds*TPS);i++)s.step(input)
}

function pickup(hz,pallet) {
  setPhysicsRate(hz)
  const runnerWidth = typeof pallet==='number' ? pallet/1000 : undefined
  const s = new Sim({truck:'5500',spawn:'pick',mass:850,height:.083,runnerWidth})
  if(!runnerWidth){
    // One real block pallet on level ground, outside the trailer stack.
    const {x,y,z,uid,id} = s.stock.pop().p
    const p = pallet==='chep' ? chepFreight()[0] : saltFreight(s.cfg)[0]
    delete p.lot
    delete p.chepLot
    delete p.chepId
    s.stock.push(palletBox({...p,x,y,z,uid,id,yaw:0}))
  }
  return s
}

for(const [hz,pallet] of [[60,32],[120,94],[240,127],[120,'chep'],[60,'salt']]){
  test('5500 seats, carries and releases '+pallet+(typeof pallet==='number'?' mm':'')+' at '+hz+' TPS',()=>{
    const s=pickup(hz,pallet)
    const p=s.stock.at(-1).p
    const width=runnerWidth(p)
    if(typeof pallet==='number')near(width,pallet/1000)
    run(s,.5)
    near(gap(s),2*rest)
    const startZ=p.z
    let partial=false
    for(let i=0;i<4*TPS && !s.palletGripped;i++){
      s.step({drive:.18})
      if(pallet==='chep' && s.entryN>0 && p.z<startZ-.08)s.releaseHeld=true
      if(s.releaseHeld && s.clampZ<.025)break
      if(gap(s)>2*rest+.0002 && gap(s)<width-.0002)partial=true
    }
    assert.ok(partial,'runner must push the cams apart before capture')
    run(s,.6,{brake:true})
    s.releaseHeld=false
    run(s,.4)
    assert.equal(s.gripUID,p.uid)
    near(gap(s),width)
    run(s,1,{lift:1})
    run(s,.6)
    near(s.load?.mass ?? s.supportedKg,p.mass,1)
    assert.equal(s.gripUID,p.uid)
    assert.ok(s.palletGripped && s.releaseTravel===0)
    const start=s.o.z
    run(s,.8,{drive:-.2})
    assert.ok(s.o.z-start>.20,'lifted pallet must travel with the truck')
    assert.equal(s.gripUID,p.uid)
    run(s,.6,{brake:true})
    run(s,1.8,{lift:-1})
    run(s,.8)
    assert.equal(s.load,null)
    assert.equal(s.gripUID,p.uid)
    near(gap(s),width)

    const seated=s.o.z
    s.releaseHeld=true
    run(s,.1)
    assert.ok(s.releaseTravel>0 && s.releaseTravel<1)
    run(s,.09)
    near(gap(s),2*open)
    assert.ok(!s.palletGripped && s.gripN===0)
    run(s,2.5,{drive:-.24})
    assert.ok(s.o.z-seated>1.25)
    assert.equal(s.palletGripped,false)
    assert.equal(s.releaseActive,true)
    near(gap(s),2*open)
    s.releaseHeld=false
    run(s,.32)
    near(gap(s),2*rest)
  })
}

test('5500 closes unevenly on a displaced stringer, then rearms after full withdrawal',()=>{
  const s=pickup(120,94)
  const p=s.stock.pop().p
  s.stock.push(palletBox({...p,x:p.x+.012}))
  run(s,.5)
  const insert=()=>{
    for(let i=0;i<6*TPS && !s.palletGripped;i++)s.step({drive:.18})
    run(s,.5,{brake:true})
    assert.equal(s.gripUID,p.uid)
    near(gap(s),.094)
    assert.ok(s.jawLeft-s.jawRight>.006, "unequal openings as the springs centre the runner")
  }
  insert()
  s.releaseHeld=true
  run(s,.2)
  run(s,2.5,{drive:-.24})
  run(s,.5,{brake:true})
  s.releaseHeld=false
  run(s,.32)
  assert.equal(s.releaseActive,false)
  near(gap(s),2*rest)
  insert()
})

test('5500 jaws contact unsupported widths without reporting capture',()=>{
  for(const width of [.030,.133]){
    const s=pickup(120,94)
    const p=s.stock.pop().p
    s.stock.push(palletBox({...p,runnerWidth:width}))
    run(s,.5)
    for(let i=0;i<3*TPS && !(s.clampWidth && s.clampZ<.03);i++){
      s.step({drive:.18})
      assert.equal(s.palletGripped,false)
    }
    run(s,.6,{brake:true})
    near(gap(s),width)
    assert.equal(s.palletGripped,false)
    assert.equal(s.gripUID,null)
  }
})
