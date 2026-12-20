import { writeFileSync } from 'node:fs'
import { Group } from 'three'
import { rearGear } from '../src/rearGear.js'
import { truck } from '../src/spec.js'
const root = new Group()
const update=rearGear(root)
const out=[]
for(let k=-24;k<=24;k++) {
 const a=k/24*truck.steerLimit
 const wheels=[null,null, ...[1,-1].map(side=>({spin:0,steer:Math.atan2(Math.sin(a),Math.cos(a)-side*truck.rear*Math.sin(a)/truck.wheelbase)}))]
 update({wheels})
 out.push({a, groups:Object.fromEntries(root.children[0].children.map(c=>[c.name,[[c.position.x,-c.position.z,c.position.y].map(n=>n*.001),c.rotation.y]]))})
}
writeFileSync('poses.json',JSON.stringify(out))
