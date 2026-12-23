import test from 'node:test'
import assert from 'node:assert/strict'
import { placeCase } from '../src/casePacking.js'
import { caseStock, orderLines } from '../src/picker.js'
import { weighCases } from '../src/caseMass.js'

const route = orderLines.flatMap(l=>caseStock(l).slice(0,l.quantity))
const near = (a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' differs from '+b)
const top = c=>c.y+c.h/2
const bottom = c=>c.y-c.h/2
const span = (a,u,b,v)=>Math.max(0,Math.min(a+u/2,b+v/2)-Math.max(a-u/2,b-v/2))

// Independent interval checks on every prefix. The picker must be able
// to put each box down without rearranging or lifting its predecessors.
function pack(sequence) {
  let stack = Object.freeze([])
  for (const raw of sequence) {
    const item = Object.freeze({...raw})
    const c = placeCase(stack,item)
    assert.ok(c,'No placement for '+item.id+' after '+stack.map(a=>a.sku).join(', '))
    assert.notEqual(c,item)
    for (const k of ['id','source','sku','bin','colour','kg','h']) assert.equal(c[k],item[k])
    assert.ok((c.w===item.w && c.d===item.d) || (c.w===item.d && c.d===item.w))
    assert.ok(Math.abs(c.x)+c.w/2<=.5000001 && Math.abs(c.z)+c.d/2<=.6000001)
    assert.ok(bottom(c)>=.1499999 && top(c)<=1.4500001)
    let area=0, centred=false
    for (const old of stack) {
      if (top(old)>bottom(c)+1e-7) {
        const gapX=Math.abs(old.x-c.x)-(old.w+c.w)/2
        const gapZ=Math.abs(old.z-c.z)-(old.d+c.d)/2
        assert.ok(Math.max(gapX,gapZ)>=.0079999)
      }
      if (Math.abs(top(old)-bottom(c))>1e-7) continue
      area+=span(c.x,c.w,old.x,old.w)*span(c.z,c.d,old.z,old.d)
      if (Math.abs(old.x-c.x)<=old.w/2+.004001 && Math.abs(old.z-c.z)<=old.d/2+.004001) centred=true
    }
    if (bottom(c)>.1500001) assert.ok(centred && area>=.7199999*c.w*c.d)
    stack=Object.freeze([...stack,Object.freeze(c)])
  }
  return stack
}

test('Order 01 builds two balanced layers of six, one pick at a time',()=>{
  assert.equal(route.length,12)
  const cases=pack(route)
  for (const c of cases.slice(0,6)) near(bottom(c),.15)
  for (const c of cases.slice(6)) assert.ok(cases.slice(0,6).some(a=>Math.abs(top(a)-bottom(c))<1e-7))
  const p=weighCases({},cases)
  near(p.height,.75)
  near(p.mass,185)
  near(p.lateral,0)
  near(p.depth,.6)
  assert.deepEqual(pack(route.slice(0,7)),cases.slice(0,7))
})

test('A quarter turn can fit a wide case. Nothing crosses the height limit or the deck edge',()=>{
  const item={...route[0],w:1.16,d:.89,h:1.30}
  const [c]=pack([item])
  assert.equal(c.w,item.d)
  assert.equal(c.d,item.w)
  near(top(c),1.45)
  assert.equal(placeCase([c],route[0]),null)
  for (const patch of [{w:1.21},{d:1.01},{h:1.301},{h:0},{w:NaN},{kg:-1}])
    assert.equal(placeCase([],{...item,...patch}),null)
})

test('A carton can span a narrow seam but cannot bridge a void, a height step or too little bearing',()=>{
  const slab={w:.49,h:.30,d:1.2,kg:18,x:.249,y:.30,z:0}
  const other={...slab,x:-slab.x}
  const cover={w:.95,h:.2,d:1.18,kg:12}
  near(bottom(placeCase([slab,other],cover)),.45)
  assert.equal(placeCase([slab,{...other,h:.29,y:.295}],cover),null)
  assert.equal(placeCase([{...slab,x:0}],cover),null)
  const voidSides=[-1,1].map(side=>({...slab,x:side*.305,w:.39}))
  assert.equal(placeCase(voidSides,cover),null)
})

test('A heavy existing stack biases the next placement to the opposite side',()=>{
  for (const sign of [-1,1]) {
    const deck=[-1,1].map(side=>({x:side*.25,y:.3,z:0,w:.49,d:1.19,h:.30,kg:side===sign?22:8}))
    const c=placeCase(deck,{w:.43,d:1.1,h:.25,kg:12})
    assert.ok(c.x*sign<-.15)
  }
})

test('Mixed orders, repeated SKUs and shuffled runs retain safe support and balance',()=>{
  const singles=orderLines.map(l=>caseStock(l)[0])
  const repeat=singles.concat(singles).map((c,i)=>({...c,id:String(i)}))
  const stack=pack(repeat)
  assert.ok(Math.max(...stack.map(top))<=.8)
  const runs=[route.slice().reverse(),...singles.map(c=>Array(12).fill(c)),
    [...Array(6).fill(singles[5]),...Array(6).fill(singles[2])]]
  let seed=298
  const index=n=>Math.floor(n*((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32))
  for(let i=0;i<64;i++) {
    const items=route.slice()
    for(let k=items.length-1;k>0;k--) {
      const j=index(k+1)
      const temp=items[k]
      items[k]=items[j]
      items[j]=temp
    }
    runs.push(items,items.map(()=>singles[index(singles.length)]))
  }
  for(const seq of runs) {
    const cases=pack(seq.map((c,i)=>({...c,id:String(i)})))
    const p=weighCases({},cases)
    assert.ok(Math.hypot(p.lateral,p.depth-.6)<.15)
  }
})
