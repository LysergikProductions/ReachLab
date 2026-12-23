import {activeStress,stressColour} from './strain.js'
import { PickerCab } from './pickerCab.js'
import { PickerChassis } from './pickerChassis.js'
import { BatteryLeads } from './batteryLeads.js'
import { floorHeight } from './dockSurface.js'
import { powerUnit } from './coachwork.js'
import { baselegs } from './baselegs.js'
import { rearGear } from './rearGear.js'
import { mastExtension } from './mast.js'
import { mastDetail, Deck } from './cab.js'
import { Dockstocker } from './dockstocker.js'
import { forkFinish, reachAssembly } from './reachAssembly.js'
import { bakeTrim } from './trim.js'
import {
  group,
  box,
  roundBox,
  cyl,
  sign,
  radial,
  batch,
  releaseBatch,
  decal,
  pi,
  V,
} from './art.js'
import { truck as t, DEG } from './spec.js'
import { makeGripper } from './gripper.js'
import { cargo, updateTankArt } from './depot.js'
import { face, forkRot } from './inertia.js'
import { forkMeshes, inspectionPallet } from './forkmesh.js'
import { pocketBase } from './flex.js'
const red = 0xd5182c,
  lred = 0xf92536,
  ruby = 0xa50a1e,
  black = 0x191f26,
  charcoal = 0x313943,
  dark = 0x12181e,
  steel = 0x626d76,
  chrome = 0xc5ced3,
  beige = 0xb49161,
  amber = 0xffab11
