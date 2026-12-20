// The 4250 has its own power unit, rear turntable and tilting triplex.
// Only the tine mesh, attachments and live input state are shared.
import * as T from 'three'
import { group } from './art.js'
import { dockPivot } from './inertia.js'
import { dockCab } from './dockCab.js'
import { dockGear } from './dockGear.js'
import { dockBody } from './dockBody.js'
import { dockMast } from './dockMast.js'
import { dockTilt } from './dockTilt.js'
import { dockCarriage } from './dockCarriage.js'

export class Dockstocker {
  constructor(s) {
    const g=this.body=new T.Group()
    g.name='4250 • stand-up counterbalance'
    this.shell=dockBody(g,s)
    this.cab=dockCab(g,s)
    this.gear=dockGear(g,s)
    this.pivot=group(g,...dockPivot.toArray())
    this.pivot.name='Triplex tilt axis'
    const rails=this.rails=group(this.pivot,-dockPivot.x,-dockPivot.y,-dockPivot.z)
    rails.name='Mast frame'
    this.lift=dockMast(rails,s)
    this.carrier=dockCarriage(rails,s)
    this.tilt=dockTilt(g,rails)
    this.rest=this.carrier.rest
    this.panels=[]
    this.shell.traverse(o=>{if(o.userData.servicePanel) this.panels.push(o)})
  }
  update(s,extension,tilt){
    this.pivot.quaternion.copy(tilt)
    this.lift.update(s,extension)
    this.carrier.update(s)
    this.gear.update(s)
    this.tilt.update(tilt)
  }
}
