// Moving parts are registered to the same inclined axes as the contacts.
// +X faces out of the lane, +Z runs across the common front beam. The
// cart origin is on the upper wearing surface, not at the stub axle.
import * as T from 'three'
import { box, cyl, mesh, group } from './art.js'
import { lanes, PB } from './pushSpec.js'

const orange=0xf47722, shade=0xc64b10, edge=0xff973a, foot=0xdd5612
const steel=0x81909a, buff=0xb6bfc1, black=0x242a30, gun=0x495159
const boltCircle=new T.CylinderGeometry(1,1,1,10)
function boss(g,c,x,y,z,r,d,axis) {
  const part=cyl(g,c,x,y,z,r,d,axis)
  part.geometry=boltCircle
}
const unit=new T.Vector3(1,1,1), {half,halfW,rail,gauge,tread,flange,axleX,axleY}=PB
const h=gauge/2, web=.00635, clearance=PB.play, shaft=.015875/2
const tabX=.544, tabY=PB.tabY ?? -.101, keeperY=PB.deck+tabY+web/2+PB.keeperGap

// Single indexed template per assembly, with linear vertex colours. This
// keeps the draw count independent of the number of bays and wheels.
function bake(make) {
  const g=new T.Group()
  make(g)
  g.updateMatrixWorld(true)
  const position=[], normal=[], color=[], index=[]
  const v=new T.Vector3(), n=new T.Matrix3()
  g.traverse(obj=>{
    if (!obj.isMesh) return
    const geometry=obj.geometry
    const {position:p,normal:norm}=geometry.attributes
    const {r,g,b}=obj.material.color, base=position.length/3
    n.getNormalMatrix(obj.matrixWorld)
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld)
      position.push(v.x,v.y,v.z)
      v.fromBufferAttribute(norm,i).applyNormalMatrix(n)
      normal.push(v.x,v.y,v.z)
      color.push(r,g,b)
    }
    if(geometry.index)for(const i of geometry.index.array)index.push(base+i)
    else for(let i=0;i<p.count;i++)index.push(base+i)
  })
  const geo=new T.BufferGeometry()
  for(const [name,data] of Object.entries({position,normal,color}))
    geo.setAttribute(name,new T.Float32BufferAttribute(data,3))
  geo.setIndex(index)
  geo.computeBoundingSphere()
  return geo
}

// The nearest stop plates are stationary. Their webs rise above the
// tracks to catch the front pallet when the cart is at the rear stop.
function tracks(g, compact = false) {
  for(const s of [-1,1]) {
    const z=s*h
    const tail=-PB.length, nose=-.018
    const oxide=.00016
    box(g,orange,(tail+nose)/2,(rail-oxide)/2,z,nose-tail,rail-oxide,rail)
    if (compact) continue
    box(g,steel,(tail+nose)/2,rail-oxide/2,z,nose-tail,oxide,.024)
    box(g,foot,-.012,.0075,z,.012,.015,.132)
    box(g,orange,-.012,.03911,z,.012,.04822,.132)
    box(g,buff,-.012,.06336,z,.012,.00028,.132)
    // Rubber snubbers, separated from the two fixed pallet stops.
    box(g,black,-.026,.051,z,.016,.023,.065)
    box(g,foot,-2.471-.0025,(rail+.125)/2,z,.01405,.125-rail,.1016)
    const rear=-(PB.start+PB.stroke+PB.half)
    box(g,black,(rear-2.466475)/2,.094,z,rear+2.466475,.062,.075)
    for(const [x,length] of [[-.0992,.1524],[-1.25,.3048]]){
      // Lift-out angle over the moving lug. Its underside sits above
      // the lug, with room for both normal side play and vertical play.
      box(g,shade,x,.006,s*(h+rail/2+.030),length,.012,.060)
      box(g,orange,x,(keeperY+.012)/2,s*.482,length,keeperY-.012,web)
      box(g,edge,x,keeperY+web/2,s*.4693,length,web,.03175)
    }
  }
  box(g,foot,-1.25,.009,0,.038,.018,gauge-rail)
}
function anchorDetail(g) {
  for(const s of [-1,1]){
    const z=s*h
    // Hollow end and front/rear rail anchorage hardware.
    box(g,black,-PB.length-.0001,rail/2,z,.0002,rail-.00534,rail-.00534)
    for(const x of [-.067,-2.427]) {
      for(const side of [-1,1]){
        const dz=z+side*.041
        if(side===s && x>-.1)continue
        box(g,foot,x,.004,z+side*.034,.066,.008,.0299)
        boss(g,gun,x,.009,dz,.011,.002)
        mesh(g,new T.CylinderGeometry(.0085,.0085,.007,6),buff,x,.0135,dz)
        boss(g,gun,x,.018,dz,.005,.002)
      }
    }
    for(const side of [-1,1]){
      const dz=z+side*.049
      boss(g,gun,-.005,.033,dz,.0085,.002,'x')
      boss(g,buff,-.003,.033,dz,.00575,.002,'x')
    }
    // Exposed painted wear edges and a pair of keeper welds.
    for(const x of [-.16,-.06,-1.37,-1.29,-1.21,-1.13])
      box(g,steel,x,.013,s*.428,.041,.003,.004)
  }
}