// Side-by-side guide sections keep a clear central throat for the
// through-folding arms, the rear drive clevis and the roller channels.
function mast(g, j) {
  mastDetail(g, j)
  const x = [0.365, 0.302, 0.246][j], z = -0.745
  const w = [0.056, 0.052, 0.048][j], h = t.collapsed
  for (const i of [-1,1]) {
    if (j === 1) box(g, black, i * 0.278, h * 0.5 + 0.033, z, 0.006, h - 0.076, 0.086)
    else box(g, black, i * x, h * 0.5 + 0.033, z, w - 0.024, h - 0.076, 0.086)
    for (const k of [-1,1]) {
      box(g, charcoal, i * x, h * 0.5 + 0.033, z + k * 0.045, w, h - 0.076, 0.012)
      box(g, 0x89959e, i * (x - w/2 + 0.007), h * 0.5 + 0.033, z + k * 0.052, 0.011, h - 0.084, 0.002, 'metal')
    }
    if (!j) {
      // Wide rolled web, wear seam, cable clips and document pocket.
      roundBox(g,0x25292d,i*.394,1.689,z,.017,3.233,.135,.005,'metal')
      box(g,0x34383c,i*.403,1.697,z-.061,.004,3.182,.008,'metal')
      box(g,0x161b1f,i*.403,1.697,z+.058,.004,3.182,.011,'metal')
      for(const y of [0.314, 1.108, 2.732, 3.215]){
        cyl(g,0x13171c,i*.404,y,z,.015,.003,'x')
        cyl(g,0x565b5f,i*.406,y,z,.010,.003,'x','metal')
      }
      if(i<0) {
        roundBox(g,0x11161a,-.418,1.462,z,.037,.287,.138,.006)
        box(g,0xe2ded5,-.421,1.614,z,.013,.036,.121)
        roundBox(g,0x24292e,-.437,1.444,z,.013,.245,.136,.005)
        decal(g,sign('7500', '#25292c', '#efede3', 2.6, '900'),-.444,1.528,z,.105,.039,-pi/2)
        decal(g,sign('OPERATOR', null, '#eeeede', 5, '700'),-.444,1.489,z,.113,.023,-pi/2)
      }
      for (let k = 0; k < 3; k++) cyl(g, steel, i * 0.388, 0.469 + k * 0.197, z, 0.016, 0.019, 'x')
      cyl(g, black, i * 0.307, 1.47, -0.745, 0.023, 2.63)
    }
    if (j === 1) {
      cyl(g, chrome, i * 0.307, 1.654, -0.745, 0.015, 3.106, 'y', 'metal')
      box(g, black, i * 0.304, 3.2, -0.731, 0.044, 0.046, 0.065)
    }
  }
  // Staggered crown ties. Higher stages always move away from the
  // lower crown, including at the free-lift hand-off.
  box(g, j === 2 ? charcoal : black, 0, h - 0.207 + j * 0.082,
    -0.696, 2 * x + w, 0.075, 0.035)
  box(g, charcoal, 0, 0.124 + j * 0.076, -0.73, 2 * x, 0.068, 0.032)
  bakeTrim(g)
}
export class Vehicle {
  constructor(scene) {
    const root = (this.g = group(scene)),
      g = (this.reachTruck = group(root)),
      main = group(g)
    root.name='ReachWorks 7500-R45TT'
    g.name='7500 • traction and mast'
    powerUnit(main)
    bakeTrim(main)
    batch(main)
    this.leads = new BatteryLeads(root)
    this.deck = new Deck(root)
    this.mast = group(g, 0, 0, -0.745)
    const rails = group(this.mast, 0, 0, 0.745)
    mast(group(rails), 0)
    this.mid = group(rails)
    mast(this.mid, 1)
    this.top = group(rails)
    mast(this.top, 2)
    this.newRear = rearGear(g)
    this.newLegs = baselegs(g)
    this.head = group(root)
    this.bend = forkMeshes(this.head)
    this.finish = forkFinish(this.head.children.slice())
    this.linkage = reachAssembly(g, this.head)
    this.reachGuard = this.linkage.guard
    this.head.name='Fork heel frame and attachments'
    this.head.children.slice(0,2).forEach((p,i)=>p.name=(i===0?'Left':'Right')+' forged tine')
    this.deck.root.name='Operator console and controls'
    this.load = group(this.head)
    this.gripper = makeGripper(this.head)
    this.inspection = inspectionPallet(this.head)
    this.shadow = decal(scene, radial(), 0, 0.008, 0, 2.05, 2.92, 0, -pi / 2)
    this.pshadow = decal(scene, radial(), 0, 0.009, 0, 1.96, 2.08, 0, -pi / 2)
    this.pshadow.material.opacity = 0.37
  }
  updateReach(s, extension) {
    this.mid.position.y = extension * 0.5
    this.top.position.y = extension
    // A small common rotation keeps all three telescopic sections in
    // register. Deflection is specified at the carriage by the solver.
    const arm = Math.max(0.8, s.h + 0.37)
    this.mast.rotation.set(Math.atan2(s.mastDZ || 0, arm), 0, -Math.atan2(s.mastDX || 0, arm))
    this.linkage.update(s)
    this.newRear(s)
    this.newLegs(s)
  }
  update(s, gauges = s, parked=false) {
    const dock = s.cfg.truck === '4250'
    if (s.picker !== this.activePicker || dock !== this.activeDock) {
      if(s.picker){
        this.pickerBody??=new PickerChassis(this.g)
        this.pickerCab??=new PickerCab(this.head)
      }
      if(this.pickerBody){
        this.pickerBody.root.visible=!!s.picker
        this.pickerCab.root.visible=!!s.picker
      }
      this.deck.root.visible=this.reachTruck.visible=this.reachGuard.visible=!s.picker
      this.activePicker=s.picker
      // Cache both chassis. Detach the idle one from the scene graph so
      // only the active model participates in world updates and shadows.
      if (dock) this.dock ??= new Dockstocker(s)
      if (this.dock) {
        this.g.remove(dock ? this.reachTruck : this.dock.body)
        this.head.remove(dock ? this.reachGuard : this.dock.rest)
        this.g.add(dock ? this.dock.body : this.reachTruck)
        this.head.add(dock ? this.dock.rest : this.reachGuard)
      }
      this.g.name='ReachWorks '+s.spec.name
      this.activeDock = dock
    }
    this.leads.update(s)
    if(!s.picker)this.deck.update(s, gauges)
    this.g.position.copy(s.o)
    this.g.quaternion.copy(s.q)
    this.head.position.copy(face(s))
    this.head.quaternion.copy(forkRot(s))
    const extension = mastExtension(s)
    if(s.picker){
      this.pickerBody.update(s,extension,parked)
      this.pickerCab.update(s,gauges)
    }
    else if (dock) this.dock.update(s, extension, this.head.quaternion)
    else this.updateReach(s, extension)
    this.bend(s.flex,s.picker?activeStress(s):undefined,stressColour)
    this.finish(dock)
    this.gripper(s)
    // The order solver may replace the record to update mass and inertia.
    // The same deck stays on the forks while its cartons change.
    const sameDeck = this.cases && s.load?.cases && s.load.uid === this.p.uid &&
      s.load.runnerWidth === this.p.runnerWidth
    if (s.load !== this.p && !sameDeck) {
      this.cases = null
      releaseBatch(this.load)
      if (s.load) {
        this.cases = cargo(this.load, { ...s.load, x: 0, y: 0, z: 0, yaw: 0 }, true).cases
        batch(this.load)
      }
    }
    this.p = s.load
    if (s.load) {
      this.cases?.update(s.load.cases)
      if (s.load.kind === 'ibc') updateTankArt(this.load, s.load)
      this.load.quaternion.copy(s.flex.deck)
      this.load.position.copy(pocketBase(s.flex))
      this.inspection.quaternion.copy(this.load.quaternion)
      this.inspection.position.copy(this.load.position)
    }
    const blob = (m, p, o) => {
      m.position.set(p.x, floorHeight(s, p.x, p.z) + 0.009, p.z)
      m.rotation.y = s.yaw()
      m.material.opacity = o
    }
    blob(this.shadow, s.world(new V(0, 0, s.picker ? -.80 : dock ? -0.672 : -0.48)), s.tip ? 0 : 0.76)
    blob(
      this.pshadow,
      s.load ? s.world(this.load.position.clone().applyQuaternion(this.head.quaternion).add(face(s))) : s.o,
      !s.tip && s.load?.mass ? Math.max(0, 0.62 - s.h * 0.29) : 0,
    )
  }
}
