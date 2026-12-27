import { PickerCab } from './pickerCab.js'
import { PickerChassis } from './pickerChassis.js'
import { BatteryLeads } from './batteryLeads.js'
import { bays, parkedBattery } from './batteryBay.js'
// A parked machine keeps its actual Sim pose and carried load. Bake the
// frame separately from the floating carriage, retaining the fork profiles,
// flex, sleeves, attachment and head transforms. The nearest machine on
// foot borrows the high-detail live Vehicle, including the real controls.
import * as T from 'three'
import { batch, box, cyl, decal, group, mesh, pi, radial, releaseBatch, rod, roundBox, sign, texture } from './art.js'
import { parkedTyres } from './dockTyres.js'
import { bakeTrim } from './trim.js'
import { logo } from './coachwork.js'
import { dockPivot, face, forkRot, tiltPivot, up } from './inertia.js'
import { mastExtension } from './mast.js'
import { linkage } from './reachAssembly.js'
import { makeGripper } from './gripper.js'
import { forkMeshes } from './forkmesh.js'
import { pocketBase } from './flex.js'
import { floorTerrain, bedAt } from './dockSurface.js'
import { cargo, updateTankArt } from './depot.js'

const red=0xcb1528, burgundy=0x911223, ink=0x171c21, steel=0x333a42,
  dark=0x22282e, trim=0x49515a, wear=0x909da7, amber=0xffb425, both=[-1,1]

// Compact dished hub and eight bolts. The four rubber bands share a draw.
const pressRim=new T.LatheGeometry([[0,-.086],[.143,-.086],[.143,.086],
  [.128,.086],[.115,.054],[0,.054]].map(p=>new T.Vector2(...p)),32).rotateZ(-pi/2)
const lug=new T.CylinderGeometry(.0126,.0126,.017,6).rotateZ(-pi/2)
function driveHub(g,{axleX:x,radius:y,z,spin}) {
  const side=Math.sign(x)
  mesh(g,pressRim,ink,x,y,z).scale.x=side
  cyl(g,dark,x+side*.057,y,z,.058,.009,'x')
  for(let j=0;j<8;j++){
    const a=pi*(j+.5)/4-spin
    mesh(g,lug,wear,x+side*.062,y+Math.cos(a)*.087,z+Math.sin(a)*.087).rotation.x=a
  }
}

