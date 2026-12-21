// This is an instrument on the live run. Keep both peak queues out of
// the physical state so the worker and prediction never advance them.
const side = () => ({force:[],tip:[]})
function peak(queue,time,value) {
  while(queue.length && queue[0].time <= time - 1) queue.shift()
  while(queue.length && queue.at(-1).value <= value) queue.pop()
  if(value) queue.push({time,value})
}
const last = arr => arr?.[arr.length-1] || 0
function sample(row,blade,time){
  const fx=blade.contactFx||0, fy=blade.contactFy||0, fz=blade.contactFz||0
  const x=last(blade.contactX), y=last(blade.contactY), z=last(blade.contactZ)
  row.kN=Math.hypot(fx,fy,fz)/1000
  row.mm=Math.hypot(x,y,z)*1000
  row.loadDir=direction(fx,fy,fz)
  row.tipDir=direction(x,y,z)
  peak(row.force,time,row.kN)
  peak(row.tip,time,row.mm)
}
// The word beside each resultant names the largest component, in the
// blade frame. A hit on the nose generally points back towards the heel.
function direction(x,y,z){
  if(Math.abs(x)>Math.abs(y) && Math.abs(x)>Math.abs(z))return x>0?'Right':'Left'
  if(Math.abs(y)>Math.abs(z))return y>0?'Up':'Down'
  return z>0?'Heel':'Nose'
}
export function captureContact(previous,s){
  if(!previous || previous.sim!==s || s.clock<previous.time)
    previous={sim:s,left:side(),right:side()}
  if(previous.time!==s.clock){
    previous.time=s.clock
    sample(previous.left,s.flex.left,s.clock)
    sample(previous.right,s.flex.right,s.clock)
  }
  return previous
}

function number(x){
  return x.toFixed(x<10 ? 3 : x<100 ? 2 : x<1000 ? 1 : 0)
}
const frame=id=>document.getElementById(id)?.getBoundingClientRect()
function panel(height){
  const bar=frame('bladeTools'), telemetry=frame('telemetry')
  const edge=Math.min(telemetry.left||innerWidth,innerWidth)-10
  const floor=frame('drive').top-7
  // Put the table just below the blade toolbar. If another instrument
  // occupies that space, try its right edge, then the row below it.
  const obstacles=['runNotice','toast','strainPanel','inspector','hint','stick','fleetMap','restart','parkContact','parkCue']
    .map(frame).filter(box=>box?.height).sort((a,b)=>a.left-b.left)
  const minWidth=214
  let top=bar.bottom+8
  while(top+height<=floor){
    let left=bar.left, next=floor
    for(const box of obstacles){
      if(box.top>=top+height || box.bottom<=top || box.right<=left || box.left>=edge) continue
      next=Math.min(next,box.bottom+8)
      if(box.left-left>=minWidth+8) return {left,top,width:Math.min(342,box.left-left-8),height,obstacles}
      left=Math.max(left,box.right+8)
    }
    if(edge-left>=minWidth) return {left,top,width:Math.min(342,edge-left),height,obstacles}
    top=next
  }
  return null
}

const amber='#ffd18b', muted='#a4b1bd', teal='#7af2db'
const percent=value=>Math.round(100*(value||0))+'%'
const magnitude=p=>1000*Math.hypot(p?.tipX||0,p?.tipY||0,p?.tipZ||0)
// Same outline as the legend. The open centre leaves the live dot
// visible after the elastic component has relaxed.
export function setMark(g,x,y,r=7){
  g.save()
  g.translate(x,y)
  g.rotate(Math.PI/4)
  const d=r/Math.SQRT2
  g.strokeStyle='#13232e'
  g.lineWidth=3.5
  g.strokeRect(-d,-d,2*d,2*d)
  g.strokeStyle=amber
  g.lineWidth=1.7
  g.strokeRect(-d,-d,2*d,2*d)
  g.restore()
}

