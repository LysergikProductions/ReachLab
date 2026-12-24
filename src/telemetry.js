import { manifest, mixedManifest, mixedVan, receipt, chepVan, empty7, empty9, aboard } from './shipment.js'
import { reachMotorAmps, reachPhaseAmps } from './tractionMeter.js'
import { mastExtension } from './mast.js'
import { driveIndex } from './wheels.js'
import { G, DEG, DT, payloadKg } from './spec.js'
const mixedKg = mixedManifest().total
const columns = [
  's',
  'x_m',
  'y_m',
  'z_m',
  'yaw_deg',
  'longitudinal_kmh',
  'steer_deg',
  'roll_deg',
  'pitch_deg',
  'lift_m',
  'reach_m',
  'shift_m',
  'tilt_deg',
  'pallet_kg',
  'mass_kg',
  'cog_height_m',
  'lateral_g',
  'forward_g',
  'cog_right_m',
  'cog_forward_m',
  'cog_world_x_m',
  'cog_world_y_m',
  'cog_world_z_m',
  'plumb_margin_m',
  'load_line_margin_m',
  'line_right_m',
  'line_forward_m',
  'susp_FL_N',
  'susp_FR_N',
  'idler_RR_N',
  'drive_RL_N',
  'wheels_lifted',
  'overturn',
  'drive_input',
  'steer_input',
  'brake_input',
  'lift_input',
  'reach_input',
  'shift_input',
  'tilt_input',
  'gravity_mps2',
  'friction',
  'drain_grade_pct',
  'battery_kg',
  'operator_kg',
  'load_center_m',
  'load_offset_m',
  'load_height_m',
  'limits',
  'speed_cap_kmh',
  'contact',
  'scenario',
  'cog_above_floor_m',
  'high_lean_cutoff',
  'ground_kmh',
  'velocity_world_x_mps',
  'velocity_world_z_mps',
  'lateral_kmh',
  'carriage_kg',
  'drive_shore_a',
  'rolling_arm_mm',
  'drive_motor_Nm',
  'auto_centre',
  'centring',
  'tiller_turns',
  'drive_steer_deg',
  'idler_steer_deg',
  'steering_lock_events',
  'mouse_travel',
  'joystick_position',
  'travel_handle',
  ...['FL', 'FR', 'idler_RR', 'drive_RL'].flatMap((key) =>
    ['rpm', 'tread_kmh', 'local_kmh', 'slip_kmh', 'tyre_mm', 'side_scrub_kmh'].map(
      (unit) => key + '_' + unit,
    ),
  ),
  'pallet_floor_static_mu',
  'push_test_each_kg',
  'stock_contact_kg',
  'stock_speed_kmh',
  'stock_horizontal_normal_N',
  'truck_recoveries',
  'coast_setting',
  'coasting',
  'coast_distance_m',
  'forecast_right_m',
  'forecast_forward_m',
  'forecast_margin_m',
  'forecast_min_margin_m',
  'forecast_crossing_s',
  'forecast_lift_s',
  'forecast_high_lean_s',
  'left_tip_drop_mm',
  'right_tip_drop_mm',
  'left_tip_deg',
  'right_tip_deg',
  'left_fork_load_N',
  'right_fork_load_N',
  'deck_pitch_deg',
  'deck_roll_deg',
  'fork_mu',
  'support_state',
  'external_support_fraction',
  'fork_supported_kg',
  'left_pressure_m',
  'right_pressure_m',
  'deck_slip_m_s',
  'forecast_pallet_slip_s',
  'forecast_support_loss_s',
  'interval_stock_peak_N',
  'interval_stock_peak_s',
  'interval_stock_impulse_Ns',
  'interval_left_peak_N',
  'interval_right_peak_N',
  'interval_min_margin_m',
  'test_insertion_m',
  'test_side',
  'carriage_float_mm',
  'hoist_rate_m_s',
  'carriage_rate_m_s',
  'underside_normal_N',
  'tilt_resistance_Nm',
  'tilt_stalled',
  'mast_extension_m',
  'mast_transfer_fraction',
  'mast_transfer_active',
  'mast_clanks',
  'fork_floor_clangs',
  'brake_mode',
  'deadman_mode',
  'mechanical_brake_Nm',
  'deadman_s',
  'power_loss',
  'net_load_kg',
  'charge_pct',
  'health_pct',
  'pack_V',
  'resting_V',
  'drop_V',
  'pack_A',
  'pack_kW',
  'energy_used_Wh',
  'battery_limited',
  'jaw_spacing_mm',
  'jaw_state',
  'top_drum_kg',
  'net_load_N',
  'gripped_external_N',
  'grip_take_up_mm',
  'grip_excess_pressure_Pa',
]
// Live CSV only. Each window covers 50 ms.
export function accumulate(window, s) {
  if (s.pushN > window.peak) {
    window.peak = s.pushN
    window.time = s.clock
  }
  window.impulse += s.pushN * DT
  window.left = Math.max(window.left, s.flex.left.force)
  window.right = Math.max(window.right, s.flex.right.force)
  if (!s.tip && s.line) window.margin = Math.min(window.margin ?? Infinity, s.line.margin)
}
export function interval() {
  return { peak: 0, impulse: 0, left: 0, right: 0 }
}
const projectionIndex = columns.indexOf('forecast_right_m')
const lossIndex = columns.indexOf('forecast_pallet_slip_s')
// The callback touches forecast-only fields. Raw measurements stay immutable.
export function completePrediction(row, p) {
  row[projectionIndex] = p.line?.x
  row[projectionIndex+1] = p.line ? -p.line.z : undefined
  row[projectionIndex+2] = p.line?.margin
  row[projectionIndex+3] = p.closest?.margin
  row[projectionIndex+4] = p.crossing?.t
  row[projectionIndex+5] = p.lift
  row[projectionIndex+6] = p.lean
  row[lossIndex] = p.slip
  row[lossIndex+1] = p.loss
}
export function sample(s, u, preview = null, win = null) {
  const p = s.load || s.pickup?.box?.p,
    c = s.cfg
  return [
    s.clock,
    s.o.x,
    s.o.y,
    s.o.z,
    s.yaw() / DEG,
    s.speed * 3.6,
    s.steer / DEG,
    s.roll,
    s.pitch,
    s.h,
    s.reach,
    s.shift,
    s.tilt,
    p?.mass || 0,
    s.displayMass.mass,
    s.displayMass.c.y,
    s.accBody.x / G,
    -s.accBody.z / G,
    s.displayMass.c.x,
    -s.displayMass.c.z,
    s.displayCom.x,
    s.displayCom.y,
    s.displayCom.z,
    s.plumb?.margin,
    s.line?.margin,
    s.line?.x,
    s.line ? -s.line.z : undefined,
    ...s.wheels.map((w) => w.normal),
    s.lifted,
    +s.fallen,
    u.drive || 0,
    u.steer || 0,
    +!!u.brake,
    u.lift || 0,
    u.extend || 0,
    u.side || 0,
    u.tilt || 0,
    G,
    c.mu,
    c.slope,
    c.battery,
    c.operator,
    p?.depth,
    p?.lateral,
    p?.cargoY,
    +c.limits,
    s.limit * 3.6,
    s.contact,
    c.spawn,
    s.heightAGL,
    +s.tip,
    s.groundSpeed * 3.6,
    s.bodyV.x,
    s.bodyV.z,
    s.bodyV.clone().applyQuaternion(s.q.clone().invert()).x * 3.6,
    c.carriage,
    s.dock ? s.wheels[0].shore : c.durometer,
    c.rollingMM,
    s.wheels[driveIndex(s)].driveForce * s.wheels[driveIndex(s)].radius,
    +c.assist,
    +s.centring,
    s.discAngle / (2 * Math.PI),
    s.wheels[3].steer / DEG,
    s.wheels[2].steer / DEG,
    s.lockCount,
    +!!u.mouse,
    u.joystick,
    s.handle,
    ...s.wheels.flatMap((w) => [
      w.rpm,
      w.tread * 3.6,
      w.longSlip === null ? null : w.rolling * 3.6,
      w.longSlip === null ? null : w.longSlip * 3.6,
      w.tyreMM,
      w.longSlip === null ? null : w.slip * 3.6,
    ]),
    c.palletMu,
    c.spawn === 'push' ? c.targetMass : undefined,
    s.pushMass || undefined,
    s.pushMass ? s.pushSpeed * 3.6 : undefined,
    s.pushN,
    s.recoveries,
    c.coast,
    +!!s.coastMeter.run?.active,
    s.coastMeter.run?.distance,
    preview?.line?.x,
    preview?.line ? -preview.line.z : undefined,
    preview?.line?.margin,
    preview?.closest?.margin,
    preview?.crossing?.t,
    preview?.lift,
    preview?.lean,
    s.flex.left.tip * 1000,
    s.flex.right.tip * 1000,
    s.flex.left.angle / DEG,
    s.flex.right.angle / DEG,
    s.flex.left.force,
    s.flex.right.force,
    -Math.atan(s.flex.slope) / DEG,
    -Math.atan(s.flex.crossSlope / Math.hypot(1, s.flex.slope)) / DEG,
    c.forkMu,
    s.pickup?.state || 'none',
    p ? s.bearingShare : undefined,
    payloadKg(s),
    s.flex.left.force > 1 ? s.flex.left.at : undefined,
    s.flex.right.force > 1 ? s.flex.right.at : undefined,
    p ? s.pickup?.slip || 0 : undefined,
    preview?.slip,
    preview?.loss,
    win?.peak,
    win?.time,
    win?.impulse,
    win?.left,
    win?.right,
    win?.margin,
    c.testInsertion,
    c.testSide,
    s.slack * 1000,
    s.liftFlow,
    s.act.h,
    s.underForce,
    s.underMoment,
    +s.tiltStall,
    mastExtension(s),
    s.stageProgress,
    +s.transferring,
    s.mastHits,
    s.floorHits,
    s.wheels[driveIndex(s)].brakeMode,
    s.cfg.deadman,
    s.wheels[driveIndex(s)].brakeTorque,
    s.deadmanTime,
    +s.powerLoss,
    s.netKg,
    s.pack.charge,
    s.pack.health,
    s.pack.volts,
    s.pack.ocv,
    s.pack.drop,
    s.pack.amps,
    s.pack.watts / 1000,
    s.pack.usedWh,
    +s.pack.limited,
    s.jaws ? (s.jaws.right - s.jaws.left) * 1000 : undefined,
    s.jaws?.mode,
    s.stackKg,
    s.netN,
    s.jaws && s.load ? s.gripExternal : undefined,
    s.gripTakeup ? s.gripStroke * 1000 : undefined,
    s.gripTakeup ? s.gripPressure : undefined,
  ]
}
// Append surface and dual-drive channels in live logs. Retain the original
// 169-channel sample for the solver regression suite and older analyses.
const wheelSuffixes = ['FL', 'FR', 'RR', 'RL']
const surfaceColumns = ['truck','snow_enabled',
  ...wheelSuffixes.flatMap(k=>['wet_pct','mu','surface'].map(name=>k+'_'+name)),
  'second_drive_Nm','second_brake_mode','second_brake_Nm']
