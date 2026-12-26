// node qa/acceleration-report.mjs [output.html]
import {readFileSync,writeFileSync} from 'node:fs'
import {measureLaunch} from './acceleration.mjs'

const data = []
for (const truck of ['7500','4250'])
  for (const mass of truck === '7500' ? [0,1134,2041] : [0,1814])
    for (const dir of [1,-1])
      for (const profile of ['soft',undefined,'hard']) {
        const trace = []
        data.push({...measureLaunch(truck,mass,dir,profile,240,trace),trace})
      }
const template = readFileSync(new URL('./acceleration-template.html',import.meta.url),'utf8')
writeFileSync(process.argv[2] || 'ReachLab-3.0.9-Acceleration.html',template.replace('/*RUNS*/[]',JSON.stringify(data)))