// The welded side angles have an open underside beside the running
// surface. The flanges roll in the recess, never through a solid beam.
function cartFrame(g, compact = false) {
  const inner=gauge/2-.046
  for(const s of [-1,1]) {
    const z=s*(inner+halfW)/2
    box(g,orange,0,compact ? -.019 : -.003175,z,2*half,compact ? .038 : .00635,halfW-inner)
    if (compact) continue
    for(const side of [inner+web/2,halfW-web/2])
      box(g,foot,0,-.022175,s*side,2*half,.03165,web)
    // The two toes meet the front rubber buffers under the load plane.
    box(g,shade,half-.007,-.0467,s*h,.014,.0598,.05)
    for(const x of [-axleX,axleX]){
      // Dropped cheeks welded to the outboard side of the cart.
      box(g,foot,x>0?x-.005:x,-.059,s*(halfW-web/2),.056,.042,web)
      // Low-poly inner sleeve remains visible beyond the detail cutoff.
      boss(g,gun,x,axleY,s*h,tread-.0008,.019,'z')
    }
  }
  for(const [x,w] of [[half-.036,.072],[0,.064],[-half+.036,.072]]){
    box(g,orange,x,compact ? -.019 : -.003175,0,w,compact ? .038 : .00635,inner*2)
    if (compact) continue
    for(const s of [-1,1])
      box(g,x>0?orange:foot,x+s*(w-web)/2,-.022175,0,web,.03165,inner*2)
  }
  if (compact) return
  // The single moving stop stands higher than both stationary stops.
  box(g,foot,half+PB.lip/4,-.019,0,PB.lip/2,.038,PB.plate)
  box(g,edge,half,(PB.stop-.0002)/2,0,PB.lip,PB.stop-.0002,PB.plate)
  box(g,buff,half,PB.stop-.0001,0,PB.lip,.0002,PB.plate)
}
function cartDetail(g){
  for(const s of [-1,1]){
    // Wear is concentrated above the two outside pallet bearers.
    for(const k of [-1,1]){
      box(g,0xffa554,0,.00007,s*(h+.016*k),2*half-.022,.00014,.004)
    }
    for(const x of [-axleX,axleX]){
      // The shaft and weld bead stay with the chassis. Only the wheel,
      // its running rim and the outer bearing race rotate.
      cyl(g,gun,x,axleY,s*.415,shaft,.071,'z')
      cyl(g,steel,x,axleY,s*(halfW+.0006),.0129,.0012,'z')
      cyl(g,gun,x,axleY,s*(halfW+.0018),.0102,.0012,'z')
      cyl(g,buff,x,axleY,s*(halfW+.0027),shaft,.0006,'z')
      cyl(g,black,x,axleY,s*.380,.0099,.002,'z')
      cyl(g,steel,x,axleY,s*.3783,shaft,.0014,'z')
      for(const k of [-1,1]) {
        box(g,shade,x+k*.018,-.038,s*(halfW-.003),.014,.003,.007)
      }
    }
    box(g,shade,half-.031,-.022,s*.036,.048,.03,.006)
    box(g,edge,half+.0004,-.037,s*.19,.0008,.002,.226)
    box(g,steel,half+.005,-.012,s*.044,.0015,.018,.003)
  }
}
// Model the two tabs independently, including a retained bent remnant
// when an uplift exceeds the strength of just one side.
function tab(g,s,bent){
  box(g,foot,tabX,(tabY-.038)/2,s*(halfW-web/2),.052,-.038-tabY,web)
  const hinge=group(g,tabX,tabY,s*(halfW-web/2))
  if (bent) hinge.rotation.x=s*1.47
  box(hinge,bent?steel:orange,0,0,s*(bent ? .003 : .013),.052,web,bent ? .009 : .030)
}

