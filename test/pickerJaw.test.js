import test from 'node:test'
import assert from 'node:assert/strict'
import {camAngle,cableGap,contactJaw,crest,swing,rest,open,
  springEye,springPost,barEye,slideX,slideZ,travel} from '../src/pickerJaw.js'

const near=(a,b,e)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b)
const span=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])

test('5500 • both links keep constant length while the springs extend through the pedal sweep',()=>{
  const bar=span(barEye,[slideX,slideZ])
  let gap=0,spring=0,stroke=-1
  for(let i=0;i<=100;i++){
    const g=cableGap(i/100), angle=camAngle(g), dist=travel(angle)
    const length=span(swing(springEye,angle),springPost)
    assert.ok(g>gap && length>spring && dist>stroke)
    near(span(swing(barEye,angle),[slideX,slideZ-dist]),bar,1e-8)
    gap=g
    spring=length
    stroke=dist
  }
  assert.equal(cableGap(0),rest)
  assert.equal(gap,open)
  near(stroke,36.2,.1)
  near(camAngle(gap)*180/Math.PI,38,.1)
})

test('5500 • every setup width opens progressively and only contacts behind the throat tangent',()=>{
  let first=0
  for(let mm=32;mm<=127;mm++){
    const half=mm/2000
    const start=contactJaw(half,.25)
    const seated=contactJaw(half,0)
    assert.equal(start.gap,rest)
    assert.equal(seated.gap,half)
    assert.ok(start.reach>first && start.reach>seated.reach)
    first=start.reach
    let gap=rest
    for(let i=1;i<=25;i++){
      const z=start.reach+(seated.reach-start.reach)*i/26
      const p=contactJaw(half,z)
      assert.ok(p.gap>=gap && p.gap<=half && p.overlap<0 && p.leverage>0)
      gap=p.gap
    }
    assert.ok(seated.fits && seated.overlap>0 && seated.leverage===0)
  }
})

test('5500 • the crest clears both corners of a skewed runner throughout insertion',()=>{
  // Project a dense, independent sample of the animated surface onto
  // the timber. The limiting surface should just graze the wood.
  for(const yaw of [-.10,-.06,-.031,0,.031,.06,.10])for(const edge of [.016,.035,.047,.055,.0635]){
    for(const z of [.018,.071,.095,.117,.129,.151]){
      const p=contactJaw(edge,z,yaw)
      // At high skew a wide runner can exceed the mechanical stop.
      if(!p.fits)continue
      let clearance=Infinity
      // At steep approach angles the front corner can also contact
      // the straight tang between the crest and the pivot.
      for(let i=0;i<=2400;i++){
        const u=(i-800)/1600
        const point=i<=800?crest(i/800):[68+76*u,157+24*u]
        const [x,d]=swing(point,camAngle(p.gap))
        const dx=x*Math.cos(yaw)+d*Math.sin(yaw)-1000*edge
        const dz=1000*z-d*Math.cos(yaw)+x*Math.sin(yaw)
        clearance=Math.min(clearance,Math.max(dx,dz))
      }
      assert.ok(clearance>-.02)
      if(p.gap!==rest)assert.ok(clearance<.1)
    }
  }
})

test('5500 • the widest runner cannot seat beyond jaw travel at high skew',()=>{
  assert.equal(contactJaw(.0635,.018,-.10).fits,false)
})
