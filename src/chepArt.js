// One reusable mesh per independent blue block pallet. The same timber
// dimensions determine the visible pockets and the fork contact model.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mesh, texture, rng } from './art.js'
import { blockX, blockZ, sole, bearerThickness } from './palletDims.js'
import { palletSpec } from './shipment.js'
import { palletPocket } from './spec.js'

const { width, depth, height } = palletSpec
const size=1024
const deckRow = i=>[6,128*i+4,1012,120]
const thinEdge = i=>[6,768+32*i+3,1012,26]
const face = i=>[171*i+4,899,161,121]

function timberAtlas(c){
  const rand=rng(55037)
  function wood([x,y,w,h],colour,stamp){
    c.save()
    c.translate(x,y)
    c.fillStyle=colour
    c.fillRect(-4,-3,w+8,h+6)
    // Weathered end grain, darker seams and long fork scuffs.
    for(let j=0;j<w*h/195;j++){
      c.fillStyle=j%2 ? '#051d3957' : '#bbd8ec39'
      c.fillRect(w*rand(),h*rand(),1+rand()*w*.17,.5+rand()*1.35)
    }
    if(stamp){
      c.fillStyle='#efeede'
      c.textAlign='center'
      if(stamp==='CHEP'){
        c.font='900 54px Arial'
        c.fillText('CHEP',w*.5,h*.67,w*.88)
      }else{
        c.font='bold 21px Arial'
        c.fillText('PROPERTY OF',w*.5,h*.41,w*.86)
        c.font='900 42px Arial'
        c.fillText('CHEP',w*.5,h*.75,w*.85)
      }
    }
    const shade=c.createLinearGradient(0,0,0,h)
    shade.addColorStop(0,'#c8ecff87')
    shade.addColorStop(.05,'#bfe2fd17')
    shade.addColorStop(.74,'#10253b03')
    shade.addColorStop(1,'#031b3880')
    c.fillStyle=shade
    c.fillRect(0,0,w,h)
    for(let j=0;j<w/7;j++){
      const u=w*rand(), v=(j%2?1:0)*h, wear=j%5===0
      c.fillStyle=wear ? '#dcb987bc' : '#aec2ce63'
      const gap=1+rand()*Math.min(6,h*.29)
      c.fillRect(u,v,Math.min(w-u,1+rand()*8),(v?-1:1)*gap)
      if(wear) c.fillRect(u,h*rand(),Math.min(w-u,2+rand()*13),1+rand()*1.5)
    }
    c.restore()
  }
  for(const [i,colour] of ['#105da8','#0b5098','#0a56a2','#2066b0','#073f82','#1459a1'].entries()){
    const rect=deckRow(i)
    wood(rect,colour)
    if(i>=4)continue
    const [x,y,w,h]=rect
    for(const side of [-1,0,1])for(const end of [-1,1]){
      const u=x+w*(.5+side*(width-blockX)/(2*width))+end*13+rand()*4
      const v=y+h*(.5+.29*end)+rand()*3
      c.beginPath()
      c.arc(u,v,4.6,0,2*Math.PI)
      c.fillStyle='#083664'
      c.fill()
      c.beginPath()
      c.arc(u,v,3.1,0,2*Math.PI)
      c.fillStyle='#8a98a2'
      c.fill()
    }
  }
  for(const [i,colour] of ['#2365ae','#144984','#175bb3','#0b498f'].entries())wood(thinEdge(i),colour)
  for(const [i,colour] of ['#1252a2','#0b448d','#1255a2','#194b86','#073574','#1f60a4'].entries())
    wood(face(i),colour,i===0||i===2 ? 'CHEP' : i===1?'owner':'')
}

function geometry(){
  const parts=[]
  function piece(x,y,z,w,h,d,i,block=false,top=false){
    const g=new T.BoxGeometry(w,h,d)
    const {normal,uv}=g.attributes
    for(let k=0;k<uv.count;k++){
      const nx=normal.getX(k), ny=normal.getY(k), nz=normal.getZ(k)
      let u=uv.getX(k), v=uv.getY(k)
      let rect
      if(ny){
        rect=deckRow(top && ny>0 ? i%4 : 4+i%2)
        if(d>w) [u,v]=[v,1-u]
      }else if(block){
        if(z*nz>0 && x) rect=face(x*nz<0 ? 0:2)
        else if(x*nx>0 && !z) rect=face(1)
        else rect=face(3+i%3)
      }else{
        rect=thinEdge(i%4)
        if((nx && w>d)||(nz && d>w)) u=.17*(i%5)+.18*u
      }
      uv.setXY(k,(rect[0]+u*rect[2])/size,1-(rect[1]+(1-v)*rect[3])/size)
    }
    // The block tops/bottoms are buried in the runners and bearers.
    if(block)g.setIndex(Array.from(g.index.array).filter((_,j)=>j<12 || j>=24))
    parts.push(g.translate(x,y,z))
  }
  const underside=palletPocket-bearerThickness
  for(const a of [-1,0,1]){
    const x=a*(width-blockX)/2
    piece(x,sole/2,0,blockX,sole,depth,a+1)
    piece(x,underside+bearerThickness/2,0,blockX,bearerThickness,depth,a+2)
    for(const b of [-1,0,1])
      piece(x,(sole+underside)/2,b*(depth-blockZ)/2,blockX,underside-sole,blockZ,a+b+2,true)
  }
  const plank=.156
  for(let i=-3;i<=3;i++)
    piece(0,(palletPocket+height)/2,i*(depth-plank)/6,width,height-palletPocket,plank,i+3,false,true)
  return mergeGeometries(parts)
}

let model, finish
// Subtle variations in fade survive transfer to a carried or parked truck.
// In stock the per-instance colour keeps all 60 pallets in a section in a
// single opaque draw call, with one independent transform per pallet.
const fades=[0xffffff,0xdde5ea,0xe4eeff,0xf2f5f8,0xecf0ee].map(v=>new T.Color(v))
const carriedFinishes=[]
export function emptyChep(node,p){
  model??=geometry()
  finish??=new T.MeshStandardMaterial({map:texture(size,size,timberAtlas), roughness:.9})
  const index=((p.chepLevel||1)*7+(p.chepLot||1)*3)%fades.length
  node.userData.tint=fades[index]
  let paint=finish
  if(node.parent?.name!=='stock'){
    paint=carriedFinishes[index]??=finish.clone()
    paint.color.copy(fades[index])
  }
  mesh(node,model,paint,0,0,0)
}