// Each transverse pair shares an angular coordinate, not a physical
// through axle. The machined steps and witness marks rotate about +Z.
function wheelPair(g) {
  for(const s of [-1,1]){
    const cheek=h+rail/2+clearance
    const roller=group(g,0,0,s*h)
    roller.rotation.x=s*Math.PI/2
    const rim=(c,y1,y2,r1,r2=r1)=>{
      mesh(roller,new T.CylinderGeometry(r2,r1,y2-y1,24,1,true),c,0,(y1+y2)/2,0)
    }
    const annulus=(c,y,ri,ro,out)=>{
      const ring=mesh(roller,new T.RingGeometry(ri,ro,24),c,0,y,0)
      ring.rotation.x=out?-Math.PI/2:Math.PI/2
    }
    const y=cheek-h
    rim(steel,-.017,-.015,tread-.002,tread)
    rim(buff,-.015,y,tread)
    annulus(steel,y,tread,flange-.0007,false)
    rim(buff,y,y+.0007,flange-.0007,flange)
    rim(gun,y+.0007,y+.00565,flange)
    rim(steel,y+.00565,y+.00635,flange,flange-.0007)
    annulus(steel,y+.00635,shaft,flange-.0007,true)
    annulus(gun,-.017,.016,tread-.002,false)
    annulus(buff,-.017,.013,.016,false)
    annulus(black,-.017,shaft,.013,false)
    // High-contrast datum on the visible inner face, offset from the
    // unpainted bearing race and running surface.
    box(roller,0xffc154,.0195,-.0172,0,.006,.0004,.0035)
    box(roller,0xffc154,flange+.0001,y+.00312,0,.0002,.0046,.0025)
  }
}

const cast = { metalness:.09, roughness:.68, vertexColors:true }
const machined = { metalness:.48, roughness:.34, vertexColors:true }
function instances(parent,name,geometry,material,count,shadow=false) {
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.name=name
  mesh.castShadow=shadow
  mesh.receiveShadow=true
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(mesh)
  return mesh
}
function changed(mesh){
  mesh.visible=mesh.count>0
  mesh.instanceMatrix.needsUpdate=true
  if(mesh.visible)mesh.computeBoundingSphere()
}
const v=new T.Vector3()
const delta=new T.Matrix4(), rolled=new T.Matrix4()
function installWheel(mesh,n,m,x,spin){
  delta.makeRotationZ(spin)
  delta.setPosition(x,axleY,0)
  mesh.setMatrixAt(n,rolled.multiplyMatrices(m,delta))
}

