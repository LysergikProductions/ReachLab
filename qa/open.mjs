import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright-core')
export async function boot(hz=120,width=1280,height=720,low=true){
 const c=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,
   args:process.env.SOFTWARE_GL==='1'?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[]})
 const p=await c.newPage({viewport:{width,height},acceptDownloads:true})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,650))})
 try{
   await p.goto(pathToFileURL(resolve('ReachLab-2.6.5-'+hz+'TPS.html')).href+(low?'#low':''))
   await p.waitForFunction(()=>document.body.dataset.ready||!document.querySelector('#error').hidden)
   await p.waitForTimeout(750)
   assert.equal(await p.locator('#error').textContent(),'')
   assert.equal(await p.locator('#clockButton').textContent(),hz+' TPS')
   return {c,p,errors}
 }catch(e){await c.close();throw e}
}