const shippingColumns=['salt_pallet_kg','salt_bag_g','salt_wrap_kg','unit_gross_kg','shipment_gross_kg',
  'pallets_in_trailer','pallets_in_transit','pallets_received','received_salt_kg','received_gross_kg','active_lot',
  'suspension_enabled','dock_joints_enabled','trailer_set_mm','trailer_door_mm','trailer_nose_mm',
  'trailer_pitch_deg','trailer_truck_N','trailer_cargo_N',
  'mixed_shipment_gross_kg','mixed_pallets_in_trailer','mixed_pallets_in_transit','mixed_pallets_received',
  'mixed_received_gross_kg','mixed_active_lot','mixed_trailer_door_mm','mixed_trailer_nose_mm',
  'mixed_trailer_pitch_deg','mixed_trailer_truck_N','mixed_trailer_cargo_N',
  'chep_pallets_in_trailer','chep_pallets_in_transit','chep_pallets_received','chep_received_kg','chep_active_id',
  ...['07','09'].flatMap(id=>['pallets','gross_kg'].map(k=>'dock_'+id+'_'+k)),
  ...['07','09','11'].flatMap(id=>['door_mm','nose_mm','pitch_deg','truck_N','cargo_N'].map(k=>'dock_'+id+'_'+k))]
const engineeringColumns = ['physics_tps','usb_input','mast_right_mm','mast_aft_mm','baseleg_left_N',
  'baseleg_right_N','baseleg_strikes','last_baseleg_impact_mps','valve_rise_ms','valve_priming',
  ...['left','right'].flatMap(side=>['right_N','up_N','aft_N','right_mm','up_mm','aft_mm']
    .map(field=>side+'_fork_contact_'+field)),
  ...['left','right'].flatMap(side=>['trial_MPa','peak_trial_MPa','heel_H_MPa','trial_at_mm',
    'set_right_mm','set_down_mm','set_aft_mm','yielding','strain_limited']
    .map(field=>side+'_fork_'+field)),
  ...['left','right'].flatMap(side=>['damage_pct','fatigue_pct','crack_depth_pct','damage_at_mm','broken',
    'crack_depth_mm','K_MPa_sqrt_m','Kc_MPa_sqrt_m','crack_face','crack_cause','break_mode','crack_at_break_mm']
    .map(field=>side+'_fork_'+field))]
