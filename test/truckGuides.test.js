import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { guideHTML } from '../tools/truck-guides.mjs'
import { truck, dockTruck, hoistRate, def } from '../src/spec.js'
import { mastExtension } from '../src/mast.js'

const build = read('ReachLab.html','utf8')
const {version} = JSON.parse(read('package.json','utf8'))
// The public revision suffix, e.g. 3.0.7b, is build metadata in npm.
const displayVersion = version.replace(/\+([a-z])$/, '$1')
for(const id of ['7500','4250','5500']) {
  test(id + ' · the offline reference opens the same file as the standalone guide',()=>{
    const standalone = read('guides/'+id+'.html','utf8')
    const link = build.match(new RegExp('<a id="guide'+id+'"[^>]*data-embedded="([^"]+)"'))
    assert.ok(link)
    assert.ok(Buffer.from(link[1],'base64').toString('utf8') === standalone, 'Run npm run build after editing a guide')
    assert.equal(standalone.match(/<title>[^<]*ReachLab ([^\s<]+)/)?.[1], displayVersion)
    assert.doesNotMatch(standalone,/<(?:script|img|iframe|link)\b[^>]+(?:src|href)="(?!data:)/i)
    if(id !== '5500') assert.ok(guideHTML(id) === standalone, 'Rebuild the generated pages')
  })
}

test('4250 · both guide languages use the actual speed bands and matching angle presets',()=>{
  for(const language of ['en','fr']) {
    const guide=guideHTML('4250',language)
    const cfg=JSON.parse(guide.match(/const model = (\{.+\})\n/)[1])
    assert.deepEqual(cfg.turn,[def.turnAngle1,def.turnSpeed1,def.turnAngle2,def.turnSpeed2,def.turnAngle3,def.turnSpeed3,dockTruck.travelMax*3.6])
    const presets=[...guide.matchAll(/<button data-turn="([0-9.]+)">([^<]+)<\/button>/g)]
    for (const angle of [def.turnAngle1,def.turnAngle2,def.turnAngle3]) {
      const button=presets.find(([,value])=>Number(value)===angle)
      assert.equal(button?.[2],angle.toLocaleString(language+'-CA')+'°')
    }
  }
})

for(const spec of [truck,dockTruck]) {
  const dock = spec === dockTruck
  const guide = guideHTML(dock?'4250':'7500')
  const cfg = JSON.parse(guide.match(/const model = (\{.+\})\n/)[1])
  test(spec.name + ' · the guide tracks lift geometry and loaded valve rates',()=>{
    let highest = 0
    for(let h=cfg.min;h<=cfg.max;h++){
      const e=Math.max(h-cfg.handoff,0)
      const rail=cfg.collapsed+(e<=240?cfg.takeup[e]:Math.round(e*cfg.rail/(cfg.max-cfg.handoff)))
      const reference=1000*(spec.collapsed+mastExtension({spec,h:h/1000}))
      assert.ok(Math.abs(reference-rail)<.501)
      const envelope = Math.max(cfg.guard,rail,h+cfg.rest)
      assert.ok(envelope>=highest)
      highest=envelope
    }
    assert.equal(highest,Math.round(1000*spec.extended))
    for(let m=0;m<=spec.cap;m++){
      const i=cfg.speeds.findIndex(([mass],j)=>j>0 && mass>=m)
      const a=cfg.speeds[i-1], b=cfg.speeds[i], p=(m-a[0])/(b[0]-a[0])
      for(const j of [1,2]) assert.ok(Math.abs(hoistRate({spec,dock},m,j===2)-(a[j]+p*(b[j]-a[j])))<1e-8)
    }
  })
}
