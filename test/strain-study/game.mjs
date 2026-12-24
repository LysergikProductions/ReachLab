import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=await import(process.argv[2]||'playwright')
const browser=await chromium.launch({executablePath:process.argv[3],headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await browser.newPage({viewport:{width:1366,height:768}})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto(pathToFileURL(resolve('ReachLab.html')).href+'#low')
if (await page.locator('#quickStart').count()) {
  await page.click('[data-start-truck="7500"]')
  await page.click('#startRun')
}
await page.waitForFunction(()=>document.body.dataset.ready==='yes'||!document.querySelector('#error').hidden)
await page.waitForFunction(()=>document.querySelector('#boot').hidden)
assert.deepEqual(errors,[])
await page.keyboard.press('r')
await page.waitForFunction(()=>!!document.querySelector('#strainUpperPeak').textContent)
const result=async()=>console.log(await page.evaluate(()=>[...['strainLeft','strainRight','strainUpperPeak','strainLowerPeak','strainHold','strainFlag','strainRead','shift','tilt']].map(id=>document.getElementById(id).textContent)))
await result()
await page.keyboard.down('ArrowRight')
await page.waitForTimeout(1750)
await page.keyboard.up('ArrowRight')
await page.keyboard.press('p')
await page.waitForTimeout(400)
await result()
await page.keyboard.press('5')
await page.waitForTimeout(180)
await page.locator('#strainBars').click()
await page.mouse.move(400,500)
await result()
await page.screenshot({path:join(tmpdir(),'strain-live.png')})
await page.keyboard.press('u')
await page.waitForTimeout(200)
assert(!(await page.locator('#strainPanel').isVisible()))
await page.keyboard.press('u')
await page.waitForTimeout(200)
assert(await page.locator('#strainPanel').isVisible())
await page.keyboard.press('v')
await page.waitForTimeout(150)
assert(!(await page.locator('#strainPanel').isVisible()))
await page.keyboard.press('r')
await page.waitForTimeout(150)
assert(await page.locator('#strainPanel').isVisible())
assert(!(await page.locator('#inspector').isVisible()))
await page.keyboard.press('r')
assert(!(await page.locator('#strainPanel').isVisible()))
assert.deepEqual(errors,[])
console.log('Game inspection passed')
}finally{await browser.close()}