// Stamp each side profile across the truck. Both openings stay clear all
// the way down to the sill, including behind the grip in each retainer.
const pressings=new Map()
function bayFrame(g,model){
  const dock=model==='4250'
  if(!pressings.has(model)){
    const bevel=.003
    function stamp(path,left,right,b=bevel){
      const depth=right-left-2*b
      return new T.ExtrudeGeometry(path,{depth,bevelSize:b,bevelThickness:b,
        bevelSegments:1,curveSegments:4}).rotateY(-pi/2).translate(right-b,0,0)
    }
    // Side elevation in Z, Y. Allow for the rolled edge around the arch.
    const front=(dock ? -.894 : -.565)-bevel, back=(dock ? -.397 : -.185)+bevel
    const lintel=(dock ? .945 : .889)+bevel, sill=(dock ? .127 : .165)-bevel
    const seam=dock ? .401 : .302, nose=dock ? -1.271 : -.669, rear=dock ? -.323 : -.119
    const hoodFoot=seam+bevel, panTop=seam-bevel
    const top=dock ? 1.072 : 1.112, radius=dock ? .054 : .018
    function hood(pocket=false,lip=lintel){
      const p=new T.Shape()
      p.moveTo(nose,hoodFoot+.036)
      p.lineTo(nose,top-.04)
      p.quadraticCurveTo(nose,top,nose+.04,top)
      p.lineTo(rear-.03,top)
      p.quadraticCurveTo(rear,top,rear,top-.03)
      p.lineTo(rear,hoodFoot)
      p.lineTo(back,hoodFoot)
      p.lineTo(back,lip-.055)
      p.quadraticCurveTo(back,lip,back-.055,lip)
      if(pocket && !dock){
        p.lineTo(-.460,lip)
        p.lineTo(-.460,1.020)
        p.lineTo(-.550,1.020)
      }
      p.lineTo(front+radius,lip)
      if(pocket && dock){
        // The 4250 has a side recess that opens into the battery bay.
        p.quadraticCurveTo(-.885,lip,-.890,.929)
        p.lineTo(-1.003,.929)
        p.lineTo(-1.003,.535)
        p.lineTo(-.991,.513)
        p.lineTo(front,.507)
      }else{
        p.quadraticCurveTo(front,lip,front,lip-radius)
      }
      p.lineTo(front,hoodFoot)
      p.lineTo(nose+.036,hoodFoot)
      p.quadraticCurveTo(nose,hoodFoot,nose,hoodFoot+.036)
      return p
    }
    // Only the right-hand section has a socket. The reach connector sits
    // up behind a continuous outer sheet, accessible from underneath.
    const plain=hood()
    const skins=dock
      ? [stamp(plain,-.527,.464),stamp(hood(true),.464,.527)]
      : [stamp(plain,-.536,.4955),stamp(hood(true),.4955,.534),stamp(hood(false,.888),.534,.536,.00055)]
    const start=dock ? -1.122 : -.689, end=dock ? .189 : .329
    const bottom=dock ? .072 : .154, deck=dock ? .273 : .338
    const pan=new T.Shape()
    pan.moveTo(start,panTop)
    pan.lineTo(front,panTop)
    pan.lineTo(front,sill)
    pan.lineTo(back,sill)
    pan.lineTo(back,panTop)
    pan.lineTo(rear,panTop)
    pan.lineTo(rear,deck)
    pan.lineTo(end-.035,deck)
    pan.quadraticCurveTo(end,deck,end,deck-.035)
    pan.lineTo(end,bottom+.05)
    pan.quadraticCurveTo(end,bottom,end-.05,bottom)
    pan.lineTo(start+.035,bottom)
    pan.quadraticCurveTo(start,bottom,start,bottom+.035)
    pan.closePath()
    const half=dock ? .528 : .54
    pressings.set(model,[skins,stamp(pan,-half,half)])
  }
  const [skins,pan]=pressings.get(model)
  for(const skin of skins)mesh(g,skin,red,0,0,0)
  mesh(g,pan,dark,0,0,0)
  // Recessed guides, roller bed and cover close the gaps around the case
  // at a direct side view. The returned battery group uses millimetres.
  const bay=parkedBattery(g,model)
  const {face,span,width,sill,crown,top,roof}=bays[model], guide=(span-width)/2
  for(const k of both)box(bay,ink,0,(roof+sill)/2,k*(width+guide)/2,2*face-8,roof-sill+8,guide+6)
  box(bay,dark,0,(sill+crown)/2,0,2*face-12,crown-sill+6,span+6)
  box(bay,ink,0,(top+roof)/2,0,2*face-56,roof-top+6,span+6)
}

