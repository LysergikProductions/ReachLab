import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, G, TPS, setPhysicsRate } from '../src/spec.js'
import { PB, lanes, front, onLane } from '../src/pushSpec.js'
import { fixed, poseStock } from '../src/geometry.js'
import { wake } from '../src/stock.js'

const near = (a,b,tol) => assert.ok(Math.abs(a-b)<tol, a+' vs '+b+' ± '+tol)
const savedRate=TPS
test.afterEach(() => setPhysicsRate(savedRate))

// Set initial conditions once, then leave every impulse, spring and contact
// to the same step used in the browser. Home hulls are shared between runs.
function displaced(label,depth) {
  const s=new Sim({spawn:'open',mass:0})
  const i=lanes.findIndex(l=>l.label===label), lane=lanes[i], c=s.push[i]
  c.o.addScaledVector(front,-depth)
  c.depth=depth
  c.active=s.pushMoving=true
  c.boxes=c.boxes.map(b=>({
    __proto__:Object.getPrototypeOf(b), ...b, o:b.o.clone().addScaledVector(front,-depth),
  }))
  return {s,i,lane,c}
}

// Present the leading bottom edge just behind a lip. In both trials the
// pallet is initially airborne, removing deck friction as a possible catch.
function trial(moving,rise) {
  const depth=moving ? .47 : PB.stroke
  const {s,i,c,lane}=displaced('09-1-L',depth)
  const cargo=s.stock.find(b=>b.p.uid==='dock-'+i)
  const x=moving ? -PB.start-depth+PB.half-PB.lip/2 : -.018
  const y=moving ? PB.deck : PB.rail
  const foot=onLane(lane,x-.0015-cargo.l[2],y+rise,0)
  const body=wake(s,cargo)
  body.com.copy(body.c).applyQuaternion(cargo.q).add(foot)
  body.v.addScaledVector(front,.8)
  poseStock(cargo)
  const edge=()=>{
    const p=cargo.o.clone().addScaledVector(cargo.e[1],-cargo.l[1]).addScaledVector(cargo.e[2],cargo.l[2])
    if(moving){
      p.sub(c.o).applyQuaternion(c.q.clone().invert())
      p.x-=PB.half-PB.lip/2
    }else{
      p.sub(lane.o).applyQuaternion(lane.q.clone().invert())
      p.x-=x
      p.y-=y
    }
    return p
  }
  near(edge().x,-.0015,1e-9)
  near(edge().y,rise,1e-9)
  // Compare at the same time on each clock, while the high pass is
  // still clear of the stop. No truck or other pallet is touching it.
  for(let j=0;j<TPS/30;j++) s.step()
  return {s,c,i,lane,edge}
}

for(const hz of [60,120,240]){
  test('Empty pushback cart accelerates down the grade and stops at the rubber buffers at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const distance=1.12
    const {s,c}=displaced('09-1-R',distance)
    const inclination=Math.atan(PB.grade)
    const expected=G*(Math.sin(inclination)-PB.rolling*Math.cos(inclination))
    const impactTime=Math.sqrt(2*distance/expected)
    let arrival,peak=0
    for(let j=1;j<=5*TPS;j++){
      s.step()
      peak=Math.max(peak,-c.speed)
      if(j===TPS || j===2*TPS){
        assert.equal(c.rests,4)
        near(c.force,PB.mass*G*Math.cos(inclination),.05)
        near(-c.speed/(j*DT),expected,.0001)
        near(distance-c.depth,.5*expected*(j*DT)**2,expected*j*DT*DT)
        near(-c.spin*PB.tread,distance-c.depth,.0001)
      }
      if(!arrival && c.depth<.00001)arrival=j*DT
    }
    near(arrival,impactTime,DT)
    near(peak,expected*impactTime,2*expected*DT)
    near(c.depth,0,.00025)
    assert.equal(c.active,false)
    assert.equal(c.mode,'rail')
    assert.equal(c.broken,0)
  })

  test('Moving centre lip intercepts the low pallet edge but allows lift-off at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const low=trial(true,.014), high=trial(true,.029)
    const stop=low.c.boxes.find(b=>b.kind==='cart stop')
    near(stop.o.clone().sub(low.c.o).dot(stop.e[1])+stop.l[1],.01905,1e-8)
    near(low.edge().x,0,.0004)
    assert.ok(low.edge().y>0 && low.edge().y<PB.stop)
    // Transfer of forward momentum to the cart identifies real contact.
    assert.ok(low.c.speed<-.5 && high.c.speed>-.02)
    assert.ok(high.edge().x>.022 && high.edge().y>PB.stop)
    for(let j=0;j<TPS/6;j++)low.s.step()
    near(low.edge().x,0,.0005)
    near(low.edge().y,0,.0005)
    assert.ok(low.c.depth>.25 && low.c.depth<.40)
  })

  test('Front pallet bears against the two stationary stops with the cart at the back at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const low=trial(false,.014), high=trial(false,.038)
    const stops=fixed.filter(b=>b.lane===low.i && b.kind==='pallet stop')
    assert.equal(stops.length,2)
    for(const stop of stops){
      const railHeight=stop.o.clone().sub(low.lane.o).dot(stop.e[1])+stop.l[1]-PB.rail
      near(railHeight,.0254,1e-8)
    }
    assert.ok(low.edge().x<.00025 && low.edge().x>-.002)
    // The lower edge pitches down after impact. Check the swept contact
    // against the rail surface even on the longest integration step.
    near(low.edge().y,0,.00025)
    assert.ok(high.edge().x>.022 && high.edge().y>.0254)
    near(low.c.depth,high.c.depth,.00005)
  })
}