const tractionColumns = ['traction_state','traction_limit_pct','motor_est_A','motor_load_est_N',
  'encoder_error_mps','excess_accel_mps2','motor_iq_est_A']
export function runSample(s, u, preview, win) {
  const row = sample(s, u, preview, win)
  row.push(s.spec.name, +s.cfg.snow)
  for (const w of s.wheels)
    row.push(w.wet * 100, w.mu, w.normal < 1 ? 'air' : w.onSnow ? 'snow' : w.onPlate ? 'steel' : 'concrete')
  const right = s.dock && s.wheels[1]
  if (right) row.push(right.driveForce * right.radius,right.brakeMode,right.brakeTorque)
  else row.push(undefined,undefined,undefined)
  {
    const m=manifest(s.cfg), r=receipt(s), bed=s.dockBed
    row.push(m.pallet,m.bagG,m.wrap,m.gross,m.total,r.inside,r.moving,r.received,r.net,r.gross,r.active||undefined)
    // Pitch is positive when the door is above the nose (rising toward +X).
    row.push(+(s.cfg.suspension!==false),+(s.cfg.dockJoints!==false),s.cfg.trailerHeight??0,
      bed.y*1000,bed.frontY*1000,Math.atan(bed.slope)/DEG,bed.truckN,bed.cargoN)
    const mixed=receipt(s,mixedVan), b=s.mixedBed
    row.push(mixedKg,mixed.inside,mixed.moving,mixed.received,mixed.gross,mixed.active||undefined,
      b.y*1000,b.frontY*1000,Math.atan(b.slope)/DEG,b.truckN,b.cargoN)
    const wood=receipt(s,chepVan)
    row.push(wood.inside,wood.moving,wood.received,wood.gross,wood.active||undefined)
    for(const bay of [empty7,empty9]){
      const freight=aboard(s,bay)
      row.push(freight.count,freight.total)
    }
    for(const d of [s.empty7Bed,s.empty9Bed,s.chepBed])
      row.push(d.y*1000,d.frontY*1000,Math.atan(d.slope)/DEG,d.truckN,d.cargoN)
  }
  row.push(Math.round(1/DT),+!!u.usb,1000*s.mastDX,1000*s.mastDZ,s.legLeftN,
    s.legRightN,s.legHitCount,s.legImpactSpeed,1000*s.spool,s.priming)
  for (const b of [s.flex.left,s.flex.right]){
    row.push(b.contactFx||0,b.contactFy||0,b.contactFz||0)
    if(b.plastic?.fracture?.broken)row.push(undefined,undefined,undefined)
    else row.push(1000*(b.contactX?.at(-1)||0),1000*(b.contactY?.at(-1)||0),1000*(b.contactZ?.at(-1)||0))
  }
  for(const b of [s.flex.left,s.flex.right]){
    const p=b.plastic
    if(p?.fracture?.broken)row.push(undefined,p.peak*p.yieldMPa,undefined,undefined,
      undefined,undefined,undefined,0,+p.limited)
    else if(p)row.push(p.util*p.yieldMPa,p.peak*p.yieldMPa,p.heelMPa,p.location*1000,
      p.tipX*1000,p.tipY*1000,p.tipZ*1000,+p.flowing,+p.limited)
    else row.push(0,0,0,0,0,0,0,0,0)
  }
  // Append after both plasticity blocks to preserve existing column indices.
  // Initiation and separation may have different mechanisms.
  for(const b of [s.flex.left,s.flex.right]){
    const f=b.plastic?.fracture
    row.push(100*(f?.damage||0),100*(f?.fatigue||0),100*(f?.crack||0),
      1000*(f?.at||0),+!!f?.broken,f?.depthMM||0,f?.intensity||0,f?.critical||0,
      f?.crack ? f.face : '',f?.cause||'',f?.mode||'',f?.criticalDepthMM||0)
  }
  if(s.picker)row.push(s.h+.114,s.gateFraction,+s.tethered,+s.palletGripped,s.load?.cases?.length??(s.cfg.spawn==='order'?s.stock.find(b=>b.p.uid==='order-5500')?.p.cases.length??0:0),s.gripN,s.dragN,s.entryN,s.releaseTravel)
  if (!s.picker && !s.dock) {
    const w = s.wheels[driveIndex(s)]
    row.push(w.tractionState ?? 'normal', 100 * (w.tractionScale ?? 1),
      reachPhaseAmps(w), w.roadForce, w.encoderError, w.excessAccel, reachMotorAmps(w.driveForce))
  } else for (const _ of tractionColumns) row.push(undefined)
  return row
}
export function csv(data) {
  const live = data[0]?.length > columns.length
  const picker=live&&data[0][columns.length]==='5500-OPC30TT'
  const labels = picker ? columns.map(k=>k.replace('idler_RR','unused_RR').replace('drive_RL','drive_centre').replace('idler_steer_deg','unused_steer_deg')) : live && data[0][columns.length] === '4250-C40TT'
    ? columns.map(k=>k.replace('idler_RR','steer_RR').replace('drive_RL','steer_RL')
      .replace('drive_steer_deg','rear_left_steer_deg').replace('idler_steer_deg','rear_right_steer_deg'))
    : columns
  return (
    [
      (live ? labels.concat(surfaceColumns, shippingColumns,engineeringColumns,picker?['platform_m','gate_fraction','tethered','stringer_gripped','order_cases','runner_capacity_N','runner_pull_N','runner_entry_limit_N','pedal_fraction']:[],tractionColumns) : labels).join(','),
      ...data.map((row) => row.map((v) => (typeof v === 'number' ? +v.toFixed(6) : (v ?? ''))).join(',')),
    ].join('\r\n') + '\r\n'
  )
}
export function save(data, cfg) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv(data)], { type: 'text/csv;charset=utf-8;' }))
  a.download =
    'ReachLab-3.0.3-' + Math.round(1/DT) + 'TPS-' +
    cfg.spawn +
    '-' +
    (cfg.spawn==='trailer' ? manifest(cfg).total : cfg.mass) +
    'kg-' +
    Math.round(cfg.height * 1000) +
    'mm-' +
    Date.now() +
    '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2500)
}
