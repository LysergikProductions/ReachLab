// Optional orthographic section. Only draw after F4. Positions come from
// live collision bodies, including the carried pallet and individual blades.
import { Vector3 } from 'three'
import { isBlockPallet } from './palletDims.js'
import { truckBoxes } from './geometry.js'
import { lanes, PB, FRONT_X, onLane } from './pushSpec.js'

const teal='#67e8d5', gold='#ffbd63', red='#ff796d'
const css=`
#pushReadout {
  position:fixed; z-index:2; padding:9px 12px; pointer-events:none;
  bottom:calc(var(--foot) + var(--pad)); color:#eff4fa; overflow:hidden;
  background:#101820f5; font-size:12px; border-radius:10px; container-type:inline-size;
}
#pushReadout[hidden],body.clean #pushReadout {display:none}
#pushReadout>div {display:flex;align-items:center;gap:8px;white-space:nowrap}
#pushReadout kbd {font-size:10px;padding:2px 4px;height:auto}
#pushReadout strong {font-weight:600}
#pushReadout b {font:500 12px var(--mono)}
#pushReadout span {margin-left:auto;font-size:11px;font-weight:600}
#pushReadout canvas {display:block;width:100%;height:82px;margin:4px 0}
#pushReadout>div:last-child {
  color:#b5c1cd; font-size:11px; padding-top:6px; border-top:1px solid var(--line);
  justify-content:space-between;gap:3px
}
#pushReadout>div:last-child b {color:#fff}
@container (max-width:305px){
  #pushReadout strong {display:none}
  #pushReadout>div:last-child label b {display:block}
  #pushReadout>div:last-child label:last-child {text-align:right}
}
body.walking:has(#boardPrompt:not([hidden])) #pushReadout {bottom:calc(var(--foot) + 101px)}
@media(max-height:680px){#pushReadout canvas{height:68px}}
`

const toWorld=(c,x,y,z=0)=>new Vector3(x,y,z).applyQuaternion(c.q).add(c.o)
const px=v=>Math.round(1000*v)
const $=id=>document.getElementById(id)