export class PushArt {
  constructor(scene){
    const root=this.root=group(scene)
    root.name='Pushback lanes'
    this.clip=new T.Matrix4()
    this.frustum=new T.Frustum()
    this.bounds=new T.Sphere()
    const paint=new T.MeshStandardMaterial(cast), metal=new T.MeshStandardMaterial(machined)
    const count=lanes.length
    const rails=this.rails=instances(root,'Rail beds',bake(tracks),paint,count,true)
    this.carts=instances(root,'Welded carts',bake(cartFrame),paint,count,true)
    this.fullRails = rails.geometry
    this.fullCarts = this.carts.geometry
    this.anchors=instances(root,'Track fasteners',bake(anchorDetail),metal,count)
    this.trim=instances(root,'Cart axles and welds',bake(cartDetail),metal,count)
    this.rollers=instances(root,'Flanged wheel pairs',bake(wheelPair),metal,count*2)
    // Instances can be compacted independently after the breakage of
    // one keeper. Each bent lug remains part of the moving cart.
    this.tabs=[-1,1].map(s=>[false,true].map(bent=>
      instances(root,(bent?'Bent':'Intact')+' tab '+s,bake(g=>tab(g,s,bent)),paint,count)))
    this.state=lanes.map((lane,i)=>{
      const path=new T.Matrix4().compose(lane.o,lane.q,unit)
      rails.setMatrixAt(i,path)
      return {path,mid:new T.Vector3(-PB.length/2,0,0).applyMatrix4(path),
        pose:new T.Matrix4(),p:new T.Vector3(),q:new T.Quaternion(),
        spin:NaN,broken:-1,trackSlot:-1,cartSlot:-1,dirty:true}
    })
    rails.count=count
    changed(rails)
    this.update(null)
  }
  update(s){
    this.truck=s?.o
    let moved=false
    for(let i=0;i<this.state.length;i++){
      const c=s?.push?.[i], slot=this.state[i]
      const p=c?.o || v.set(-PB.start,PB.deck,0).applyMatrix4(slot.path)
      const q=c?.q || lanes[i].q
      const spin=c?.spin || 0, broken=c?.broken || 0
      if(slot.spin===spin && slot.broken===broken && slot.p.equals(p) && slot.q.equals(q))continue
      moved=slot.dirty=true
      slot.p.copy(p)
      slot.q.copy(q)
      slot.spin=spin
      slot.broken=broken
      slot.pose.compose(p,q,unit)
      this.carts.setMatrixAt(i,slot.pose)
    }
    if(!moved)return
    this.carts.count=this.state.length
    this.carts.geometry=this.fullCarts
    changed(this.carts)
    for(const pair of this.tabs)for(const tab of pair)tab.count=0
    for(const slot of this.state){
      for(let side=0;side<2;side++){
        const tab=this.tabs[side][(slot.broken>>side)&1]
        tab.setMatrixAt(tab.count++,slot.pose)
      }
    }
    for(const pair of this.tabs)for(const tab of pair)changed(tab)
  }
  visibility(cam, compact = false){
    // Submit sub-centimetre fasteners only where they can resolve. The
    // truck monitor and main camera can be at quite different distances.
    // Falling carts are culled from their own pose, never the original bay.
    const eye=cam?.position || this.truck
    if(!eye)return
    const {anchors,trim,rollers}=this
    const frustum=cam?.projectionMatrix && this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    const near=(p,r)=>eye.distanceToSquared(p)<81 &&
      (!frustum || frustum.intersectsSphere(this.bounds.set(p,r)))
    let rows=0,carts=0,changedRows=false,changedCarts=false
    let far = compact
    for(const slot of this.state){
      if (far && (eye.distanceToSquared(slot.mid)<144 || eye.distanceToSquared(slot.p)<144)) far=false
      const railSlot=near(slot.mid,1.37)?rows++:-1
      const cartSlot=near(slot.p,.79)?carts++:-1
      if(railSlot!==slot.trackSlot){
        slot.trackSlot=railSlot
        changedRows=true
        if(railSlot>=0)anchors.setMatrixAt(railSlot,slot.path)
      }
      if(cartSlot!==slot.cartSlot || (slot.dirty && cartSlot>=0)){
        slot.cartSlot=cartSlot
        changedCarts=true
        if(cartSlot>=0){
          trim.setMatrixAt(cartSlot,slot.pose)
          installWheel(rollers,2*cartSlot,slot.pose,axleX,slot.spin)
          installWheel(rollers,2*cartSlot+1,slot.pose,-axleX,slot.spin)
        }
      }
      slot.dirty=false
    }
    // Reuse the same live instance matrices, even for derailed carts.
    // The detailed meshes enclose both silhouettes, so the conservative
    // batch bounds stay valid when returning to the working distance.
    this.rails.geometry = far ? (this.farRails ??= bake(g=>tracks(g,true))) : this.fullRails
    this.carts.geometry = far ? (this.farCarts ??= bake(g=>cartFrame(g,true))) : this.fullCarts
    if(changedRows){
      anchors.count=rows
      changed(anchors)
    }
    if(changedCarts){
      trim.count=carts
      rollers.count=2*carts
      changed(trim)
      changed(rollers)
    }
  }
}
