# ReachLab 3.0.2 checks

## Receiving doors

![Closed door 03 and raised door 02 seen from the apron](doors-3.0.2.jpg)

Docks 01–11 use the same shutter, window, hardware, signal heads, controls and teal number plate. The five trailer doors are raised and the six others are closed. Door 12 keeps the compactor. The plates use two digits, with the white rack location labels above. The doors retain their initial positions during a run.

The [geometry tests](../test/trailerArt.test.js) cast rays into both yellow lift covers and all four lenses at each door. They check the positions of the number plates, the ten trailer side walls, the light clearances and the gap between each header and the building. The aperture, rack collision geometry and trailer bed motion are unchanged.

The original header and warehouse wall shared a plane. The fascia now projects 40 mm from the wall, clearing the corrugations. The second inward face behind each trailer liner was only 0.95 mm away. Each wall now presents one interior face. The shutter uses one filtered finish for seams and shallow ribs. Chromium checks included moving views down the dock, inside the trailer, along the roof and past the number plates with 16-bit and 24-bit depth buffers. These checks used software WebGL.

## Rack contact at Dock 07

The [bar contact test](../test/barContact.test.js) reproduces an asymmetric rack load on the 4250. It starts with the blades already separated at 1,050 mm and 5.56 mm from the heels, an empty carriage at 2.95 m and 5° tilt. At 240 physics steps per second it lifts for 288 steps and waits 205. The left blade meets the rack, two wheels lose floor contact and the carriage reaches 3.197 m. This is a reconstruction of the pose, independent of the preceding fracture sequence.

| Observation | Pressed into rack | After 0.25 s lowering | Clear and settled |
| --- | ---: | ---: | ---: |
| Left fork resultant | 30.57 kN | 10.08 kN | 0.00 kN |
| Right fork resultant | 0.00 kN | 0.00 kN | 0.00 kN |
| Cargo scale | 0 N | 0 N | 0 N |
| Upper bar elastic peak | 911 MPa | 291 MPa | 9 MPa |
| Lower bar elastic peak | 725 MPa | 205 MPa | 5 MPa |
| Wheels off floor | 2 | 2 | 0 |

In 3.0.1 the blade read 30.57 kN but both fork readings in the stress panel were zero. The bar estimate received only pallet pressure and steel weight. The revised calculation includes the solved contact forces and the signed moment about the heel. The initial force contains 30.38 kN downward, 3.40 kN towards the heel and 0.40 kN sideways. The pitch moment magnitude is 31.06 kN·m. The test independently sums the impulses and lever arms in world space and checks the moment at the tilt trunnions. A separate test applies a force couple with zero resultant to each truck model.

The 4250 and 7500 readings tracked blade contact and returned to zero at 60, 120 and 240 steps per second. The peak depends on the physics rate in this severe contact case. The table applies only to the 240 Hz reconstruction. The field extrapolates a fixed-contact elastic solution beyond its 300 MPa colour scale. The lateral component contributes to the resultant only. These readings cannot predict bar failure or rate equipment.

## Repeating the checks

After installing dependencies with `npm ci`, run `node --test test/barContact.test.js test/trailerArt.test.js` for the focused checks. Run `npm test` for the complete suite and `npm run build` to produce the standalone HTML. In the simulator, choose **4250 → Push test → Empty**, start the run, press **5** and **R**, then hold **Shift + W**. Both fork readings should respond when the bare tips meet the pallet face. Backing away should release them.
