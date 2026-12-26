const t = model, get = id => document.getElementById(id)
const set = (id,str) => { get(id).textContent = str }
const locale = document.documentElement.lang
const space = locale === 'fr-CA' ? ' ' : ' '
const formats = [0,1,2,3].map(places => new Intl.NumberFormat(locale, {
  minimumFractionDigits:places, maximumFractionDigits:places
}))
const number = (v,digits=0) => formats[digits].format(v).replace('-', '−')
const phrase = (key,values) => words[key].replace(/\{(\w+)\}/g, (_,name)=>values[name])
const metre = mm => number(mm/1000,3)+space+'m'
const lengthMM = mm => number(mm)+space+'mm'
const signed = n => (n > 0 ? '+' : '')+lengthMM(n)
const mint='#7de4cd', gold='#f8c166', red='#e4404e', light='#b5cbd5', steel='#637c8b', ink='#14232b'
const rect=(x,y,w,h,c,r=0,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}" ${extra}/>`
const line=(x,y,a,b,c,w=1,d='')=>`<path d="M${x} ${y}L${a} ${b}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d||'none'}" fill="none"/>`
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const label=(x,y,text,c='white',pos='start',size=14)=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="620" fill="${c}" text-anchor="${pos}">${text}</text>`
const grid = (w,h) => `<defs><pattern id="s${h}" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" fill="none" stroke="#263c48" stroke-width="1"/></pattern></defs>${rect(0,0,w,h,'url(#s'+h+')')}`
const stroke='stroke="#abc3ce" stroke-width="1.2"'
function link(id,update) {
  const input = get(id), buttons = document.querySelectorAll('[data-'+id+']')
  const refresh = () => {
    for(const btn of buttons) btn.setAttribute('aria-pressed',btn.dataset[id]===input.value)
    update(+input.value)
  }
  input.addEventListener('input',refresh)
  for(const btn of buttons) btn.onclick = () => {input.value=btn.dataset[id]; refresh()}
  refresh()
}
function lift(h) {
  const excess=Math.max(0,h-t.handoff)
  const lift=excess<=240?t.takeup[excess]:Math.round(excess*t.rail/(t.max-t.handoff))
  const top=t.collapsed+lift, rest=h+t.rest
  const overall=Math.max(t.guard,top,rest), margin=t.aperture-overall
  const governing=overall===t.guard?words.guard:overall===top?words.rails:words.rest
  set('heightOut',metre(h))
  set('rail',metre(top))
  set('overall',metre(overall))
  set('phase',h===t.max?words.max:h<=t.free?words.free:h<=t.handoff?words.rising:words.extending)
  set('margin',signed(margin))
  get('margin').style.color=margin<0?'var(--red)':'var(--teal)'
  set('highPoint',phrase('high',{part:governing}))
  get('height').setAttribute('aria-valuetext',metre(h))
  const k=t.dock ? .066 : .046, origin=131, base=454
  const x=v=>origin+v*k, y=v=>base-v*k
  const box=(f,z,w,b,c,r=0,extra='')=>rect(x(f),y(z+b),w*k,b*k,c,r,extra)
  const wheel=(f,r)=>dot(x(f),y(r),r*k+1,light)+dot(x(f),y(r),r*k-1,ink)+dot(x(f),y(r),r*k*.45,steel)
  let s=grid(470,515)+label(15,24,words.side+'   /   '+t.name,light,'start',14)
  for(let m=0;m<=(t.dock?6:9);m++) {
    const at=y(m*1000)
    s+=line(49,at,450,at,'#35525f')+label(41,at+5,m+space+'m',light,'end',13)
  }
  s+=line(49,base,450,base,'#cedde0',2)
  const mast=t.dock?1428:831, f=t.face, body=t.dock?1110:740
  const gh=t.guard, panel=t.dock?1160:1090
  s+=box(-t.rear,120,body+t.rear,panel-120,red,5)
  s+=box(-t.rear,70,body+t.rear,215,'#324956',3)
  s+=box(-t.rear+16,300,360,panel-410,'#9d2b39',2)
  s+=box(body-413,panel-110,360,215,steel,2)
  for(let j=0;j<4;j++)s+=box(body-285,480+j*65,175,23,ink)
  s+=box(-t.rear+70,panel-40,68,gh-panel-54,steel)
  s+=line(x(body-140),y(panel),x(body-390),y(gh-90),steel,5)
  s+=box(-t.rear,gh-100,t.rear+body-100,100,light,2)
  s+=box(110,panel,210,65,ink,1)+box(184,panel+32,55,145,steel,1)+box(152,panel+148,110,57,light,1)
  if(t.dock) s+=box(840,260,545,460,'#a62d3d',3)
  else s+=box(480,86,1215,123,steel,2)
  for(let i=0;i<3;i++) {
    const rise=lift*i/2
    const fx=mast-95+i*72
    s+=box(fx,65+rise,68,t.collapsed-65,[steel,'#a1b7c4','#d3e3e9'][i],1)
    s+=box(fx-8,t.collapsed+rise-85,84,80,steel,1)
  }
  if(t.dock)s+=wheel(0,127)+wheel(t.wheelbase,206.375)
  else s+=wheel(0,171.5)+wheel(t.wheelbase-66.5,63.5)+wheel(t.wheelbase+66.5,63.5)
  if(!t.dock) {
    s+=line(x(mast+84),y(h+110),x(f-60),y(h+760),gold,3)
    s+=line(x(mast+84),y(h+760),x(f-60),y(h+110),gold,3)
  }
  s+=box(f-110,h,110,t.rest,'#a6becb',1)+box(f-137,h+110,130,392,steel,1)
  s+=box(f-40,h-t.blade,40+t.length,t.blade,mint)
  s+=line(x(f),y(h),x(f+t.length),y(h),mint,3)
  const doorY=y(t.aperture)
  s+=line(50,doorY,451,doorY,gold,1.5,'7 5')
  s+=rect(53,doorY-23,68,21,ink,3)+label(58,doorY-7,words.door,gold,'start',13)
  const ceiling=y(overall), blade=y(h)
  s+=line(88,ceiling,356,ceiling,'white',1.5,'3 4')
  s+=rect(350,ceiling-14,105,27,'#f0f5f5',5)+label(402,ceiling+5,metre(overall),ink,'middle',15)
  s+=line(x(f+t.length),blade,356,blade,mint,1.6,'5 3')
  s+=rect(350,blade-14,105,27,mint,5)+label(402,blade+5,metre(h),ink,'middle',15)
  const ax=x(t.wheelbase)
  s+=line(origin,461,origin,483,light)+line(ax,461,ax,483,light)+line(origin,477,ax,477,light)
  s+=dot(origin,477,2.4,light)+dot(ax,477,2.4,light)+label((origin+ax)/2,502,phrase('span',{distance:lengthMM(t.wheelbase)}),light,'middle')
  get('mast').innerHTML=s
  get('mast').setAttribute('aria-label',phrase('elevation',{
    height:metre(h), part:governing, overall:metre(overall), margin:lengthMM(margin)
  }))
}

