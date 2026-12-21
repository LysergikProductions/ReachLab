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
function panel(){
  const bar=frame('bladeTools'), telemetry=frame('telemetry')
  const edge=Math.min(telemetry.left||innerWidth,innerWidth)-10
  const floor=frame('drive').top-7
  // Put the table just below the blade toolbar. If another instrument
  // occupies that space, try its right edge, then the row below it.
  const obstacles=['runNotice','toast','strainPanel','inspector','hint','stick','fleetMap','restart']
    .map(frame).filter(box=>box?.height).sort((a,b)=>a.left-b.left)
  const height=87, minWidth=214
  let top=bar.bottom+8
  while(top+height<=floor){
    let left=bar.left, next=floor
    for(const box of obstacles){
      if(box.top>=top+height || box.bottom<=top || box.right<=left || box.left>=edge) continue
      next=Math.min(next,box.bottom+8)
      if(box.left-left>=minWidth+8) return {left,top,width:Math.min(342,box.left-left-8),height}
      left=box.right+8
    }
    if(edge-left>=minWidth) return {left,top,width:Math.min(342,edge-left),height}
    top=next
  }
  return null
}

export function drawContact(g,state){
  const area=panel()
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
  g.fillRect(split,9,1,height-18)
  g.fillRect(10,42,total-20,1)
  const label=(x,y,word,c='#b9c8d6',font='500 11px Inter,Arial',align='left',max=total)=>{
    g.font=font
    g.fillStyle=c
    g.textAlign=align
    g.fillText(word,x,y,max)
  }
  const bold='600 12px Inter,Arial'
  label(11,17,'Blade contact','#ecf4fc',bold)
  label(split+10,17,'Peak · 1 s','#ecf4fc',bold)
  for(const [origin,span] of [[27,live],[split+10,58]]){
    label(origin,36,'Force kN')
    label(origin+span,36,'Tip Δ mm')
  }
  for(const [id,row,y] of [['L',state.left,60],['R',state.right,78]]){
    label(10,y,id,'#eaf1fa',bold)
    for(const [i,value,name,queue,colour] of [
      [0,row.kN,row.loadDir,row.force,'#ffd18b'],
      [1,row.mm,row.tipDir,row.tip,'#7af2db'],
    ]){
      const x=27+i*live
      const shown=queue[0]?.value||0
      const num='500 12px Plex,monospace'
      label(x+42,y,number(value),value>=.0005?colour:'#a4b1bd',num,'right',42)
      if(!narrow && value>=.0005)label(x+47,y,name,colour,'500 10px Inter,Arial')
      label(split+52+i*58,y,number(shown),shown>=.0005?colour:'#a4b1bd',num,'right',42)
    }
  }
  g.restore()
  return area
}
