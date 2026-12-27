import {advanceFixed} from './frameClock.js'
import { TPS, physicsRates } from './spec.js'
import { cueAt, circuitName, circuitSeconds, finishCircuit } from './circuit.js'
import { dockReplay } from './dockCircuit.js'
import { localWorker } from './forecastBridge.js'
const version='3.1.4'
const palletReplay={name:circuitName, seconds:circuitSeconds, camera:'Orbit', cueAt}
const $ = id => document.getElementById(id)
const fixed=(v,n=1)=>Number.isFinite(v)?v.toFixed(n):'—'
const clip=x=>Math.min(1,Math.max(0,x))
const progress=(id,x)=> $(id).style.width=(100*clip(x))+'%'
const message=t=>$('testStatus').textContent=t
function rendererInfo(view) {
  const gl=view.ren.getContext()
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  return {
    browser:navigator.userAgent, logicalCores:navigator.hardwareConcurrency,
    renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
    pixels:[gl.drawingBufferWidth,gl.drawingBufferHeight],graphics:view.hd?'hd':view.low?'low':'normal',
    ...(view.hd ? {hdResolution:view.hdPixels,renderScale:view.resolution.scale,
      lastHDPreparationMs:view.hdPreparationMs,viewWarmup:view.hdSweep} : {}),
    antialias:gl.getContextAttributes()?.antialias, predictions:false, sound:false
  }
}
export function wireComparison(api){
  const dialog=$('compare'), choose=Array.from(dialog.querySelectorAll('[data-tps]'))
  // Each route owns its results. A Pallet 01 worker never contributes
  // CPU numbers to a Dock 07 export, even after a route change.
  const records=new Map([palletReplay,dockReplay].map(route=>[route,{
    version,scenario:route.name,simSeconds:route.seconds,physics:null,graphics:null
  }]))
  let route=palletReplay, data=records.get(route)
  const readyMessage=$('testStatus').textContent
  let selected,worker=null,live=null,reference=null
  const sync=()=>{
    for(const b of choose) b.setAttribute('aria-pressed', String(+b.dataset.tps===selected))
    $('rateExplain').textContent='Current run · '+TPS+' TPS'+(TPS===selected?'':'   /   Changing rate resets this run.')
    $('useRate').disabled=selected===TPS || !!worker
    $('useRate').textContent=selected===TPS?'Current rate':'Restart at '+selected+' TPS'
    $('clockButton').textContent=TPS+' TPS'
    $('tpsTarget').textContent=String(TPS)
  }
  const render=()=>{
    const rows=$('testBody')
    rows.replaceChildren()
    const cpu=data.physics?.summary, gfx=data.graphics?.runs
    const max=cpu?Math.max(...cpu.map(r=>r.msPerSecond)):1
    for (const hz of physicsRates) {
      const c=cpu?.find(r=>r.hz===hz), g=gfx?.find(r=>r.hz===hz)
      const from=gfx?.length===3?gfx:cpu
      const a=from?.find(r=>r.hz===hz)?.state,b=from?.find(r=>r.hz===240)?.state
      const delta=a&&b?hz===240?'ref':Math.round(Math.hypot(a.x-b.x,a.z-b.z)*1000)+' mm':'—'
      const row=rows.insertRow()
      row.style.setProperty('--size',c?100*c.msPerSecond/max+'%':'0%')
      for(const value of [hz+' TPS',fixed(c?.msPerSecond,2),c?fixed(c.realtime)+'×':'—',fixed(g?.fps),fixed(g?.p95),fixed(g?.tps),delta]){
        row.insertCell().textContent=value
      }
      if(g&&g.tps<.95*hz) row.cells[5].classList.add('slow')
      if(reference) {
        const cpu=reference.physics?.summary.find(r=>r.hz===hz)
        const gpu=reference.graphics?.runs.find(r=>r.hz===hz)
        const refRow=rows.insertRow()
        refRow.className='referenceRow'
        for(const v of ['Reference',fixed(cpu?.msPerSecond,2),cpu?fixed(cpu.realtime)+'×':'—',fixed(gpu?.fps),fixed(gpu?.p95),fixed(gpu?.tps),'']){
          refRow.insertCell().textContent=v
        }
      }
    }
    $('exportTest').disabled=!(cpu||gfx?.length)
  }
  const busy=v=>{
    for(const id of ['runVisual','runCompute','palletRoute','dockRoute']) $(id).disabled=v
    $('stopTest').hidden=!v
    sync()
  }
  function stopWorker(info) {
    worker?.terminate()
    worker=null
    busy(false)
    if(info) message(info)
  }
  function open(){
    api.release()
    selected=TPS
    sync()
    render()
    dialog.showModal()
  }
  $('clockButton').onclick=open
  for(const b of choose) b.onclick=()=>{selected=Number(b.dataset.tps);sync()}
  $('useRate').onclick=()=>{
    if(worker||selected===TPS)return
    dialog.close()
    api.change(selected)
    sync()
  }
  const selectRoute=next=>{
    if(worker||live||route===next)return
    route=next
    data=records.get(route)
    const dock=route===dockReplay
    dialog.classList.toggle('dockReplay',dock)
    $('palletRoute').setAttribute('aria-pressed',String(!dock))
    $('dockRoute').setAttribute('aria-pressed',String(dock))
    $('palletRouteInfo').hidden=dock
    $('dockRouteInfo').hidden=!dock
    $('computeGroup').hidden=dock
    $('testDuration').textContent=route.seconds*physicsRates.length+' s'
    progress('testProgress',data.physics||data.graphics?1:0)
    setReference(null)
    message(data.graphics?graphicsSummary():readyMessage)
  }
  $('palletRoute').onclick=()=>selectRoute(palletReplay)
  $('dockRoute').onclick=()=>selectRoute(dockReplay)
  $('runCompute').onclick=()=>{
    if(worker||live||route!==palletReplay)return
    api.disablePrediction()
    try{
      worker=localWorker()
      if(!worker)throw new Error('Worker unavailable')
      busy(true)
      progress('testProgress',0)
      message('Preparing the physics worker…')
      const env=rendererInfo(api.view)
      worker.onerror=e=>{e.preventDefault();stopWorker('Test stopped. '+e.message)}
      worker.onmessage=({data:r})=>{
        if(r.warm) message('Warming up · '+r.warm+' TPS')
        if(r.count){
          progress('testProgress',r.count/r.total)
          message('Physics · trial '+r.count+' of '+r.total+'  /  '+r.hz+' TPS')
        }
        if(r.summary){
          data.physics={environment:env,completed:new Date().toISOString(),...r}
          render()
          const ok=r.runs.every(m=>m.state.mass===1100&&m.state.support==='carried'&&!m.state.tip&&m.state.stageChanges===2)
          stopWorker(ok?'Physics complete · median of six trials. All 18 runs finished with the pallet on the forks.':'Check the saved results. Load support or mast travel differed between runs.')
        }
      }
      worker.postMessage({measure:true})
    }catch(e){stopWorker('Open the downloaded file in Chrome or Edge with workers enabled. '+e.message)}
  }
  $('stopTest').onclick=()=>stopWorker('Physics test cancelled.')
  dialog.addEventListener('close',()=>{if(worker)stopWorker('Physics test cancelled.')})
  // The imported record is only a visual reference. Never take commands,
  // configuration or untrusted markup from a results file.
  function setReference(value,filename){
    reference=value
    $('referenceButton').textContent=value?'Clear reference':'Load reference'
    const note=$('referenceNote')
    note.hidden=!value
    if(value){
      const env=value.graphics?.environment
      note.textContent='Reference · '+filename+(env?' · '+env.graphics+' · '+env.pixels.join(' × ')+' pixels':' · physics only')
    }
    render()
  }
  $('referenceButton').onclick=()=>reference?setReference(null):$('referenceFile').click()
  $('referenceFile').onchange=async e=>{
    const file=e.target.files?.[0]
    if(!file)return
    e.target.value=''
    try{
      if(file.size>3e6)throw Error()
      const ref=JSON.parse(await file.text())
      if(!['2.4.0','2.4.1','2.4.2','2.4.3','2.5.0','2.5.1','2.5.2','2.6.2','2.6.3','2.6.4','2.6.5','2.7.0','2.7.1','2.7.2','2.7.3','2.7.4','2.8.0-alpha.1','2.8.1','2.8.2','2.9.0','2.9.1','2.9.2','2.9.3','2.9.4','2.9.5','2.9.6','2.9.7','2.9.8','2.9.9','3.0.0','3.0.1','3.0.2','3.0.3','3.0.4','3.0.5','3.0.6','3.0.7','3.0.7b','3.0.8','3.0.9','3.1.0','3.1.1',version].includes(ref.version))throw Error()
      if(ref.scenario!==route.name||ref.simSeconds!==route.seconds||!(ref.physics||ref.graphics))throw Error()
      if(route===dockReplay && (!['3.1.0','3.1.1',version].includes(ref.version) || ref.physics || !ref.graphics))throw Error()
      if(ref.physics&&ref.physics.summary.length!==physicsRates.length)throw Error()
      if(ref.graphics&&ref.graphics.runs.length!==physicsRates.length)throw Error()
      for(const hz of physicsRates){
        if(ref.physics&&!ref.physics.summary.some(r=>r.hz===hz&&r.msPerSecond>0&&Number.isFinite(r.msPerSecond)&&Number.isFinite(r.realtime)))throw Error()
        if(ref.graphics&&!ref.graphics.runs.some(r=>r.hz===hz&&[r.fps,r.tps,r.p95].every(Number.isFinite)))throw Error()
      }
      if(ref.graphics){
        const env=ref.graphics.environment
        if(!['low','normal','hd'].includes(env.graphics)||env.pixels.length!==2||!env.pixels.every(Number.isFinite))throw Error()
      }
      setReference(ref,file.name)
      message('Grey rows show the imported run. Compare the same graphics preset and resolution for FPS.')
    }catch{message('Choose a compatible ReachLab '+route.name+' results JSON file.')}
  }
  $('exportTest').onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    a.download='ReachLab-'+version+'-'+route.name.replace(' ','')+'-'+(data.graphics?'3D':'Physics')+'-'+Date.now()+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),4000)
  }
  // Use the actual warehouse, renderer, HUD, collision solve and 20 Hz log.
  // Warm the GPU and exclude scene preparation from each measured pass.
  function next(){
    const hz=physicsRates[live.runs.length]
    api.prepare(hz,route)
    sync()
    Object.assign(live,{hz,frames:0,tick:0,bank:0,gaps:[],first:0,last:0,warm:3,stepMs:0})
    $('replayLabel').textContent='PASS 0'+(live.runs.length+1)+' / 03  ·  '+hz+' TPS'
    $('replayCue').textContent='Preparing…'
    progress('replayProgress',0)
  }
  function graphicsSummary(){
    const env=data.graphics.environment
    return route.name+' · '+env.graphics.toUpperCase()+' · '+env.pixels.join(' × ')+' pixels. Amber means live TPS fell below 95% of target.'
  }
  function end(reason) {
    if(!live)return
    if(!reason)data.graphics={completed:new Date().toISOString(),environment:live.environment,runs:live.runs}
    live=null
    $('replayShade').hidden=true
    api.restore()
    open()
    message(reason||graphicsSummary())
    progress('testProgress',reason?0:1)
  }
  $('runVisual').onclick=()=>{
    if(worker||live)return
    dialog.close()
    api.save()
    const environment={...rendererInfo(api.view),camera:route.camera}
    if(route===dockReplay)Object.assign(environment,{
      truck:'4250',dockDoor:7,cabFov:90,forkMonitor:'separate',workLights:!!api.view.hd
    })
    live={environment,runs:[]}
    $('replayShade').hidden=false
    next()
  }
  $('stopReplay').onclick=()=>end('3D test cancelled.')
  window.addEventListener('keydown',e=>{
    if(!live)return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(e.code==='Escape')end('3D test cancelled.')
  },true)
  window.addEventListener('resize',()=>{if(live)end('Viewport changed. Repeat the 3D test at a fixed size.')})
  document.addEventListener('visibilitychange',()=>{if(live&&document.hidden)end('3D test interrupted when tab was hidden.')})
  selected=TPS
  sync()
  return {
    get active(){return !!live},
    abort(){if(live)end('3D test interrupted.')},
    frame(now){
      const a=live
      if(a.warm-->0){api.render(true);return}
      if(!a.first){a.first=a.last=now;return}
      const dt=now-a.last
      a.last=now
      if(dt<=0)return
      a.gaps.push(dt)
      a.bank+=dt/1000
      const n=route.seconds*a.hz
      const start=performance.now()
      a.bank=advanceFixed(a.bank,()=>{
        api.step(route.cueAt(a.tick,a.hz)[2])
        return ++a.tick<n
      })
      a.stepMs+=performance.now()-start
      $('replayCue').textContent=route.cueAt(a.tick,a.hz)[1]
      progress('replayProgress',a.tick/n)
      a.frames+=api.render()
      if(a.tick===n){
        const seconds=(now-a.first)/1000
        const sorted=a.gaps.slice().sort((a,b)=>a-b)
        a.runs.push({hz:a.hz,ticks:n,seconds,stepMs:a.stepMs,frames:a.frames,fps:a.frames/seconds,
          tps:n/seconds,p95:sorted[Math.ceil(sorted.length*.95)-1],intervals:a.gaps,state:finishCircuit(api.state())})
        if(a.runs.length<physicsRates.length)next()
        else end()
      }
    }
  }
}