export class PushReadout {
  constructor(){
    this.enabled=false
  }
  mount(){
    const style=document.createElement('style')
    style.textContent=css
    document.head.appendChild(style)
    const panel=this.panel=document.createElement('section')
    panel.className='panel'
    panel.id='pushReadout'
    panel.setAttribute('aria-label','Pushback lane side view')
    panel.innerHTML='<div><kbd>F4</kbd><strong>Pushback</strong><b></b><span></span></div>'+
      '<canvas aria-label="Rack at left, aisle at right"></canvas>'+
      '<div><label>Travel <b></b></label><label>Rollers <b></b></label><label>Speed <b></b></label></div>'
    document.body.appendChild(panel)
    this.canvas=panel.querySelector('canvas')
    this.g=this.canvas.getContext('2d')
    this.status=panel.querySelector('span')
    ;[this.id,this.travel,this.rollers,this.speed]=panel.querySelectorAll('b')
    this.size=new ResizeObserver(()=>{this.resize=true})
    for(const id of ['drive','telemetry','fleetMap'])if($(id))this.size.observe($(id))
    window.addEventListener('resize',()=>{this.resize=true})
  }
  toggle(){
    if(!this.panel)this.mount()
    this.enabled=!this.enabled
    this.panel.hidden=!this.enabled
    this.resize=true
    return this.enabled
  }
  fit(walking){
    const drive=$('drive').getBoundingClientRect()
    const right=($('telemetry').getBoundingClientRect().left||innerWidth)-12
    let left=walking?12:drive.right+12
    const raised=!walking && right-left<294
    if(raised)left=Math.max(12,right-360)
    const width=Math.min(424,Math.max(278,right-left),innerWidth-20)
    const x=Math.max(10,left+(right-left-width)/2)
    Object.assign(this.panel.style,{left:Math.round(x)+'px',width:Math.floor(width)+'px',
      bottom:raised?(innerHeight-drive.top+10)+'px':''})
    this.w=this.canvas.clientWidth
    this.h=this.canvas.clientHeight
    this.canvas.width=this.w*2
    this.canvas.height=this.h*2
    this.g.setTransform(2,0,0,2,0,0)
    this.walking=walking
    this.resize=false
  }
  update(s,walker){
    if(!this.enabled||!s?.push||document.body.classList.contains('clean'))return
    if(this.resize||!!walker!==this.walking||!this.w)this.fit(!!walker)
    const parts=walker?[]:truckBoxes(s)
    const forks=parts.filter(b=>b.kind==='fork')
    const z=walker?walker.z:forks.length?forks.reduce((n,b)=>n+b.o.z,0)/forks.length:s.o.z
    const y=walker?walker.floor+1.6:s.o.y+s.h
    if(this.world!==s.push){
      this.index=-1
      this.world=s.push
    }
    let best=Infinity, index=0
    // Hold a moving or detached cart until the operator changes lanes.
    // Otherwise choose the closest level to the present fork height.
    for(const [i,l] of lanes.entries()){
      const dz=Math.abs(z-l.z)
      const hold=i===this.index && dz<.8 && s.push[i].mode!=='rail'
      const cost=dz*dz+(hold?0:(l.y+PB.deck+.12-y)**2)-(i===this.index ? .07 : 0)
      if(cost<best){best=cost;index=i}
    }
    this.index=index
    const l=lanes[index], c=s.push[index]
    const free=c.mode==='free', lifting=c.mode==='lifting'
    const ink=free?red:lifting||c.rests<4?gold:teal
    const message=free?'Off rails':lifting?'Lifting':c.rests<4?'Partial contact':'On rails'
    const write=(el,v)=>{if(el.textContent!==v)el.textContent=v}
    write(this.id,l.label)
    write(this.status,message+(c.broken?' · Keeper failed':''))
    this.status.style.color=c.broken?red:ink
    write(this.travel,free?'—':px(c.depth)+' mm')
    write(this.rollers,c.rests+' / 4')
    write(this.speed,px(free?(c.body?.v.length()||0):Math.abs(c.speed))+' mm/s')
    this.paint(s,l,c,parts,ink)
  }
  paint(s,l,c,parts,ink){
    const {g,w,h}=this
    g.clearRect(0,0,w,h)
    // Maintain one scale on both axes. In the close view only the bottom
    // of a tall load is visible. Frame a derailed cart all the way down.
    const free=c.mode==='free'
    const left=Math.min(FRONT_X-PB.length-.08,c.o.x-.77)
    const right=Math.max(FRONT_X+1.42,c.o.x+.77)
    const bottom=Math.min(l.y-.14,c.o.y-(free ? .85 : .16))
    const top=Math.max(l.y+.49,c.o.y+(free ? .85 : .25))
    const scale=Math.min((w-8)/(right-left),(h-15)/(top-bottom))
    const X=x=>w/2+(x-(left+right)/2)*scale
    const Y=y=>h-15-(y-bottom)*scale
    const point=p=>[X(p.x),Y(p.y)]
    const lane=(x,y)=>point(onLane(l,x,y,0))
    const cart=(x,y,z)=>point(toWorld(c,x,y,z))
    const fill=(pts,col,line)=>{
      g.beginPath()
      for(const p of pts)g.lineTo(...p)
      g.closePath()
      g.fillStyle=col
      g.fill()
      if(line){g.lineWidth=1;g.strokeStyle=line;g.stroke()}
    }
    const mark=(a,b,col,width=1)=>{
      g.beginPath();g.moveTo(...a);g.lineTo(...b)
      g.strokeStyle=col;g.lineWidth=width;g.stroke()
    }
    const label=(str,x,y,colour)=>{
      g.fillStyle=colour
      g.font='500 10px Inter, sans-serif'
      g.textAlign='center'
      g.fillText(str,x,y)
    }
    const strip=(fn,x0,x1,y0,y1,col,edge)=>fill(
      [fn(x0,y0),fn(x1,y0),fn(x1,y1),fn(x0,y1)],col,edge)
    g.save()
    g.beginPath();g.rect(0,0,w,h-13);g.clip()
    const a=lane(-PB.length,0), b=lane(0,0)
    if(free && Y(0)<h) mark([0,Y(0)],[w,Y(0)],'#778592',1.4)
    for(const x of [a[0],b[0]])mark([x,0],[x,h],'#ffffff20')
    strip(lane,-PB.length,-.018,0,PB.rail,'#8d9eae','#b2c1d1')
    strip(lane,-PB.length,-PB.length+.022,0,.125,'#93a1af')
    for(const x of [-.062,-PB.length+.066]){
      const p=lane(x,0)
      g.fillStyle='#bc6735'
      g.fillRect(p[0]-.065*scale,p[1],.13*scale,.18*scale)
    }
    // Use the long axis of the actual oriented pallet or blade in the
    // side projection. The whole pallet base moves when it tips or falls.
    function drawBox(box,blade=false){
      const {o,e,l:half}=box
      if(Math.abs(o.z-l.z)>.67 || o.x+box.a<left || o.x-box.a>right ||
         o.y+box.b<bottom || o.y-box.b>top+.01)return
      const axis=blade?2:Math.abs(e[2].x)>Math.abs(e[0].x)?2:0
      const pos=(u,v)=>[X(o.x+u*e[axis].x+v*e[1].x),Y(o.y+u*e[axis].y+v*e[1].y)]
      const d=half[axis],t=half[1]
      if(blade){strip(pos,-d,d,-t,t,'#dce8f9');return}
      if(box.p?.kind==='chep'){
        strip(pos,-d,d,-t,t,'#15579e','#66baff')
        strip(pos,-d,d,t-.014,t,'#85c9ff')
        return
      }
      const deck=isBlockPallet(box.p??s.load) ? .141 : .15
      strip(pos,-d,d,-t+deck,t,'#deab5a3b','#e7b8638c')
      strip(pos,-d,d,-t,-t+deck,'#c38d48','#e7b76f')
      strip(pos,-d,d,-t+.12,-t+deck,'#efc683')
      const p=pos(0,-t+deck+.08)
      if(p[0]>22 && p[0]<w-22 && p[1]>6 && d*scale>24)
        label(Math.round(box.p?.mass??s.load?.mass)+' kg',p[0],p[1]+3,'#f6dcb0')
    }
    for(const o of s.stock)if(o.p.kind!=='drum')drawBox(o)
    for(const o of parts)if(o.kind==='load' && s.load.kind!=='drum')drawBox(o)
    for(const o of parts)if(o.kind==='fork')drawBox(o,true)
    for(const side of [-1,1]){
      const project=(x,y)=>cart(x,y,side*PB.gauge/2)
      strip(project,-PB.half,PB.half,-.038,0,ink)
      for(const end of [-1,1]){
        const [x,y]=project(end*PB.axleX,PB.axleY)
        const r=Math.max(1.35,PB.tread*scale)
        g.beginPath();g.arc(x,y,r,0,Math.PI*2)
        g.fillStyle='#11232c';g.fill()
        g.strokeStyle=ink;g.lineWidth=1.35;g.stroke()
        mark([x,y],[x+r*Math.cos(c.spin),y-r*Math.sin(c.spin)],ink)
      }
    }
    const lip=cart(PB.half,PB.stop)
    mark(cart(PB.half,-.038),lip,ink,Math.max(2,PB.lip*scale))
    const stop=lane(-.012,.0635)
    mark(lane(-.012,.015),stop,gold,2.3)
    g.restore()
    const pin=(p,x,t,col)=>{
      const centre=Math.max(27,Math.min(w-27,x))
      mark([p[0],p[1]+3],[centre,h-14],col+'99')
      label(t,centre,h-3,col)
    }
    if(!free){
      pin(lip,lip[0]-31,'Cart lip',ink)
      pin(stop,stop[0]+31,'Rail stop',gold)
    }else{
      const drop=onLane(l,-PB.start,PB.deck,0).y-c.o.y
      label('Cart centre   '+Math.abs(px(drop))+' mm '+(drop>=0?'below':'above')+' home',w/2,h-3,red)
    }
  }
}
