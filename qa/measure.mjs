import {boot} from './open.mjs'
const {c,p,errors}=await boot(120,1280,720,process.env.GRAPHICS!=="normal")
try{
 await p.keyboard.press('p')
 await p.keyboard.press('F6')
 await p.waitForSelector('#compare[open]')
 const start=Date.now()
 const result=async name=>{
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#exportTest')])
  await d.saveAs(name+'.json')
  console.log(name,await p.locator('#testResults').innerText())
 }
 if(process.env.PHYS!=='0'){
  await p.click('#runCompute')
  await p.waitForFunction(()=>!document.querySelector('#runCompute').disabled,null,{timeout:240000})
  console.log(await p.locator('#testStatus').innerText())
  await result('cpu')
 }
 if(process.env.VIS!=='0'){
  await p.click('#runVisual')
  await p.waitForFunction(()=>!document.querySelector('#replayShade').hidden)
  let last=''
  while(Date.now()-start<500000){
   const [h,a,b,e,t]=await p.evaluate(()=>['replayShade','replayLabel','replayCue','error','timer'].map((id,i)=>i?document.getElementById(id).textContent:document.getElementById(id).hidden))
   if(e)throw Error(e)
   if(h)break
   if(last!==a+b){console.log(Math.round((Date.now()-start)/1000),a,b,t);last=a+b}
   await p.waitForTimeout(1500)
  }
  console.log(await p.locator('#testStatus').innerText())
  await result('bench')
 }
 if (errors.length) throw Error(errors.join(' / '))
 await p.keyboard.press('Escape')
 await p.waitForTimeout(300)
 console.log('restored',await p.evaluate(()=>['clockButton','timer','kg','lift','reach','error'].map(id=>document.getElementById(id).textContent)))
}finally{await c.close()}
