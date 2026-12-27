import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Euler, Group, Raycaster, Vector3 } from 'three'
import { BatteryLeads, harnessRuns, plugHalf } from '../src/batteryLeads.js'
import { batteryOutlet, cableRadius, chargeSocket, joint, polePitch, tailToJoint } from '../src/plugSpec.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
test('36 V connector body and coupled length match the 350-series envelope',()=>{
  const shell=new Box3().setFromObject(plugHalf(new Group()),true)
  close(-shell.min.z-.030,.1079) // exclude boot
  close(shell.max.y-shell.min.y,.0699)
  close(2*(tailToJoint-.030),.1826)
})
test('Both grip mounting holes pass through the connector web',()=>{
  const half=plugHalf(new Group())
  half.updateMatrixWorld()
  const through=z=>new Raycaster(new Vector3(-.1,0,z),new Vector3(1,0,0)).intersectObject(half,true)
  for(const z of [-.042,-.082])assert.equal(through(z).length,0)
  assert.ok(through(-.062).length)
})
const models=[['7500',false,false],['4250',true,false],['5500',false,true]]
for(const [name,dock,picker] of models)test(name+' mates the pack with one plug at a time',()=>{
  const frame=new Group()
  frame.position.set(12,.02,14)
  frame.quaternion.setFromEuler(new Euler(.025,.471,-.034))
  const s={dock,picker,world:p=>p.applyQuaternion(frame.quaternion).add(frame.position)}
  const harness=new BatteryLeads(frame)
  const find=name=>frame.getObjectByName(name+' plug')
  harness.update(s)
  const drive=find('Truck')
  const pos=drive.position.clone(), rot=drive.quaternion.clone()
  assert.ok(!find('Charger'))
  if(!picker){
    const up=new Vector3(0,dock?-1:1,0)
    const axis=new Vector3(0,0,1)
    close(axis.clone().applyQuaternion(rot).dot(up),1)
    close(axis.applyQuaternion(find('Battery').quaternion).dot(up),-1)
    close(pos.clone().addScaledVector(up,-tailToJoint).distanceTo(joint(dock)),0)
  }
  close(drive.position.distanceTo(find('Battery').position),2*tailToJoint)

  s.chargingBay=0
  harness.update(s)
  const charger=find('Charger')
  close(charger.position.distanceTo(find('Battery').position),2*tailToJoint)
  if(picker)assert.ok(find('Truck').position.y<charger.position.y-.2)
  else{
    assert.equal(find('Truck'),drive)
    assert.ok(pos.equals(drive.position) && rot.equals(drive.quaternion))
    assert.ok(find('Battery').position.x>.58)
    harness.removable.visible=false
    assert.ok(drive.parent.visible && drive.parent!==harness.removable)
    harness.removable.visible=true
  }
  for(const sign of [-1,1]){
    const boot=charger.localToWorld(new Vector3(0,sign*polePitch/2,0))
    close(boot.distanceTo(chargeSocket(s,sign)),0)
  }
  s.pack={charge:100}
  harness.update(s)
  assert.equal(find('Charger'),charger)
  s.chargingBay=null
  harness.update(s)
  assert.equal(find('Truck'),drive)
  assert.ok(!find('Charger'))
})

for(const [name,dock,picker] of models)test(name+' jackets stay separate from gland to boot in both states',()=>{
  const frame=new Group(), leads=new BatteryLeads(frame)
  const traction=harnessRuns(dock,picker,false)
  const parked=harnessRuns(dock,picker,true)
  for(const runs of [traction,parked]){
    leads.update({dock,picker,chargingBay:runs===parked?0:null})
    const boot=(part,sign)=>frame.getObjectByName(part+' plug').localToWorld(new Vector3(0,sign*polePitch/2,0))
    const {supply,drive}=runs
    for(const [i,sign] of [-1,1].entries()){
      const inlet=batteryOutlet(dock,picker,sign)
      inlet.x+=.015*Math.sign(inlet.x)
      close(supply[i].getPoint(0).distanceTo(inlet),0)
      close(supply[i].getPoint(1).distanceTo(boot('Battery',sign)),0)
      assert.ok(Math.abs(supply[i].getLength()-traction.supply[i].getLength())<.003)
      if(picker){
        close(drive[i].getPoint(1).distanceTo(boot('Truck',sign)),0)
        assert.ok(Math.abs(drive[i].getLength()-traction.drive[i].getLength())<.003)
      }else assert.equal(drive.length,0)
    }
    const paths=[...supply,...drive].map(path=>path.getSpacedPoints(128))
    const bottom=Math.min(...paths.slice(0,2).flat().map(p=>p.y))-cableRadius
    if(name==='7500')assert.ok(bottom>.425 && bottom<(runs===traction ? .525:.575))
    else assert.ok(bottom>.630)
    // Sample different arc lengths to catch pinches around bends.
    for(let i=0;i<paths.length;i++)for(let j=i+1;j<paths.length;j++){
      let min=Infinity
      for(const a of paths[i])for(const b of paths[j])min=Math.min(min,a.distanceTo(b))
      assert.ok(min>2*cableRadius,'Overlapping jackets '+i+' and '+j)
    }
  }
})
