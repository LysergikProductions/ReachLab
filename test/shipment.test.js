import assert from 'node:assert/strict'
import test from 'node:test'
import { Sim } from '../src/physics.js'
import { fixed, overlap, palletBox } from '../src/geometry.js'
import { G, palletPocket } from '../src/spec.js'
import { runSample, csv } from '../src/telemetry.js'
import { manifest, mixedManifest, saltFreight, receipt, laneZ, van, palletSpec } from '../src/shipment.js'
const salt = b => b.p?.kind === 'salt'
const scene = (opts={}) => new Sim({spawn:'trailer',...opts})

test('Shipment weight includes the pallet, 60 empty bags and wrap in the dynamics',()=>{
  const m=manifest()
  assert.deepEqual(m,{pallet:29,bagG:62,wrap:0.28,packaging:4,gross:1233,total:29592,net:1200,bags:60,count:24})
  const cfg={palletKg:40}
  assert.equal(manifest(cfg).total,29856)
  const p=saltFreight(cfg)[0]
  assert.equal(p.mass,1244)
  const h=palletSpec.height
  assert.ok(Math.abs((p.cargoY+palletPocket)*p.mass - 40*h/2 - 1204*(h+0.48))<1e-8)
  assert.ok(p.cargoY<saltFreight()[0].cargoY)
  assert.equal(manifest({wrapKg:0,bagG:0}).gross,1229)
  assert.equal(manifest({wrapKg:0.5,bagG:50}).gross,1232.5)
})

test('All 24 pallets fit inside the trailer and both clear lanes line up',()=>{
  const s=scene({truck:'7500',attachment:'clamp',lane:'right'})
  assert.equal(s.spec.name,'4250-C40TT')
  assert.equal(s.cfg.attachment,'forks')
  assert.equal(s.o.z,laneZ(true))
  assert.equal(scene().o.z,laneZ(false))
  assert.ok(fixed.some(b=>b.kind==='door'&&b.o.z===5))
  assert.ok(!s.fixed.some(b=>b.kind==='door'&&b.o.z===5))
  for(const kind of ['header','trailer roof','trailer nose','trailer wall'])
    assert.ok(s.fixed.some(b=>b.kind===kind))
  const rows=s.stock.filter(salt)
  assert.equal(new Set(rows.map(b=>b.p.uid)).size,24)
  assert.equal(receipt(s).inside,24)
  rows.forEach((b,i)=>{
    assert.equal(b.o.z,laneZ(i%2))
    assert.ok(b.o.x+b.a<van.mouth && b.o.x-b.a>van.mouth-van.length)
    for(const other of [...s.fixed,...rows.slice(0,i)]) assert.ok(!overlap(b,other))
  })
})

test('Warehouse staging holds the whole shipment. The count reverses on re-lift and excludes a pallet partly on the plate',()=>{
  const s=scene()
  const stock=s.stock.filter(b=>!salt(b))
  const bays=saltFreight().map((p,i)=>palletBox({...p,x:-10.9+(i%12)*1.38,z:i<12?1:9,yaw:0}))
  bays.forEach((b,i)=>{
    for(const other of [...s.fixed,...stock,...bays.slice(0,i)]) assert.ok(!overlap(b,other),'Bay '+(1+i)+' intersects '+other.kind)
  })
  s.stock=stock.concat(bays)
  const r=receipt(s)
  assert.deepEqual([r.received,r.moving,r.net,r.gross,r.bags],[24,0,28800,29592,1440])
  const a=bays[0]
  s.awake.add(a)
  assert.equal(receipt(s).received,23)
  s.awake.delete(a)
  a.o.x=-12.6
  assert.equal(receipt(s).received,23)
  a.o.x=-10.9
  assert.equal(receipt(s).received,24)
  s.stock=s.stock.filter(b=>b!==a)
  s.load=a.p
  assert.equal(receipt(s).active,1)
  assert.equal(receipt(s).received,23)
})

