import test from 'node:test'
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {seedCrack,updatePlastic} from '../src/plastic.js'
import {runSample,csv} from '../src/telemetry.js'
import {captureContact,drawContact} from '../src/bladeReadout.js'

function specimen(){
  const s=new Sim({truck:'4250',mass:0})
  const f=seedCrack(s.flex.left,2.4,'top',.1)
  const load=[{u:1.06,x:0,y:-30000,z:0,dx:0,dy:0}]
  const separate=()=>{
    for(let i=0;i<240 && !f.broken;i++)updatePlastic(s.flex.left,load,1/240)
    assert.ok(f.broken)
  }
  return {s,f,separate}
}

test('The log distinguishes initial crack, critical depth and complete separation on the affected blade',()=>{
  const {s,f,separate}=specimen()
  const before=runSample(s,{})
  separate()
  const [names,cracked,broken]=csv([before,runSample(s,{})]).trimEnd().split('\r\n').map(row=>row.split(','))
  assert.equal(names.length,cracked.length)
  assert.equal(names.length,broken.length)
  const left=name=>names.indexOf('left_fork_'+name)
  assert.equal(cracked[left('damage_pct')],'100')
  assert.equal(cracked[left('crack_face')],'top')
  assert.equal(cracked[left('crack_cause')],'pre-existing')
  assert.equal(cracked[left('crack_depth_mm')],'2.4')
  assert.equal(cracked[left('broken')],'0')
  assert.equal(cracked[left('break_mode')],'')
  assert.equal(broken[left('break_mode')],f.mode)
  assert.equal(broken[left('broken')],'1')
  assert.equal(broken[left('crack_depth_pct')],'100')
  assert.ok(Math.abs(+broken[left('crack_at_break_mm')]-f.criticalDepthMM)<1e-6)
  assert.ok(Math.abs(+broken[left('damage_at_mm')]-f.at*1000)<1e-6)
  assert.ok(Math.abs(+broken[left('K_MPa_sqrt_m')]-f.intensity)<1e-6)
  assert.equal(+broken[left('Kc_MPa_sqrt_m')],f.critical)
  assert.equal(broken[left('trial_MPa')],'')
  assert.equal(broken[left('set_down_mm')],'')
  assert.equal(broken[left('contact_up_mm')],'')
  assert.ok(+broken[left('peak_trial_MPa')]>0)
  assert.equal(broken[names.indexOf('right_fork_broken')],'0')
})

test('Blade panel fits a narrow opening and retains the break warning in a short one',t=>{
  const {s,separate}=specimen()
  const boxes={bladeTools:{left:12,bottom:116},telemetry:{left:236},drive:{top:480}}
  globalThis.innerWidth=480
  globalThis.document={getElementById:id=>boxes[id] && {getBoundingClientRect:()=>boxes[id]}}
  t.after(()=>{delete globalThis.innerWidth;delete globalThis.document})
  const state=captureContact(null,s)
  const labels=[]
  const g={save(){},restore(){},translate(){},rotate(){},scale(){},roundRect(){},beginPath(){},
    fill(){},fillRect(){},strokeRect(){},fillText(text,x,y,width){labels.push({text,x,y,width})}}
  function render(height){
    boxes.drive.top=boxes.bladeTools.bottom+8+height+7
    labels.length=0
    const panel=drawContact(g,state)
    assert.equal(panel.width,214)
    assert.ok(panel.height<=height)
    for(const {text,x,y,width} of labels){
      assert.ok(!/NaN|undefined/.test(text))
      assert.ok(x>=0 && x<=266 && y>0 && y<panel.height && width>0)
    }
    return labels.map(r=>r.text)
  }
  const intact=render(300)
  assert.ok(intact.includes('Cracked') && intact.includes('2.40 mm'))
  separate()
  assert.ok(render(300).includes('Broken'))
  for(const height of [150,114,87])assert.match(render(height).join(' '),/Broken/)
  delete s.flex.left.plastic
  assert.ok(!render(300).includes('Damage'))
})