function reachBody(g,s) {
  bayFrame(g,'7500')
  roundBox(g,trim,0,1.097,-.392,1.01,.174,.498,.06)
  box(g,ink,0,.314,.099,.58,.042,.433)
  for(let i=-5;i<=5;i++)box(g,trim,.042*i,.336,.105,.014,.004,.391)
  box(g,ink,-.082,.35,.087,.206,.023,.215)
  for(let i=0;i<5;i++)box(g,dark,-.082,.363,.01+i*.038,.161,.003,.012)
  box(g,dark,0,.827,-.12,.623,.33,.14)
  for(let i=0;i<5;i++)box(g,burgundy,0,.575+i*.021,-.087,.291,.012,.018)
  box(g,steel,0,.773,-.119,.64,.54,.071)
  for(const k of both){
    const x=k*.39
    box(g,dark,x,.371,-.073,.182,.08,.11)
    roundBox(g,red,x,.723,.089,.285,.768,.463,.116)
    roundBox(g,steel,k*.362,1.112,.042,.344,.142,.522,.069)
    for(let i=0;i<3;i++)box(g,burgundy,k*.537,.318+i*.024,-.617,.005,.01,.075)
    for(let i=0;i<5;i++)box(g,ink,k*.533,.982-i*.029,.012,.004,.013,.107)
    box(g,dark,k*.284,.632,.105,.066,.639,.353)
    box(g,steel,k*.30,.484,.226,.025,.226,.071)
    for(let i=0;i<5;i++){
      box(g,ink,k*.394,.551+i*.026,.323,.08,.012,.005)
      box(g,ink,k*.464,.551+i*.026,.302,.062,.012,.005).rotation.y=k*.53
    }
    const rear=group(g,k*.347,0,0)
    rear.rotation.y=s.wheels[k<0 ? 3 : 2].steer
    cyl(rear,k<0?0xad2829:0x937867,0,.155,0,.155,.116,'x')
    cyl(rear,trim,0,.155,0,.107,.121,'x')
    const a=k*s.spec.front
    box(g,steel,k*.504,.148,-.70,.168,.197,.26)
    box(g,steel,a,.084,-1.137,.12,.085,.653)
    rod(g,steel,[k*.503,.15,-.666],[a,.084,-.939],.115)
    for(const side of both){
      box(g,steel,a+side*.052,.062,-1.576,.018,.086,.284)
      cyl(g,0xba5f46,a,.062,-1.578+side*.0665,.0635,.084,'x')
      cyl(g,ink,a,.062,-1.578+side*.0665,.022,.127,'x')
    }
    box(g,dark,k*.417,2.252,-.749,.08,.207,.328)
    box(g,0xfff4d8,k*.437,2.192,-.742,.055,.04,.009)
    box(g,dark,k*.396,1.45,-.608,.024,.601,.042)
    box(g,ink,k*.334,1.43,-.602,.107,.377,.04)
    box(g,wear,k*.334,1.43,-.578,.09,.301,.004)
    // Arched guard with narrow longitudinal ribs and six clear slots.
    for(const r of [.097,.232,.367,.481]){
      for(const j of [-1,1]){
        const outer=r>.4
        const part=box(g,outer?dark:steel,r*k,outer ? 2.294 : 2.327,-.202+j*.263,outer ? .082 : .016,outer ? .112 : .042,.529)
        part.rotation.x=j*.085
      }
    }
  }
  // Raised protective cheek and red welt around the angled control grip.
  roundBox(g,ink,.439,1.236,.021,.127,.231,.365,.053)
  roundBox(g,dark,.354,1.184,.159,.279,.132,.112,.044)
  box(g,red,.443,1.162,.218,.139,.015,.008)
  rod(g,red,[.503,1.189,.169],[.503,1.306,-.058],.012)
  box(g,ink,0,2.282,.312,1.04,.091,.052)
  box(g,dark,0,2.296,-.701,1.001,.065,.056)
  cyl(g,ink,.448,2.39,.173,.066,.068)
  cyl(g,0xff9f13,.448,2.458,.173,.055,.091)
  cyl(g,dark,.448,2.51,.173,.056,.009)
}

function dockBody(g,s) {
  bayFrame(g,'4250')
  box(g,ink,.173,.277,-.07,.414,.026,.499)
  roundBox(g,steel,0,1.077,-.579,1.019,.144,.553,.05)
  roundBox(g,trim,-.272,.658,-.086,.456,.757,.528,.076)
  box(g,dark,-.048,.649,-.076,.019,.734,.465)
  box(g,ink,.248,.287,-.052,.207,.022,.261)
  for(let i=0;i<5;i++)box(g,dark,.248,.3,-.14+.044*i,.182,.006,.017)
  box(g,dark,.395,.916,-.074,.054,.524,.437)
  box(g,dark,.201,.592,-.321,.359,.594,.011)
  box(g,red,-.286,.763,.175,.302,.721,.032)
  for(let i=0;i<5;i++)box(g,burgundy,-.306,.952+.032*i,.192,.175,.014,.005)
  for(const k of both){
    const x=k*.452
    roundBox(g,red,x,.78,-.103,.151,.781,.586,.066)
    box(g,dark,x,.324,-.107,.148,.155,.565)
    for(let i=0;i<4;i++)box(g,burgundy,k*.527,.215+i*.032,-1.04,.008,.013,.117)
    box(g,amber,k*.527,.436,-.949,.01,.13,.026)
  }
  parkedTyres(g,s)
  for(const w of s.wheels)if(w.powered)driveHub(g,w)
  for(let j=0;j<8;j++)box(g,ink,0,.5+.029*j,-1.275,.52,.012,.008)
  const rear=group(g)
  rear.rotation.y=s.steer
  for(const w of s.wheels)if(!w.powered)cyl(rear,ink,w.axleX,w.radius,0,.083,w.width,'x')
  // The 4250 guard is cantilevered from the left posts only.
  rod(g,dark,[-.449,1.127,-.80],[-.449,2.164,-.392],.076)
  box(g,dark,-.449,1.62,.099,.072,1.09,.068)
  for(const x of [-.45,0,.481]){
    const w=x<0 ? .088 : x>0 ? .026 : .018
    box(g,ink,x,2.182,-.104,w,.086,.574)
    box(g,ink,x,2.151,-.623,w,.079,.489).rotation.x=-.144
  }
  for(let i=0;i<9;i++){
    const z=-.841+i*.125
    box(g,dark,0,2.193-Math.max(0,-z-.39)*.144,z,.96,.066,i%8 ? .014 : .045)
  }
  box(g,ink,-.331,2.087,.107,.073,.111,.072)
  box(g,0x253fba,-.331,2.086,.146,.048,.071,.009)
}

