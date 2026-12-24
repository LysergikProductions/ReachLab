import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const {version}=require('../package.json')
const {chromium}=process.env.PLAYWRIGHT_MODULE
  ? await import(process.env.PLAYWRIGHT_MODULE) : require('playwright-core')
export async function boot(hz=120,width=1280,height=720,low=true){
 const c=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,
   args:process.env.SOFTWARE_GL==='1'?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[]})
 const p=await c.newPage({viewport:{width,height},acceptDownloads:true})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,650))})
 try{
   const url=new URL(`../ReachLab-${version}-${hz}TPS.html`,import.meta.url)
   if(low)url.hash='low'
   await p.goto(url.href)
   await p.locator('#quickStart[open] [data-start-truck="7500"]').click()
   await p.locator('#startRun').click()
   await p.waitForFunction(()=>(document.body.dataset.ready&&document.querySelector('#boot').hidden)||
     !document.querySelector('#error').hidden,null,{timeout:90000})
   assert.equal(await p.locator('#error').textContent(),'')
   assert.match(await p.locator('#modelTitle').textContent(),/7500/)
   assert.equal(await p.locator('#clockButton').textContent(),hz+' TPS')
   return {c,p,errors}
 }catch(e){await c.close();throw e}
}
