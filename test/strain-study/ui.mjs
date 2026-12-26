import {tmpdir} from 'node:os'
import {join} from 'node:path'
// Optional standalone layout check. Pass the path to playwright-core's
// index.mjs and a Chromium path. All rendered files stay in OS temp.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
const {chromium}=await import(process.argv[2]||'playwright')
const browser=await chromium.launch({executablePath:process.argv[3],headless:true,args:['--no-sandbox']})
try{
const page=await browser.newPage()
page.on('pageerror',err=>console.log('page error',err))
const js=(await build({stdin:{contents:`
import {wireStrain,activeStress,activeBladeStress} from './src/strain.js'
import {Sim} from './src/physics.js'
import {palletBox} from './src/geometry.js'
import {testFreight} from './src/freight.js'
import {face} from './src/inertia.js'
import {TPS,setPhysicsRate} from './src/spec.js'
import {LoadDisplay} from './src/loadDisplay.js'
import {icons} from './src/hud.js'
icons()
const render=wireStrain()
let s={cfg:{carriage:363},flex:{left:{force:8500,at:0.58},right:{force:11200,at:0.67}},tilt:0,shift:0.092}
const $=id=>document.getElementById(id)
window.testRig={s,render:()=>render(s,s),field:()=>activeStress(s),shanks:()=>activeBladeStress(s)?.shanks}
// Bare picker tips pressing on the top of a loaded pallet. The displayed
// fork reactions must still work with a completely empty cargo gauge.
window.supportTest=()=>{
  setPhysicsRate(240)
  const picker=new Sim({truck:'5500',spawn:'open',mass:0,height:1.42})
  const p=picker.world(face(picker)), gauges=new LoadDisplay()
  picker.stock.push(palletBox({...testFreight({...picker.cfg,mass:3200}),
    x:p.x,y:0,z:p.z-picker.flex.length-.46}))
  gauges.reset(picker)
  for(let i=0;i<.75*TPS;i++){
    picker.step({lift:-1})
    gauges.tick(picker)
  }
  render(picker,gauges)
  $('strainToggle').click()
  render(picker,gauges)
  const reading=id=>$(id).textContent
  return {
    up:picker.underForce,cargo:gauges.netKg,root:reading('strainRoot'),
    left:reading('strainBladeLeftPeak'),right:reading('strainBladeRightPeak'),
    forces:[$('strainLeft'),$('strainRight')].map(el=>el.parentNode.textContent),
    kN:[picker.flex.left,picker.flex.right].map(b=>Math.hypot(b.contactFx,b.contactFy,b.contactFz)/1000),
    flag:reading('strainFlag'),bars:$('strainBars').hidden,shanksHidden:$('strainShanks').hidden,
    live:!!activeBladeStress(picker),slope:reading('strainBladeLeftTwist')
  }
}
$('boot').hidden=true
window.testRig.render()
$('strainToggle').click()
window.testRig.render()
window.view=(cab,blade,paused)=>{
  document.body.classList.toggle('cabview',cab)
  document.body.classList.toggle('bladeView',blade)
  document.body.classList.toggle('paused',paused)
  $('runNotice').textContent='Paused · P to resume'
  $('runNotice').hidden=!paused
  for (const id of ['monitor','centreEye','discToggle','fovButton']) $(id).hidden=!cab
  $('bladeTools').hidden=!blade
}`,resolveDir:process.cwd()},bundle:true,minify:true,write:false})).outputFiles[0].text
let css=['style','support','setup209','trailer','cargoProgress','compare','usb','strain'].map(f=>readFileSync('src/'+f+'.css','utf8')).join('\n')
for (const [name,pkg,f,w] of [['Inter','@fontsource-variable/inter','wght','100 900'],['Plex','@fontsource/ibm-plex-mono','500','500']]) {
 const file='node_modules/'+pkg+'/files/'+pkg.split('/')[1]+'-latin-'+f+'-normal.woff2'
 css+='@font-face{font-family:'+name+';font-weight:'+w+';src:url(data:font/woff2;base64,'+readFileSync(file).toString('base64')+') format("woff2")}'
}
const html=readFileSync('src/template.html','utf8').replace('/*CSS*/',()=>css).replace('/*BUNDLE*/',()=>js)
await page.setContent(html)
await page.evaluate(()=>document.fonts.ready)
for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],[950,640],[820,630],[768,540]]) {
 await page.setViewportSize({width,height})
 for(const [cab,blade,paused] of [[false,false,false],[true,false,false],[false,true,true]]){
  const ui=await page.evaluate(([c,b,p])=>{
    window.view(c,b,p)
    const $=id=>document.getElementById(id)
    const area=id=>$(id).getBoundingClientRect()
    const a=area('strainPanel'), d=area('disc'), t=area('telemetry')
    return {
      field:testRig.field()?.upperPeak,
      gapToSidebar:t.left-area('cameras').right,
      gapToDrive:area('drive').top-a.bottom,
      gapToDisc:d.height?d.top-a.bottom:null,
      extraHeight:$('strainPanel').scrollHeight-$('strainPanel').clientHeight,
      extraWidth:$('strainPanel').scrollWidth-$('strainPanel').clientWidth,
      top:a.top,
    }
  },[cab,blade,paused])
  console.log(width,height,cab?'cab':blade?'blade':'orbit',JSON.stringify(ui))
  assert(ui.field>0,'no active stress field')
  if(width===1366||width===950)await page.screenshot({path:join(tmpdir(),'strain-'+width+'-'+(cab?'cab':blade?'blade':'orbit')+'.png')})
 }
}
await page.setViewportSize({width:1366,height:768})
await page.evaluate(()=>window.view(false,false,false))
const band=page.locator('#strainShankLeftField')
await band.click()
await page.mouse.move(0,0)
const pinned=await page.evaluate(()=>{
 const {upper,lower}=testRig.shanks()
 const read=id=>document.getElementById(id).textContent
 return {
   markers:document.querySelectorAll('#strainShanks.strainProbe .strainBand i').length,
   label:read('strainRead'),
   expected:[upper,lower].map(v=>Math.round(v[16])).join(' / ')+' MPa',
   peaks:['Left','Right'].map(k=>parseFloat(read('strainShank'+k+'Peak'))),
   maxima:[upper,lower].map(v=>Math.round(Math.max(...v)))
 }
})
assert.equal(pinned.markers,2)
assert.ok(pinned.label.includes('253 mm') && pinned.label.endsWith(pinned.expected))
assert.deepEqual(pinned.peaks,pinned.maxima)
assert.ok(pinned.peaks[1]>pinned.peaks[0])
await band.click()
const point=await page.locator('.strainHead').boundingBox()
await page.mouse.move(point.x+40,point.y+10)
await page.mouse.down()
await page.mouse.move(point.x+200,point.y+80,{steps:5})
await page.mouse.up()
const dragged=await page.locator('.strainHead').boundingBox()
assert(dragged.x>point.x+150 && dragged.y>point.y+60)
await page.locator('.strainHead').dblclick()
const reset=await page.locator('.strainHead').boundingBox()
assert.equal(point.x,reset.x)
const result=await page.evaluate(()=>{
 const $=id=>document.getElementById(id)
 const open=testRig.field()?.upperPeak
 $('strainToggle').click();testRig.render();const closed=testRig.field()
 $('strainToggle').click();testRig.render()
 document.body.classList.add('clean');testRig.render();const hidden=testRig.field()
 document.body.classList.remove('clean');testRig.render()
 testRig.s.dock=true;testRig.render()
 const dock=testRig.field()?.upperPeak, span=testRig.field()?.spanMM, buttonHidden=$('strainToggle').hidden
 const chamber=$('holdLabel').textContent,pressure=$('strainHold').textContent
 testRig.s.flex.extended=true;testRig.render()
 return {open,closed,hidden,dock,span,buttonHidden,chamber,pressure,extensionsHidden:$('strainToggle').hidden}
})
assert(result.open>0 && !result.closed && !result.hidden && result.dock>0 && result.dock!==result.open && !result.buttonHidden)
assert(result.span===804 && result.chamber==='Tilt · rod' && result.extensionsHidden)
console.log(result)
const support=await page.evaluate(()=>window.supportTest())
console.log(support)
assert(support.live && support.bars && support.shanksHidden && support.up>6000 && support.cargo===0)
assert(support.forces.every((label,i)=>support.kN[i]>3 &&
  label.includes('↑'+support.kN[i].toFixed(2)+' kN')))
assert(support.flag.includes('Direct blade contact') && !support.flag.includes('unavailable'))
assert(parseFloat(support.slope)<0 && parseFloat(support.root)>2.5)
assert(parseFloat(support.left)>100 && parseFloat(support.right)>100)
}finally{await browser.close()}