function operatorBay(g,dock) {
  const z=dock ? -.265 : -.153, adjust=dock ? -.079 : 0
  cyl(g,ink,-.306,1.187+adjust,z+.195,.105,.043)
  cyl(g,trim,-.306,1.211+adjust,z+.195,.074,.01)
  cyl(g,ink,-.351,1.238+adjust,z+.24,.024,.047)
  roundBox(g,ink,.303,1.157,z,.265,.179,.312,.058)
  rod(g,dark,[.274,1.192,z],[.226,1.338,z-.059],.039)
  roundBox(g,ink,.225,1.345,z-.063,.065,.137,.099,.022).rotation.x=-.38
  box(g,red,.195,1.381,z-.053,.021,.038,.04)
  box(g,trim,0,1.187,z-.297,.247,.103,.203).rotation.x=-.21
  cyl(g,red,.11,1.241,z-.28,.024,.039)
  const x=dock ? -.339 : -.278, y=dock ? 1.816 : 2.019, mz=dock ? -.495 : -.517
  rod(g,dark,[dock ? -.45 : -.366,y,dock ? -.527 : -.702],[x,y,mz],.026)
  roundBox(g,dark,x,y,mz,.228,.151,.048,.014)
  box(g,0x0f1e23,x,y,mz+.025,.196,.116,.003)
}

function mast(g,s,head,carriage) {
  const dock=s.dock, extra=mastExtension(s), h=s.spec.collapsed
  const pivot=dock?dockPivot:new T.Vector3(0,0,-.745)
  const tilt=group(g,...pivot.toArray()), rails=group(tilt,...pivot.clone().negate().toArray())
  if(dock)tilt.quaternion.copy(head.quaternion)
  else {
    const arm=Math.max(.8,s.h+.37)
    tilt.rotation.set(Math.atan2(s.mastDZ||0,arm),0,-Math.atan2(s.mastDX||0,arm))
  }
  for(let i=0;i<3;i++){
    const y=extra*.5*i
    const x=(dock?[.303,.245,.19]:[.365,.302,.246])[i]
    const z=dock?(-1.465-.014*i):-.745
    const top=h+y, mid=top-h*.5+.032
    for(const k of both){
      box(rails,dark,k*x,mid,z,.035,h-.064,.102)
      for(const d of both){
        box(rails,steel,k*x,mid,z+d*.05,.055,h-.064,.013)
        box(rails,wear,k*(x-.019),mid,z+d*.058,.007,h-.066,.003)
      }
      if(!i&&dock)box(rails,red,k*.334,1.501,z,.006,.90,.092)
      if(i===2){
        box(rails,trim,k*(x-.035),mid,z-.04,.018,h-.181,.018)
        cyl(rails,ink,k*(x-.035),top-.129,z,.052,.037,'x')
        cyl(rails,wear,k*(x-.035),top-.129,z,.021,.041,'x')
      }
    }
    box(rails,dark,0,top-(dock ? .038 : .207-.082*i),z+.046,2*x+.052,.074,.038)
  }
  for(const k of both){
    const x=(dock ? .126 : .307)*k, z=dock ? -1.449 : -.747
    cyl(rails,ink,x,h*.393,z,.029,h*.733)
    cyl(rails,wear,x,h*.759+extra*.25,z,.019,h*.319+extra*.5)
    if(dock){
      // The links travel with the carriage in the tilted slide.
      const u=.272*k-s.shift
      rod(carriage,steel,[u,.43,s.spec.head-1.46],[u,.43,s.spec.head-1.62],.079)
    }
  }
  if(!dock){
    // These dimensions are in chassis axes. Bake them in heel space
    // so the pantograph rises with the head while tilt stays constant.
    const arms=group(carriage)
    arms.quaternion.copy(head.quaternion).invert()
    arms.position.copy(head.position).negate().applyQuaternion(arms.quaternion)
    const pin=tiltPivot(s), p=linkage(s.reach,s.tilt)
    const y=pin.y+.171, rear=pin.z+.089+s.reach, front=rear-.001*p.span
    for(const k of both){
      for(const j of [0,1]){
        const x=k*(j ? .224 : .186)
        const arm=rod(arms,j?trim:steel,[x,y,j?front:rear],[x,y-.001*p.drop,j?rear:front],.085)
        arm.scale.x=.024
        cyl(arms,wear,x,y-.0005*p.drop,(front+rear)/2,.029,.03,'x')
      }
      box(arms,steel,.289*k,y-.362,rear+.085,.064,.78,.174)
      box(arms,dark,.259*k,y-.36,front-.065,.047,.738,.133)
    }
  }
  const high=dock ? 1.219 : .892, low=dock ? .589 : .634, w=dock ? .899 : .876
  for(const k of both){
    box(carriage,ink,k*(w-.034)/2,high*.51,.043,.034,high*.98,.042)
    box(carriage,amber,k*(w-.034)/2,high-.184,.02,.018,.078,.005)
    box(carriage,dock?trim:red,k*.271,.45,.055,.085,.127,.067)
  }
  for(const y of [.122,.461])box(carriage,steel,0,y,.065,w-.055,.069,.045)
  for(const y of [low,high-.019])box(carriage,ink,0,y,.042,w,.034,.042)
  for(let j=-3;j<=3;j++)box(carriage,dark,j*.105,(low+high)*.5,.043,.014,high-low-.028,.023)
}

