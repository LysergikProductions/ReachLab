// All labels and markers use the same coordinates as the physics geometry.
import { aisleCentres, rackRuns, depot, warehouse } from './spec.js'
import { van } from './shipment.js'

const $=id=>document.getElementById(id)
const two=n=>String(n).padStart(2,'0')
const percent=n=>Math.round(n)+'%'
const at=(x,z)=>{
  if (x<van.mouth) return 'Inside trailer'
  if (x>1 && x<13 && z>11.5 && z<18) return 'Battery bays'
  if (x<12) {
    const i=Math.min(11,Math.max(0,Math.round((z+2)/7)))
    return (x<-8?'Dock ':'Receiving · ')+two(i+1)
  }
  if (x>74) return 'East cross aisle'
  if (x>42.05 && x<47.85) return 'Centre cross aisle'
  const letter=String.fromCharCode(65+Math.max(0,Math.min(14,Math.round((z-aisleCentres[0])/6))))
  return 'Aisle '+letter
}

export class Wayfinding {
  constructor(){
    this.root=$('fleetMap')
    this.g=$('floorPlan').getContext('2d')
    this.expanded=false
    this.walk=false
    this.showMini=true
    $('planToggle').onclick=()=>this.toggle()
    $('planSize').onclick=()=>this.toggle()
    $('planClose').onclick=()=>{
      if (this.walk && !this.expanded) this.showMini=false
      this.expanded=false
      this.display()
    }
    this.display()
  }
  toggle(){
    if(this.walk && !this.showMini && !this.expanded) this.showMini=true
    else this.expanded=!this.expanded
    this.display()
  }
  mode(walk){
    this.walk=walk
    this.expanded=false
    this.display()
  }
  display(){
    this.root.hidden=!this.expanded && !(this.walk && this.showMini)
    this.root.classList.toggle('fullPlan',this.expanded)
    $('planToggle').setAttribute('aria-pressed',String(this.expanded))
    $('planSize').title=this.expanded?'Reduce map (F2)':'Show fleet and map (F2)'
    this.last=''
  }
  update(fleet,walker){
    const unit=fleet.active, s=fleet.world
    const {x,z}=walker||s.o
    const yaw=walker?walker.yaw:s.yaw()
    if(walker){
      const u=walker.nearest(fleet.units)
      const key=u?.id||''
      if(key!==this.prompt){
        this.prompt=key
        $('boardPrompt').hidden=!u
        if(u) {
          $('boardId').textContent=u.id+'   ·   '+(u.sim.dock?'4250 Dockstocker':'7500 Reach')
          $('boardPack').textContent=percent(u.sim.pack.charge)+' charge   /   '+percent(u.sim.pack.health)+' health'
        }
      }
      const zone=at(x,z)
      if ($('modelSub').textContent!==zone) $('modelSub').textContent=zone
      const speed=(walker.speed*3.6).toFixed(1)+' km/h'
      if ($('footSpeed').textContent!==speed) $('footSpeed').textContent=speed
      const angle=Math.atan2(7-x, -(16.5-z))+yaw
      $('bearing').style.transform='rotate('+angle+'rad)'
      const dist=Math.round(Math.hypot(7-x,16.5-z))
      const range=dist<=5?'Battery bays':'Battery bays · '+dist+' m'
      if($('baysRange').textContent!==range)$('baysRange').textContent=range
    }
    if(this.root.hidden) return
    const token=[x.toFixed(1),z.toFixed(1),yaw.toFixed(2),unit?.id,s.cfg.spawn,...fleet.units.map(u=>Math.round(u.sim.pack.charge))].join('/')
    if(this.last===token)return
    this.last=token
    const g=this.g, hi=this.expanded
    g.setTransform(2,0,0,2,0,0)
    g.clearRect(0,0,400,370)
    const scale=s.dockBed?3.12:3.35
    const X=x=>s.dockBed?115+x*scale:82+x*scale, Z=z=>185+(z-32.5)*scale
    const rect=(x,z,w,d,c)=>{g.fillStyle=c;g.fillRect(X(x),Z(z),w*scale,d*scale)}
    const text=(t,x,z,c,size=11,align='center')=>{
      g.textAlign=align
      g.font='600 '+size+'px Inter,Arial'
      g.textBaseline='middle'
      g.fillStyle=c
      g.fillText(t,X(x),Z(z))
    }
    rect(warehouse.west,warehouse.north,100,101,'#344453')
    if(s.dockBed)rect(van.mouth-van.length,van.centre-van.inside/2,van.length,van.inside,'#efb85a')
    for(const [i,d] of depot.docks.entries()){
      const active=i===1 && s.dockBed
      rect(-18,d-1.3,5,2.6,active?'#ffc15f':'#7c8d9b')
      if(hi||active||i%3===0||i===11)text(two(i+1),active?-29:-21.8,active?d-4.6:d,active?'#ffc15f':'#d1dae0',hi?10:15)
    }
    for (const [i,c] of aisleCentres.entries()){
      for(const [a,b] of rackRuns) for (const side of [-1,1])
        rect(a,c+side*2.35-.58,b-a,1.16,'#788e9e')
      if(hi||i%2===0) text(String.fromCharCode(i+65),78,c,'#e1e9f2',hi?12:17)
    }
    rect(2,16.1,10,.9,'#69f2d6')
    text('CHARGE',7,21.6,'#8ff6de',hi?10:13)
    if(hi) {
      text('RECEIVING',-1,58,'#92a8b9',11)
      text('A – O',45,79,'#b0bdca',10)
      g.strokeStyle='#95a9b3'
      g.beginPath()
      g.arc(X(8),Z(5),11,0,Math.PI*2)
      g.stroke()
    }
    const used=[]
    const line=fleet.units.filter(u=>u.sim.o.x>2&&u.sim.o.x<12&&Math.abs(u.sim.o.z-15.2)<.5)
      .sort((a,b)=>a.sim.o.x-b.sim.o.x)
    for(const [i,u] of fleet.units.entries()){
      const p=u.sim.o, px=Math.max(5,X(p.x)), pz=Z(p.z)
      const colour=u===unit?'#ffffff':u.sim.dock?'#ffc16a':'#6af2d2'
      g.fillStyle=colour
      g.beginPath();g.arc(px,pz,hi?3.4:4.2,0,2*Math.PI);g.fill()
      if(hi) {
        const ix=line.indexOf(u)
        let dx=ix<0?px:X(7)+(ix-(line.length-1)/2)*26,dy=pz-(ix<0?14:19)
        if(dy<9)dy=pz+15
        const occupied=()=>used.some(([a,b])=>Math.abs(dx-a)<25 && Math.abs(dy-b)<15)
        if(occupied()){
          for (let j=1;j<12 && occupied();j++) {
            dx=Math.max(15,Math.min(384,px+Math.ceil(j/2)*26*(j%2?1:-1)))
          }
        }
        used.push([dx,dy])
        g.strokeStyle=colour;g.lineWidth=1
        g.beginPath();g.moveTo(px,pz);g.lineTo(dx,dy);g.stroke()
        g.fillStyle='#13212e';g.fillRect(dx-12,dy-7,24,14)
        g.fillStyle=colour;g.textAlign='center';g.font='600 10px Inter,Arial'
        g.fillText(u.id.slice(-2),dx,dy)
        const row=$('unitRows').children[i]
        row.classList.toggle('driven',u===unit)
        row.toggleAttribute('data-dock',u.sim.dock)
        const val=[u.id,u.sim.dock?'4250':'7500',percent(u.sim.pack.charge),percent(u.sim.pack.health),Math.round(Math.hypot(p.x-x,p.z-z))+' m']
        val.forEach((v,k)=>{if(row.children[k].textContent!==v)row.children[k].textContent=v})
      }
    }
    g.save()
    g.translate(Math.max(7,X(x)),Z(z))
    g.rotate(-yaw)
    g.fillStyle='#ffffff';g.strokeStyle='#13212b';g.lineWidth=2
    const k=hi?1:1.25
    g.scale(k,k)
    g.beginPath()
    g.moveTo(0,-10);g.lineTo(6.5,7);g.lineTo(0,4);g.lineTo(-6.5,7);g.closePath()
    g.fill();g.stroke();g.restore()
  }
}