test('All starts log three shipments, all beds, rate, contact, plasticity and fracture channels',()=>{
  const s=scene({palletKg:40,trailerHeight:-75,suspension:true,dockJoints:false})
  s.step({})
  const row=runSample(s,{})
  const header=csv([row]).split('\r\n')[0].split(',')
  const steel = ['left','right'].flatMap(side=>['trial_MPa','peak_trial_MPa','heel_H_MPa','trial_at_mm',
    'set_right_mm','set_down_mm','set_aft_mm','yielding','strain_limited'].map(field=>side+'_fork_'+field))
  const fracture=['left','right'].flatMap(side=>['damage_pct','fatigue_pct','crack_depth_pct','damage_at_mm','broken',
    'crack_depth_mm','K_MPa_sqrt_m','Kc_MPa_sqrt_m','crack_face','crack_cause','break_mode','crack_at_break_mm'].map(field=>side+'_fork_'+field))
  function verify(data,offset){
    const [keys,values]=csv([data]).split('\r\n').map(line=>line.split(','))
    assert.equal(keys.length,values.length)
    const stop=offset+steel.length+fracture.length
    assert.deepEqual(keys.slice(offset,stop),[...steel,...fracture])
    assert.deepEqual(keys.slice(stop),['traction_state','traction_limit_pct','motor_est_A','motor_load_est_N','encoder_error_mps','excess_accel_mps2','motor_iq_est_A'])
    if(data[stop] === undefined) assert.ok(values.slice(stop).every(v=>v===''))
    else {
      assert.equal(data[stop],'normal')
      assert.equal(data[stop+1],100)
      assert.ok(data.slice(stop+2).every(Number.isFinite))
    }
    for(let i=offset;i<stop;i++){
      if(/_(face|cause|mode)$/.test(keys[i]))assert.equal(values[i],'')
      else assert.ok(Number.isFinite(data[i]),keys[i])
    }
  }
  verify(row,262)
  assert.equal(row[header.indexOf('physics_tps')],240)
  assert.equal(header.length,row.length)
  assert.equal(row[header.indexOf('pallets_in_trailer')],24)
  assert.equal(row[header.indexOf('shipment_gross_kg')],29856)
  const byName = name => row[header.indexOf(name)]
  assert.equal(byName('chep_pallets_in_trailer'),360)
  assert.equal(byName('dock_07_pallets'),0)
  assert.equal(byName('dock_09_cargo_N'),0)
  assert.ok(Math.abs(byName('dock_11_cargo_N')-10440*G)<1e-6)
  assert.equal(byName('suspension_enabled'),1)
  assert.equal(byName('dock_joints_enabled'),0)
  assert.equal(byName('trailer_set_mm'),-75)
  assert.equal(byName('trailer_door_mm'),-75)
  assert.equal(byName('trailer_nose_mm'),-75)
  assert.equal(byName('trailer_pitch_deg'),0)
  assert.equal(byName('trailer_truck_N'),0)
  assert.ok(Math.abs(byName('trailer_cargo_N')-29856*G)<1e-6)
  s.stock=s.stock.filter(b=>!salt(b))
  for(let i=0;i<300;i++) s.step({})
  const empty=runSample(s,{})
  assert.ok(empty[header.indexOf('trailer_door_mm')]>empty[header.indexOf('trailer_nose_mm')])
  assert.ok(empty[header.indexOf('trailer_pitch_deg')]>0)
  assert.equal(empty[header.indexOf('trailer_cargo_N')],0)
  const dock=new Sim({spawn:'dock'})
  dock.step({})
  const other=runSample(dock,{})
  verify(other,262)
  assert.equal(other[header.indexOf('pallets_in_trailer')],24)
  assert.equal(other[header.indexOf('mixed_pallets_in_trailer')],24)
  assert.equal(other[header.indexOf('mixed_shipment_gross_kg')],mixedManifest().total)
  assert.equal(byName('mixed_trailer_door_mm'),-75)
  assert.equal(byName('mixed_trailer_pitch_deg'),0)
  assert.ok(Math.abs(empty[header.indexOf('mixed_trailer_cargo_N')]-mixedManifest().total*G)<1e-6)
})