function livery(root,s) {
  releaseBatch(root)
  const d=s.dock
  const type=sign(d?'4250':'7500','#1c232a','#f7f5ed',3,'900')
  for(const k of both){
    const angle=k*pi/2
    if(d){
      decal(root,type,k*.528,.787,k>0 ? -1.133 : -1.104,k>0 ? .218 : .251,.082,angle)
      decal(root,logo(),k*.5285,.831,-.025,.528,.061,angle).rotateZ(pi/2)
      const pivot=group(root,...dockPivot.toArray())
      pivot.quaternion.copy(forkRot(s))
      decal(pivot,logo(),k*.338,1.261,.005,.745,.085,angle).rotateZ(pi/2)
    }else{
      decal(root,type,k*.537,.927,-.423,.164,.052,angle)
      decal(root,logo(),k*.537,.665,-.151,.433,.049,angle).rotateZ(pi/2)
      decal(root,logo(),k*.523,2.304,-.202,.51,.058,angle)
    }
  }
  batch(root,false)
}

function plateArt(ctx,id,s) {
  const percent=Math.round(s.pack.charge)
  const tint=percent>50?'#7ff2be':percent>25?'#ffca66':'#ff8263'
  ctx.fillStyle='#131d25'
  ctx.fillRect(0,0,640,160)
  ctx.fillStyle=s.dock?'#f8c161':'#9ae6f9'
  ctx.fillRect(7,7,281,146)
  ctx.fillStyle='#101921'
  ctx.textAlign='center'
  ctx.font='900 105px Arial'
  ctx.fillText(id,148,119,252)
  ctx.fillStyle=tint
  ctx.font='bold 78px Arial'
  ctx.fillText(percent+'%',462,83)
  ctx.fillStyle='#455464'
  ctx.fillRect(317,107,290,28)
  ctx.fillStyle=tint
  ctx.fillRect(317,107,2.9*percent,28)
}

// Unit tags are fitted to the guard and power unit so they are visible
// from either flank and the step. A fourth faces the forks.
function identification(root,front) {
  const panel=texture(640,160,()=>{})
  const surface=new T.MeshBasicMaterial({map:panel})
  let lastId, lastPercent
  return (id,s,refreshOnly=false)=>{
    const percent=Math.round(s.pack.charge)
    if(lastId!==id || lastPercent!==percent) {
      plateArt(panel.image.getContext('2d'),id,s)
      panel.needsUpdate=true
      lastId=id
      lastPercent=percent
    }
    if(refreshOnly)return
    releaseBatch(root)
    if(s.picker){
      front.clear()
      for(const k of both)decal(root,surface,k*.51,.736,-.049,.348,.088,k*pi/2)
      decal(root,surface,0,.927,.228,.42,.105)
      batch(root,false)
      return
    }
    const d=s.dock, y=d ? 2.18 : 2.281
    const mount=group(root)
    for(const k of both) {
      const x=(d ? .531 : .54)*k, z=d ? -.645 : -.382
      box(mount,ink,x,1.015,z,.01,.102,.404)
      decal(root,surface,x+.006*k,1.015,z,.395,.099,k*pi/2)
    }
    box(mount,ink,0,y,d ? .187 : .344,.466,.122,.016)
    decal(root,surface,0,y,d ? .196 : .353,.457,.114)
    batch(root,false)
    front.clear()
    // The unit display sits within the frame, behind the bearing surface.
    if(!s.load){
      const height=d ? 1.143 : .82
      box(front,ink,0,height,.018,.45,.108,.026).castShadow=false
      decal(front,surface,0,height,.004,.432,.108,pi)
    }
  }
}

