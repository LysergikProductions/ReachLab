// Compare the old 7500 Medium with Short in this version. Pass the path
// to a 2.9.6 checkout with its Node dependencies available.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Sim } from '../src/physics.js'
import { setPhysicsRate } from '../src/spec.js'

const prior = process.argv[2]
if (!prior) throw Error('Provide the directory containing ReachLab 2.9.6')
const source = file => pathToFileURL(resolve(prior, 'src', file))
const { Sim: Previous } = await import(source('physics.js'))
const { setPhysicsRate: setPrevious } = await import(source('spec.js'))
assert.equal((await import(pathToFileURL(resolve(prior, 'package.json')), {with:{type:'json'}})).default.version, '2.9.6')

console.log('TPS load_kg direction steps result')
for (const hz of [60, 120, 240]) {
  setPrevious(hz)
  setPhysicsRate(hz)
  for (const mass of [0, 1100]) for (const sign of [1, -1]) {
    const cfg = {truck:'7500', mass, spawn:'open'}
    const a = new Previous({...cfg, coast:'medium'})
    const b = new Sim({...cfg, coast:'short'})
    let steps = 0
    function both(u) {
      a.step(u)
      b.step(u)
      steps++
      for (const p of ['speed','groundSpeed','handle']) assert.equal(a[p], b[p], p)
      for (const k of ['x','y','z']) assert.equal(a.o[k], b.o[k], k)
      assert.equal(a.wheels[3].driveForce, b.wheels[3].driveForce)
      assert.equal(a.pack.charge, b.pack.charge)
    }
    while (a.groundSpeed*3.6 < 6 && a.clock < 3) both({drive:sign})
    assert.ok(a.groundSpeed*3.6 >= 6)
    for (let i=0; i<hz*3.5; i++) both({})
    assert.ok(a.groundSpeed < .001 && a.coastMeter.run.distance > 1.6)
    console.log(hz, mass, sign === 1 ? 'forks' : 'truck', steps, 'identical')
  }
}