export function drawContact(g,state){
  const {left:l,right:r}=state.sim.flex
  // The material history stays with the truck, including while another
  // camera is active. Do not mix it into the one-second contact peaks.
  const steel=[l.plastic,r.plastic]
  const yieldMPa=steel[0]?.yieldMPa||steel[1]?.yieldMPa
  const bent=steel.some(p=>p && (p.flowing || p.limited || p.peak>1 || magnitude(p)>.0005))
  const area=panel(bent?150:yieldMPa?114:87) || (bent && panel(114)) || panel(87)
  if(!area)return null
  const {left,top,width,height}=area
  const narrow=width<316
  const total=Math.max(width,266), live=(total-150)/2
  const split=22+2*live
  g.save()
  g.translate(Math.round(left),Math.round(top))
  g.scale(width/total,1)
  g.fillStyle='#111c26f5'
  g.beginPath()
  g.roundRect(0,0,total,height,9)
  g.fill()
  g.fillStyle='#ffffff25'
  g.fillRect(split,9,1,69)
  g.fillRect(10,42,total-20,1)
  const label=(x,y,word,c='#b9c8d6',font='500 11px Inter,Arial',align='left',max=total)=>{
    g.font=font
    g.fillStyle=c
    g.textAlign=align
    g.fillText(word,x,y,max)
  }
  const bold='600 12px Inter,Arial'
  const num='500 12px Plex,monospace'
  label(11,17,'Blade contact','#ecf4fc',bold)
  label(split+10,17,'Peak · 1 s','#ecf4fc',bold)
  for(const [origin,span] of [[27,live],[split+10,58]]){
    label(origin,36,'Force kN')
    label(origin+span,36,'Tip Δ mm')
  }
  for(const [id,row,y] of [['L',state.left,60],['R',state.right,78]]){
    label(10,y,id,'#eaf1fa',bold)
    for(const [i,value,name,queue,colour] of [
      [0,row.kN,row.loadDir,row.force,amber],
      [1,row.mm,row.tipDir,row.tip,teal],
    ]){
      const x=27+i*live
      const shown=queue[0]?.value||0
      label(x+42,y,number(value),value>=.0005?colour:muted,num,'right',42)
      if(!narrow && value>=.0005)label(x+47,y,name,colour,'500 10px Inter,Arial')
      label(split+52+i*58,y,number(shown),shown>=.0005?colour:muted,num,'right',42)
    }
  }
  if(height>87){
    g.fillStyle='#ffffff25'
    g.fillRect(10,87,total-20,1)
    const limit=Math.round(yieldMPa)+' MPa'
    if(height===114){
      // Retain a one-line version for short windows with other instruments open.
      label(11,105,bent?'Permanent set · mm':'Trial / yield · '+limit,bent?amber:muted,bold,'left',total-150)
      steel.forEach((p,i)=>{
        const value=bent?magnitude(p).toFixed(2):percent(p?.util)
        label(total-10-(1-i)*69,105,(i?'R ':'L ')+value,bent?amber:teal,num,'right',64)
      })
    }else{
      setMark(g,15,101,4.5)
      const trial=Math.round(total*.56), peak=trial+46
      label(26,105,'Permanent set · mm',amber,bold,'left',trial-64)
      label(trial,105,'Trial',undefined,undefined,'right')
      label(peak,105,'Peak',undefined,undefined,'right')
      label(total-10,105,'Yield '+limit,undefined,undefined,'right',total-peak-16)
      steel.forEach((p,i)=>{
        const y=124+i*18, mm=magnitude(p)
        label(10,y,i?'R':'L','#eaf1fa',bold)
        label(69,y,number(mm),mm>=.0005?amber:muted,num,'right',42)
        if(mm>=.0005)label(74,y,direction(p.tipX,-p.tipY,p.tipZ||0),amber,'500 10px Inter,Arial','left',trial-116)
        label(trial,y,percent(p?.util),p?.util>=1?amber:teal,num,'right',38)
        label(peak,y,percent(p?.peak),p?.peak>=1?amber:muted,num,'right',38)
        const mode=p?.limited?'At limit':p?.flowing?'Yielding':mm>=.0005?'Set':'Elastic'
        label(total-10,y,mode,p?.limited||p?.flowing?'#ff9e89':mm>=.0005?amber:muted,bold,'right',54)
      })
    }
  }
  g.restore()
  return area
}