class Standby {
  constructor(parent) {
    this.node=group(parent)
    this.root=group(this.node)
    const fixedTags=group(this.root)
    this.front=group(this.root)
    this.tag=identification(fixedTags,this.front)
    this.body=group(this.root)
    this.frame=group(this.body)
    this.leads=new BatteryLeads(this.body)
    this.livery=group(this.body)
    this.head=group(this.body)
    this.bend=forkMeshes(this.head)
    this.carriage=group(this.head)
    this.grip=makeGripper(this.head)
    this.load=group(this.head)
    this.shade=decal(this.node,radial(),0,0,0,2.05,2.92,0,-pi/2)
    this.under=decal(this.node,this.shade.material.clone(),0,0,0,1.96,2.08,0,-pi/2)
    this.normal=new T.Vector3()
    this.grade=new T.Quaternion()
  }
  float(s){
    this.height=s.h
    this.head.quaternion.copy(forkRot(s))
    this.head.position.copy(face(s,this.head.quaternion))
    this.front.position.copy(this.head.position)
    this.front.quaternion.copy(this.head.quaternion)
    // On the picker, runners and reeving live on the chassis, while the
    // cab lives on the fork head. Refresh both at every passive height.
    if(s.picker){
      this.pickerBody.update(s,mastExtension(s),true)
      this.pickerCab.update(s)
    }
  }
  park({id,sim:s}){
    this.sim=s
    this.root.name=id+' · '+s.spec.name
    this.livery.visible=!s.picker
    if(!s.picker)livery(this.livery,s)
    if(this.pickerBody){
      this.pickerBody.root.visible=!!s.picker
      this.pickerCab.root.visible=!!s.picker
    }
    const {frame,carriage}=this
    for(const part of [frame,carriage]){
      for(const m of part.children){
        if(m.isMesh){m.geometry.dispose();m.material.dispose()}
      }
      part.clear()
    }
    if(s.picker){
      this.pickerBody??=new PickerChassis(this.body,true)
      this.pickerCab??=new PickerCab(this.head)
      this.float(s)
      return
    }
    if(s.dock)dockBody(frame,s)
    else reachBody(frame,s)
    operatorBay(frame,s.dock)
    this.float(s)
    mast(frame,s,this.head,carriage)
    bakeTrim(frame)
    bakeTrim(carriage)
  }
  setLoad(s){
    this.cargo=s.load
    this.bend(s.flex)
    this.grip(s)
    releaseBatch(this.load)
    this.cases=null
    this.load.visible=!!s.load
    if(s.load){
      this.cases=cargo(this.load,{...s.load,x:0,y:0,z:0,yaw:0},true).cases
      batch(this.load)
      if(s.load.kind==='ibc') updateTankArt(this.load,s.load)
      this.load.position.copy(pocketBase(s.flex))
      this.load.quaternion.copy(s.flex.deck)
    }
  }
  project(mesh,s){
    const p=mesh.position
    p.y=floorTerrain(s,p.x,p.z,this.normal)+.009
    mesh.rotation.set(-pi/2,this.yaw,0,'YXZ')
    if(this.normal.y!==1)mesh.quaternion.premultiply(this.grade.setFromUnitVectors(up,this.normal))
  }
  update(unit){
    const s=unit.sim, first=this.sim!==s
    if(first)this.park(unit)
    const lifted=this.height!==s.h
    if(lifted)this.float(s)
    const changed=first || this.cargo!==s.load
    const bent=this.forkRevision!==unit.body?.forkRevision
    this.forkRevision=unit.body?.forkRevision
    if(changed)this.setLoad(s)
    else if(bent)this.bend(s.flex)
    this.cases?.update(s.load.cases)
    this.tag(unit.id,s,!changed)
    this.leads.update(s)
    // A bump can move a parked truck without changing its Sim, cargo or
    // controls. Its tags, leads, carried load and chassis all share root.
    const root=this.root, base=this.shade.position, load=this.under.position
    const moved=changed || bent || lifted || !root.position.equals(s.o) || !root.quaternion.equals(s.q)
    if(moved){
      root.position.copy(s.o)
      root.quaternion.copy(s.q)
      this.yaw=s.yaw()
      base.set(0,0,s.dock ? -.672 : -.48).applyQuaternion(s.q).add(s.o)
      if(s.load)load.copy(this.load.position).applyQuaternion(this.head.quaternion)
        .add(this.head.position).applyQuaternion(s.q).add(s.o)
    }
    // The trailer floor can settle independently of a resting truck.
    const bed=bedAt(s,s.o.z,2)
    if(moved || this.bedY!==bed?.y || this.slope!==bed?.slope || this.drain!==s.cfg.slope){
      this.bedY=bed?.y
      this.slope=bed?.slope
      this.drain=s.cfg.slope
      this.project(this.shade,s)
      if(s.load)this.project(this.under,s)
    }
    this.shade.material.opacity=s.tip ? 0 : .76
    this.under.material.opacity=!s.tip && s.load?.mass ? Math.max(0,.62-s.h*.29) : 0
    return moved
  }
}

