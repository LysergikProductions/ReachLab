import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { truckDefaults, specFor } from '../src/spec.js'
import { setDriveBrake, drive } from '../src/wheels.js'

const models = ['4250', '5500', '7500']
for (const truck of models) {
  test(truck + ' · operator defaults apply to the selected truck and every spare', () => {
    const cfg = truckDefaults(truck)
    const spec = specFor({truck})
    assert.equal(cfg.truck, truck)
    assert.equal(cfg.battery, spec.battery)
    assert.equal(cfg.carriage, spec.carriage)
    assert.equal(cfg.tillerRatio, truck === '4250' ? 3.25 : spec.tillerRatio)
    const sim = new Sim({...cfg, spawn: truck === '5500' ? 'order' : 'open'})
    const fleet = new Fleet(sim)
    assert.deepEqual([...new Set(fleet.units.map(u => u.sim.cfg.truck))].sort(), models)
    for (const {sim: s} of fleet.units) {
      assert.equal(s.cfg.liquidMotion, true)
      assert.equal(s.cfg.acceleration, 'medium')
      assert.equal(s.cfg.coast, 'medium')
      assert.equal(s.cfg.deadman, 'standard')
      assert.equal(s.cfg.deadmanDelay, 25)
    }
    const wheel = sim.wheels[drive]
    wheel.tread = 3 / 3.6
    setDriveBrake(sim, wheel, {drive: 1})
    setDriveBrake(sim, wheel, {brake: true})
    assert.equal(wheel.brakeMode, 'autoPlug')
    wheel.tread = 0.8 / 3.6
    setDriveBrake(sim, wheel, {brake: true})
    assert.equal(wheel.brakeMode, 'locked')
  })
}
