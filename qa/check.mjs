import {boot} from './open.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
for(const h of [60,240,120]){
 const {c,p,errors}=await boot(h,1280,720,true)
 const q=s=>p.locator(s),key=s=>p.keyboard.press(s)
 const state=()=>p.evaluate(()=>['clockButton','timer','kg','lift','reach','error','tpsTarget','averageLabel','modelTitle'].map(id=>document.getElementById(id).textContent))
 const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
 const click=async s=>q(s).evaluate(e=>e.click())
 try{
   await key('p')
   const s=await state()
   console.log('boot',s)
   assert.equal(s[0],h+' TPS')
   assert.equal(s[7],'SMA '+Math.round(h*5/12))
   assert.equal(s[5],'')
   await key('F6')
   await q('#referenceFile').setInputFiles(fileURLToPath(new URL('../verification/ReachLab-2.4.0-Reference.json',import.meta.url)))
   await p.waitForSelector('.referenceRow')
   assert.equal(await q('.referenceRow').count(),3)
   const next=h===240?60:h*2
   await click('[data-tps="'+next+'"]')
   await click('#useRate')
   await frame()
   assert.equal((await state())[0],next+' TPS')
   await key('p')
   await key('ArrowUp')
   // Nine 1/30 s steps guarantee six 20 Hz samples even if paused immediately.
   for(let i=0;i<9;i++)await key('.')
   await key('h')
   const [d]=await Promise.all([p.waitForEvent('download'),click('#download')])
   const a=await readFile(await d.path(),'utf8')
   const [header,...rows]=a.trim().split('\r\n').map(r=>r.split(','))
   assert.ok(rows.length>=5)
   assert.equal(rows.at(-1)[header.indexOf('physics_tps')],String(next))
   assert.equal(rows.at(-1).length,header.length)
   assert.ok(rows.every(r=>!r.includes('NaN')))
   assert.ok(rows.some(r=>r[0]!=='0'))
   for(let i=1;i<rows.length;i++)assert.ok(Math.abs(rows[i][0]-rows[i-1][0]-.05)<.0001)
   console.log('log',header.length,rows.length)
   await key('Escape')
   if(h===120) {
     for(const loc of ['trailer','mixed','drum','pick','rack','open']){
       await key('o')
       await click(loc==="drum"?'#cargoCards [data-kind="drum"]':'[data-loc="'+loc+'"]')
       if(loc==='pick')await click('[data-truck="7500"]')
       await click('#apply')
       if(await q('#config').evaluate(e=>e.open))await click('#apply')
       await frame()
       const x=await state()
       console.log('start',loc,x[8],x[3],x[5])
       assert.equal(x[5],'')
       if(loc==='trailer'){
         assert.ok(x[8].includes('4250'))
         await key('F6')
         await click('#runVisual')
         await frame()
         await key('Escape')
         await frame()
         assert.ok((await state())[8].includes('4250'))
         await key('Escape')
       }
     }
     await key('F8')
     await key('2')
     await frame()
     await key('3')
     await frame()
     await key('5')
     await frame()
     await key('r')
     await frame()
     await key('1')
     await frame()
     await key('Backspace')
     await frame()
     console.log('post',await state())
   }
   assert.equal((await state())[5],'')
   assert.deepEqual(errors,[])
   console.log('OK',h)
 }finally{await c.close()}
}
