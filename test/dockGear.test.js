import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Group, Matrix4, Vector3 } from 'three'
import { dockGear } from '../src/dockGear.js'
import { def, dockTruck } from '../src/spec.js'
import { buildWheels, swivel } from '../src/wheels.js'

function fixture() {
  const cfg = {...def, truck: '4250'}
  const s = {cfg, wheels: buildWheels(cfg), spec: dockTruck, steer: 0}
  const parent = new Group()
  return {s, parent, ...dockGear(parent, s)}
}
const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a-b) < tol, a + ' vs ' + b)

test('4250 wheel bands match solver diameters, widths and local axle heights', () => {
  const {s, parent, wheels, rear, front} = fixture()
  parent.updateMatrixWorld(true)
  assert.equal(rear.parent, parent)
  assert.equal(front.parent, parent)
  for (const [i, {tyre}] of wheels.entries()) {
    const {width, radius} = s.wheels[i]
    const box = new Box3().setFromObject(tyre, true)
    const size = box.getSize(new Vector3())
    near(size.x, width)
    near(size.y, 2*radius)
    near(size.z, 2*radius)
    near(box.min.y, 0)
  }
  const aperture = new Box3().setFromObject(rear, true)
  assert.ok(aperture.max.y <= .26000001)
  assert.ok(aperture.max.x <= .187 && aperture.min.x >= -.187)
  assert.ok(aperture.min.z >= -.322 && aperture.max.z <= .187)
})

test('4250 contacts and overhung tyre crowns track the common swivel at both locks', () => {
  const {parent, update, s, wheels, steer} = fixture()
  // Cylinder bounds include the full corner even where the moulding curves
  // away. Check the bottom edge of each step in the hollow mounting race.
  for (const [y, bore] of [[221,160],[237,149],[243,148],[246,146],[249,144],[253,143]]) {
    const radius = s.wheels[2].radius * 1000
    const outside = 1000 * (s.spec.rear + s.wheels[2].width/2)
    const swept = Math.sqrt(outside**2 + radius**2 - (y-radius)**2)
    assert.ok(swept < bore, 'race at ' + y + ' mm')
  }
  const centre = new Vector3()
  for (let i = -200; i <= 200; i++) {
    s.steer = s.spec.steerLimit * i / 200
    swivel(s)
    for (const [j,w] of s.wheels.entries()) {
      w.steer = j < 2 ? 0 : s.steer
      w.spin = (j-1.5)*i*.03
      w.wet = (j + i + 200) % 4 / 3
    }
    update(s)
    parent.updateMatrixWorld(true)
    near(steer.rotation.y, s.steer)
    for (const [j,w] of s.wheels.entries()) {
      const {roll, rubber} = wheels[j]
      centre.setFromMatrixPosition(roll.matrixWorld)
      near(centre.x,w.x)
      near(centre.z,w.z)
      near(centre.y,w.radius)
      near(roll.rotation.x, -w.spin)
      near(rubber.roughness, .89-.63*w.wet)
    }
  }
})

test('4250 steering chain stays on both anchors and clears motor posts at 2,001 steering angles', () => {
  const {s, rear, update} = fixture()
  const links = [rear.getObjectByName('Inner steering links'), rear.getObjectByName('Outer steering links')]
  const motor = rear.getObjectByName('Hydraulic steering pinion')
  const n = links[0].count + links[1].count
  assert.equal(n,116)
  const pitch=9.525, R=pitch/(2*Math.sin(Math.PI/112))
  const p=new Vector3(), end=new Vector3(), m=new Matrix4(), axis=new Vector3(0,1,0)
  let maxError=0, minPost=Infinity
  for (let j = -1000; j <= 1000; j++) {
    s.steer = j/1000 * s.spec.steerLimit
    update(s)
    near(motor.rotation.y, s.steer*112/20)
    const pin = side => p.set(0,229,R).applyAxisAngle(axis, s.steer + side*10*Math.PI/112)
    end.copy(pin(1))
    for (let i = 0; i < n; i++) {
      links[i%2].getMatrixAt(i>>1,m)
      p.setFromMatrixPosition(m)
      maxError = Math.max(maxError, end.distanceTo(p))
      // Include half a pitch and the largest plate overhang in the bound.
      const dx = Math.abs(p.x)-85, dz = p.z-motor.position.z
      minPost=Math.min(minPost,dx*dx+(dz-20)**2,dx*dx+(dz+33)**2)
      end.set(pitch,0,0).applyMatrix4(m)
    }
    maxError = Math.max(maxError,end.distanceTo(pin(-1)))
  }
  // Polygonal transition to the 20-tooth sprocket is approximated over
  // one link at each tangent. Individual steel link lengths stay fixed.
  assert.ok(maxError < .01, 'worst centre mismatch ' + maxError + ' mm')
  assert.ok(Math.sqrt(minPost) > 10 + pitch/2 + 3.9)
})