export class ParkedArt {
  constructor(scene,vehicle=null) {
    this.root=group(scene)
    this.root.name='Parked fleet'
    this.vehicle=vehicle
    this.bays=[]
    this.forward=new T.Vector3()
    this.cab=new T.Vector3()
  }
  update(units,active,eye,camera=null,compact=false) {
    // The machine next to the walker gets the live controls and hardware.
    // Keep the current selection at the midpoint between two cabs.
    let closest=null, best=3.9
    if(!active&&this.vehicle){
      if(camera)camera.getWorldDirection(this.forward)
      const f=this.forward
      for(const unit of units){
        const s=unit.sim
        // Rank the cab midpoint. Prefer a visible machine over one that
        // is slightly closer but behind the operator in the next stall.
        const cab=this.cab.set(0,0,s.picker ? -1.41 : s.dock ? -.69 : -.48).applyQuaternion(s.q).add(s.o)
        const dx=cab.x-eye.x, dz=cab.z-eye.z
        const d=Math.hypot(dx,dz)
        const bias=camera?1.36*(1-(dx*f.x+dz*f.z)/Math.max(.01,d)):0
        const distance=d+bias-(this.close===unit ? .22:0)
        if(distance<best){best=distance;closest=unit}
      }
    }
    let closeMoved=false
    for(let i=0;i<units.length;i++){
      const unit=units[i]
      const slot=this.bays[i]??=new Standby(this.root)
      slot.node.visible=unit!==active
      if(!slot.node.visible){
        slot.sim=null
        continue
      }
      if(slot.update(unit) && unit===closest)closeMoved=true
      slot.body.visible=unit!==closest
      slot.under.visible=!!unit.sim.load
      const near = !compact || eye.distanceToSquared(unit.sim.o) < 64
      slot.leads.root.visible = near
      if (unit.sim.picker)
        for (const part of slot.pickerCab.fittings) part.visible = near
    }
    for(let i=units.length;i<this.bays.length;i++)this.bays[i].node.visible=false
    const truck=this.vehicle
    if(!truck)return
    if(!active){
      truck.g.visible=!!closest
      // Keep one floor-aligned pair across the near/far model change.
      truck.shadow.visible=truck.pshadow.visible=false
      if(closest&&(closeMoved || closest!==this.close || this.prevPct!==Math.round(closest.sim.pack.charge) ||
          this.prevBay!==closest.sim.chargingBay)){
        this.prevPct=Math.round(closest.sim.pack.charge)
        this.prevBay=closest.sim.chargingBay
        truck.deck.preview=truck.deck.videoFillsScreen=false
        truck.update(closest.sim,closest.sim,true)
        truck.inspection.visible=false
        truck.load.visible=!!closest.sim.load
      }else if(closest)truck.cases?.update(closest.sim.load?.cases)
    }else{
      // View.draw already chose pshadow, load and inspection visibility.
      truck.g.visible=truck.shadow.visible=true
    }
    this.close=closest
  }
}
