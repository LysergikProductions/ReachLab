import assert from 'node:assert/strict'
import test from 'node:test'
import { fixed, overlap, palletBox } from '../src/geometry.js'
import { laneZ, mixedFreight, mixedManifest, mixedVan, receipt, saltFreight, van } from '../src/shipment.js'
import { G } from '../src/spec.js'
import { stepTank } from '../src/liquid.js'

test('Door 05 has a repeatable, fork-handled mix in twelve clear pairs', () => {
  const { items, count, total } = mixedManifest()
  assert.equal(count, 24)
  assert.equal(total, 21060)
  assert.equal(total, items.reduce((sum,p) => sum+p.mass, 0))
  assert.deepEqual(mixedFreight({kind:'drum',mass:300,fill:0,delivery:9}), items)
  for (const kind of ['ibc','drums','cartons','crate']) {
    assert.equal(items.filter(p => p.kind===kind).length, 6)
  }
  const all = [...items,...saltFreight()]
  assert.equal(new Set(all.map(p=>p.uid)).size, 48)
  assert.equal(new Set(all.map(p=>p.id)).size, 48)

  const boxes = items.map(palletBox)
  boxes.forEach((b,i) => {
    assert.equal(b.p.mixedLot, i+1)
    assert.equal(b.p.lot, undefined)
    assert.equal(b.o.z, laneZ(i%2,mixedVan))
    assert.ok(Math.abs(b.o.z-mixedVan.centre)+b.c < mixedVan.opening/2)
    assert.ok(b.o.x+b.a < mixedVan.mouth && b.o.x-b.a > mixedVan.mouth-mixedVan.length)
    assert.ok(b.o.y+b.b < mixedVan.ceiling)
    if (i%2) assert.equal(b.o.x, boxes[i-1].o.x)
    if (i>=2) assert.ok(b.o.x+b.a < boxes[i-2].o.x-boxes[i-2].a)
    for (const other of boxes.slice(0,i)) assert.ok(!overlap(b,other))
  })

  const tote = items[0]
  assert.equal(tote.mass, 60+10*tote.fill)
  stepTank(tote, 2, G, 0)
  assert.notEqual(tote.rateX, 0)
  assert.equal(mixedFreight()[0].rateX, 0)
})

test('Receiving credits each manifest only for settled freight and reverses on reloading', () => {
  const mixed = mixedFreight().map(palletBox), salt = saltFreight().map(palletBox)
  const s = {cfg:{}, stock:[...mixed,...salt], awake:new Set()}
  const ledger = () => receipt(s,mixedVan)
  assert.equal(ledger().inside, 24)
  assert.equal(receipt(s).inside, 24)

  // Exchanging trailers must not credit either manifest as inside or received.
  const [a,b] = mixed
  a.o.z = laneZ(false,van)
  salt[0].o.z = laneZ(false,mixedVan)
  for (const r of [ledger(), receipt(s)]) {
    assert.deepEqual([r.inside,r.moving,r.received,r.gross], [23,1,0,0])
  }
  a.o.z = laneZ(false,mixedVan)
  a.o.x = -12.6
  assert.equal(ledger().received, 0)
  a.o.x = b.o.x = salt[0].o.x = -10
  s.awake.add(a)
  assert.equal(ledger().gross, b.p.mass)
  s.awake.delete(a)
  assert.equal(ledger().gross, a.p.mass+b.p.mass)
  assert.equal(receipt(s).gross, salt[0].p.mass)
  a.supported = true
  assert.equal(ledger().active, 1)
  assert.equal(ledger().gross, b.p.mass)

  s.stock = s.stock.filter(box => box!==a && box!==b)
  s.load = b.p
  s.parkedMixedLots = [1]
  assert.deepEqual(ledger().state.slice(0,2), ['lifting','lifting'])
  assert.equal(ledger().gross, 0)
  assert.equal(receipt(s).active, 0)
  s.load = null
  s.parkedMixedLots = []
  s.stock.push(palletBox(a.p),palletBox(b.p))
  assert.equal(ledger().inside, 24)
  assert.equal(ledger().moving, 0)
})

test('Both full deliveries fit the dock at once with independent receiving totals', () => {
  const stage = (pallets,model) => pallets.map((p,i) => palletBox({
    ...p, x:-10.9+(i%12)*1.38, z:model.centre+(i<12?-4:4), yaw:0,
  }))
  const stock = [...stage(saltFreight(),van), ...stage(mixedFreight(),mixedVan)]
  stock.forEach((b,i) => {
    for (const other of [...fixed,...stock.slice(0,i)]) assert.ok(!overlap(b,other))
  })
  const s = {cfg:{},stock,awake:new Set()}
  const salt = receipt(s), mixed = receipt(s,mixedVan)
  assert.deepEqual([salt.received,salt.gross,salt.bags], [24,29592,1440])
  assert.deepEqual([mixed.received,mixed.gross,mixed.bags], [24,21060,0])
})