function planBody() {
  return grid(470,340)+label(20,27,words.plan+'   /   '+t.name,light)+label(448,27,words.forks+'  →',mint,'end')
}
function reach(extension){
  const face=t.face+extension-t.wheelbase, centre=face+600
  set('reachOut',lengthMM(extension))
  set('faceOut',signed(face))
  set('centreOut',signed(centre))
  const position=face===0?words.aligned:phrase(face<0?'behind':'ahead',{distance:lengthMM(Math.abs(face))})
  set('offsetInfo',phrase('offset',{position,distance:lengthMM(centre)}))
  get('extension').setAttribute('aria-valuetext',lengthMM(extension))
  const k=.129, axis=239, f=axis+face*k, cx=axis+centre*k
  let s=planBody()+rect(26,99,134,142,'#aa3041',14,stroke)+rect(35,107,63,126,'#552735',7)
  s+=rect(98,106,50,128,'#d24b56',3)+rect(129,86,24,168,steel,3)
  for (let side of [-1,1]){
    const z=170+side*82
    s+=rect(116,z-8,139,16,steel,6)
    for(const delta of [-8.58,8.58])s+=rect(axis+delta-7,z-6,14,12,ink,3,stroke)
    s+=rect(f,170+side*35-6,138,12,'#d9e6ec',3)
    s+=rect(152,170+side*44-6,f-157,12,steel,3,stroke)
    s+=dot(161,170+side*44,3,'#f6fafb')+dot(f-11,170+side*44,3,'#f6fafb')
  }
  s+=rect(f-7,113,8,114,light,1)
  s+=rect(f,105,1200*k,130,'#7de4cd30',4,'stroke="#7de4cd" stroke-width="1.8"')
  for(let j=1;j<=5;j++)s+=line(f+j*200*k,108,f+j*200*k,232,'#9aead855',1)
  s+=line(axis,61,axis,291,gold,1.5,'6 4')+line(cx,155,cx,298,mint,1.5,'4 4')
  s+=dot(cx,170,11,ink)+dot(cx,170,8,mint)+dot(cx,170,3,ink)
  s+=label(axis,53,words.midpoint,gold,'middle',13)
  s+=line(axis,286,cx,286,light)+dot(axis,286,3,gold)+dot(cx,286,3,mint)
  s+=label((axis+cx)/2,315,words.centre+'   +'+lengthMM(centre),mint,'middle',14)
  get('plan').innerHTML=s
}
function steer() {
  const angle=+get('turn').value, k=angle*Math.PI/180, pct=+get('lever').value
  const [a,v,b,w,c,x,full]=t.turn
  const cap=angle>=c?x:angle>=b?w:angle>=a?v:full
  const path=Math.min(full*pct/100,cap)
  const split=t.halfTrack/t.wheelbase*Math.sin(k)
  const inner=path*(Math.cos(k)-split),outer=path*(Math.cos(k)+split)
  // Electrical command bands in the cited manual are separate from the
  // speed caps calculated above. Do not infer actual rpm from the bands.
  const command = angle < 18 ? words.full : angle < 41 ? words.reduced : angle < 67 ? words.cut : words.reverse
  const degrees=number(angle,1)+'°'
  set('band', phrase('band',{angle:degrees,command}))
  const fmt=v=>number(Math.abs(v)<.005?0:v,2)
  const speed=v=>fmt(v)+space+'km/h'
  set('turnOut',degrees)
  set('leverOut',number(pct)+(locale==='fr-CA'?space:'')+'%')
  set('pathOut',fmt(path));set('inside',fmt(inner));set('outside',fmt(outer))
  set('driveInfo',phrase('drive',{request:speed(full*pct/100),cap:speed(cap),path:speed(path)}))
  get('turn').setAttribute('aria-valuetext',number(angle,1)+' '+words.degrees)
  get('lever').setAttribute('aria-valuetext',pct+' '+words.percent)
  let s=planBody()+rect(47,103,226,134,'#b13745',14,stroke)+rect(104,110,74,120,'#632d38',4)
  s+=rect(241,119,25,102,steel,2)
  for(const sign of [-1,1])s+=rect(265,170+sign*34-6,136,12,light,3)
  // Upper tire is the inside of the illustrated left turn. The rear
  // wheels steer to the other side of the forward vehicle heading.
  s+=`<g transform="translate(74 170) rotate(${angle})">`
  for(const sign of [-1,1])s+=rect(-16,sign*10-8,32,16,ink,5,stroke)
  s+=line(-43,0,48,0,gold,2,'6 3')+dot(0,0,4,gold)+'</g>'
  s+=label(73,265,degrees,gold,'middle',16)
  for(const [sign,v,name] of [[-1,inner,words.inner],[1,outer,words.outer]]){
    const cy=170+sign*56, end=242+v*13
    const color=v<-.005?gold:mint
    s+=rect(215,cy-13,54,26,ink,5,stroke)
    const offset=cy+sign*31
    s+=line(242,cy,242,offset,color,1)+dot(242,offset,3,color)
    if(Math.abs(v)>=.005) {
      const foot=end-Math.sign(v)*Math.min(8,Math.abs(v)*7)
      s+=line(242,offset,end,offset,color,3)+line(foot,offset-5,end,offset,color,2)+line(foot,offset+5,end,offset,color,2)
    }
    s+=label(245,offset+sign*23+4,name+'   '+speed(v),color,'middle',15)
  }
  s+=label(235,316,words.path+'    '+speed(path),light,'middle',15)
  get('plan').innerHTML=s
}
function rates(mass) {
  const points=t.speeds
  let i=1
  while(i<points.length-1 && points[i][0]<mass)i++
  const a=points[i-1],b=points[i],p=(mass-a[0])/(b[0]-a[0])
  const x=m=>56+390*m/t.cap, y=v=>153-v*163
  set('loadOut',number(mass)+space+'kg')
  get('mass').setAttribute('aria-valuetext',number(mass)+' '+words.kg)
  let s=''
  for(const v of [.2,.4,.6,.8]) s+=line(47,y(v),452,y(v),'#d5dcda')+label(40,y(v)+5,number(v,1),steel,'end',14)
  s+=line(x(mass),19,x(mass),151,ink,1.3,'4 3')
  s+=label(48,173,'0'+space+'kg',steel)+label(450,173,number(t.cap)+space+'kg',steel,'end')
  for(const [j,id,color] of [[1,'raise','#006c65'],[2,'lower','#c62633']]) {
    const rate=a[j]+p*(b[j]-a[j])
    const path=points.map(v=>x(v[0])+','+y(v[j])).join(' ')
    s+=`<polyline points="${path}" stroke="${color}" stroke-width="3" fill="none"/>`
    for(const point of points)s+=dot(x(point[0]),y(point[j]),3.5,color)
    s+=dot(x(mass),y(rate),8,'white')+dot(x(mass),y(rate),5,color)
    set(id,number(rate,3)+space+'m/s')
  }
  get('curve').innerHTML=s
}

for (const button of document.querySelectorAll('[data-part]')) {
  button.onclick=()=>{
    for(const part of document.querySelectorAll('[data-part]'))
      part.setAttribute('aria-pressed',button.dataset.part===part.dataset.part)
  }
}
document.querySelector('[data-part]').click()
link('height',lift)
link('mass',rates)
if (t.dock){ link('turn',steer); link('lever',steer) }
else link('extension',reach)
