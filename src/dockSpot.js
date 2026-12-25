// The 4250's twin lenses share a single footprint. Project a small angular
// grid onto the live floor instead of adding a shadow pass for the warehouse.
import { Mesh, MeshBasicMaterial, PlaneGeometry, BufferAttribute, DynamicDrawUsage, Ray, Vector3 } from 'three'
import { texture } from './art.js'
import { floorHeight } from './dockSurface.js'
import { fixedNear, hullHit } from './geometry.js'

function beamTexture() {
  return texture(128,128,g=>{
    const glow=g.createRadialGradient(64,64,0,64,64,64)
    for(const [r,colour] of [
      [0,'#74deffff'],[.17,'#319efffe'],[.33,'#0958fffa'],[.42,'#0230fff2'],
      [.48,'#001dffba'],[.56,'#001aff61'],[.74,'#002dff26'],[1,'#003bff00'],
    ]) glow.addColorStop(r,colour)
    g.fillStyle=glow
    g.fillRect(0,0,128,128)
  })
}

export class DockSpot {
  constructor(scene, optics) {
    this.optics=optics
    this.ray=new Ray()
    this.forward=new Vector3()
    this.across=new Vector3()
    this.up=new Vector3()
    this.blockers=[]
    const geo=new PlaneGeometry(1,1,12,12)
    geo.attributes.position.setUsage(DynamicDrawUsage)
    const colour=new BufferAttribute(new Float32Array(geo.attributes.position.count*4).fill(1),4)
    geo.setAttribute('color',colour.setUsage(DynamicDrawUsage))
    const material=new MeshBasicMaterial({map:beamTexture(),vertexColors:true,
      transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1})
    this.spot=new Mesh(geo,material)
    this.spot.name='4250 • rear blue floor spot'
    this.spot.renderOrder=3
    scene.add(this.spot)
    this.off()
  }
  off() {
    this.optics.setActive(false)
    this.spot.visible=false
  }
  update(s) {
    if (!s.dock || s.onFoot || s.chargingBay!=null || s.powerLoss || s.pack?.depleted ||
        s.operatorInput?.powerLoss) return this.off()
    const {optics,spot,ray,forward,across,up,blockers}=this
    optics.setActive(true)
    const {origin,direction}=ray
    optics.getWorldPosition(origin)
    optics.matrixWorld.extractBasis(across,up,forward)
    // No floor projection when overturned or pointing nearly horizontally.
    spot.visible=forward.y<-.3 && origin.y>floorHeight(s,origin.x,origin.z)
    if (!spot.visible) return
    // Cull hulls once per frame. Only nearby obstructions need per-ray tests.
    const mid=-origin.y/(2*forward.y)
    const x=origin.x+forward.x*mid, z=origin.z+forward.z*mid
    const w=Math.abs(forward.x*mid)+1.5, d=Math.abs(forward.z*mid)+1.5
    blockers.length=0
    for (const list of [fixedNear(s,x,z,w,d,origin.y),s.stock]) {
      for (const b of list) {
        if (b.o.y-b.b<origin.y && Math.abs(b.o.x-x)<b.a+w && Math.abs(b.o.z-z)<b.c+d)
          blockers.push(b)
      }
    }
    const {position,uv,color}=spot.geometry.attributes
    let clear=false
    for (let i=0;i<uv.count;i++) {
      direction.copy(forward).addScaledVector(across,(.5-uv.getX(i))*.19)
        .addScaledVector(up,(uv.getY(i)-.5)*.16)
      // Solve each ray against the drain, dock plate and sprung trailer bed.
      let t=-origin.y/direction.y
      for (let pass=0;pass<4;pass++) {
        const y=floorHeight(s,origin.x+t*direction.x,origin.z+t*direction.z)
        const next=(y-origin.y)/direction.y
        const settled=Math.abs(next-t)<.0001
        t=next
        if (settled) break
      }
      position.setXYZ(i,origin.x+t*direction.x,origin.y+t*direction.y+.008,origin.z+t*direction.z)
      let lit=t>0
      for (const hull of blockers) {
        if (hullHit(ray,hull)<t-.003) {lit=false;break}
      }
      color.setW(i,lit?1:0)
      clear ||= lit
    }
    spot.visible=clear
    position.needsUpdate=color.needsUpdate=true
    spot.geometry.computeBoundingSphere()
  }
}
