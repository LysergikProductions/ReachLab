import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Euler, Group, Vector3 } from 'three'
import { BatteryLeads, plugHalf } from '../src/batteryLeads.js'
import { chargeSocket, polePitch, tailToJoint } from '../src/plugSpec.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
test('36 V connector body and coupled length match the 350-series envelope',()=>{
  const shell=new Box3().setFromObject(plugHalf(new Group()),true)
  close(-shell.min.z-.030,.1079) // exclude boot
  close(shell.max.y-shell.min.y,.0699)
  close(2*(tailToJoint-.030),.1826)
})
for(const dock of [false,true])test((dock?'4250':'7500')+' mates the pack with one plug at a time',()=>{
  const frame=new Group()
  frame.position.set(12,.02,14)
  frame.quaternion.setFromEuler(new Euler(.025,.471,-.034))
  const s={dock,world:p=>p.applyQuaternion(frame.quaternion).add(frame.position)}
  const harness=new BatteryLeads(frame)
  const find=name=>frame.getObjectByName(name+' plug')
  harness.update(s)
  const drive=find('Truck')
  assert.ok(!find('Charger'))
  close(drive.position.distanceTo(find('Battery').position),2*tailToJoint)

  s.chargingBay=0
  harness.update(s)
  const charger=find('Charger')
  close(charger.position.distanceTo(find('Battery').position),2*tailToJoint)
  assert.ok(find('Truck').position.y<charger.position.y-.2)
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
