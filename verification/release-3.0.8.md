# ReachLab 3.0.8 checks

[Compare the steering curves offline](steering-3.0.8.html)

## Try it

In Hold mode on the Reach or Order Picker, start straight and press A for a quarter second. Try it at rest and at 6 km/h. A brief tap still makes a small adjustment. A longer press builds steering speed more quickly at low travel speed.

Next steer back from 10°. Release at the catch to stay straight, or hold through it to turn the other way. The wheel slows over the last 6° and pauses at exactly zero. Direct wheel input and the Dockstocker keep their own steering behaviour.

## Fresh turn from zero

The table shows axle angles at 250 ms into a held key. The steering solver ran with constant ground speed and drive RPM set to the corresponding rolling speed. The first 100 ms remain at 8% of each truck's normal rate. The rate rises linearly after that.

| Ground speed | Key-down to full rate | Reach at 250 ms | Order Picker at 250 ms |
| --- | ---: | ---: | ---: |
| 0 km/h | 300 ms | 6.58° | 6.58° |
| 3 km/h | 339 ms | 5.45° | 4.87° |
| 6 km/h | 425 ms | 3.88° | 2.89° |
| 10 km/h | 531 ms | 2.70° | 1.76° |

The ramp timing uses the same ground speed for both trucks. The Reach sets its maximum rate from ground speed. The Order Picker sets its maximum from the rolling average of absolute drive RPM. As speed changes, each tick advances a fraction of the rise based on current speed. The wheel does not jump to a new point on the curve.

## Return from 10° at 6 km/h

| Measurement | Reach 3.0.7 | Reach 3.0.8 | Order Picker 3.0.7 | Order Picker 3.0.8 |
| --- | ---: | ---: | ---: | ---: |
| Last 5° approaching straight | 286 ms | 113 ms | 383 ms | 150 ms |
| Straight to 50% of the normal rate | 261 ms | 115 ms | 318 ms | 115 ms |
| Straight to 90% of the normal rate | 326 ms | 155 ms | 383 ms | 155 ms |
| Straight to 5° on the other side | 309 ms | 182 ms | 386 ms | 205 ms |

At 6 km/h, a held reversal pauses at zero for 50 ms and reaches the normal turning rate another 130 ms later. A reversal from full lock now spends longer within the first degree past straight. This gives the driver a chance to release the key at zero. The faster approach and pickup reduce overall lock-to-lock time.

## Reproduce the checks

Run `node --test test/steeringKeys.test.js test/steeringRate.test.js test/unwind.test.js` to check the curves, precise taps, different travel speeds, release and reversal, and agreement with the stability forecast.

Run `node qa/steering-sweep.mjs` for moving full-lock reversals at 240 ticks per second. It holds 40% travel input, changes steering direction after three seconds, and tests both directions of travel and steering. The loaded Reach (1,361 kg) went from lock to lock in 2.371–2.379 s near 4.82 km/h. The empty Order Picker took 2.733 s near 4.15 km/h. Allow one tick (about 4 ms) for sampling the pause and the rate thresholds.

The player, three illustrated guides, npm manifests and exports identify this build as 3.0.8.

## Blades and Stress

Start each truck with 1,361 kg on standard forks. Press **5**. The pallet is visible and the control reads **Hide pallet**. Press **R** to turn on stress. The two blade colours run from heel to tip. The Reach and Dockstocker also show two independent bar fields from left to right. Hide and restore the pallet while watching the force and bending readings. Switch Stress off to restore the steel finish.

The following samples come from one offline desktop run per truck at 240 ticks per second. Small differences in timing and the averaging window affect the readings.

| Truck | Left / right peak | Larger root moment | Upper / lower bar peak |
| --- | ---: | ---: | ---: |
| Reach 7500 | 126 / 126 MPa | 4.15 kN·m | 97 / 57 MPa |
| Dockstocker 4250 | 168 / 168 MPa | 4.14 kN·m | 194 / 140 MPa |
| Order Picker 5500 | 167 / 167 MPa | 4.13 kN·m | No carriage bars |

Run `node --test test/bladeStress.test.js test/bladeColours.test.js` for separate fork loads, opposing contacts, release, fracture, tip support on an empty pallet and restoration of mesh colours. The tests exercise the simulation and mesh buffers without a browser.

On the Reach, try the two-tip test with a 3,200 kg pallet and a 60-tick moving average. As the truck takes part of the weight, the amber arrows should stay visible even when both load centres reach 1,067 mm. With 6.89 kN on the left tip and 7.16 kN on the right, the model predicts about 228 and 237 MPa respectively, including blade weight. The larger heel moment is 7.79 kN·m. The same tip loads at zero tilt give shank peaks near 234 and 243 MPa. Check that the shank colours change with height and press **R** to restore the red paint.

Pin the midpoint of either **Vertical shanks** band to compare the left and right estimates at 253 mm above the heel. On a touch screen the pinned reading also appears in the panel header. At 1,361 kg with the pallet centred, the 7500 displayed about 132 MPa per shank and the 4250 about 131 MPa. The 5500 has no shank bands. Run `node --test test/shankStress.test.js` for equilibrium, upward support, tilt, separation and tip-load checks.

The optional Chromium test in `test/strain-study/ui.mjs` lowers the bare tips of the Order Picker onto a 3,200 kg pallet. At 0.75 s, the two reaction arrows point up and the estimated stresses are about 117 MPa per blade. The larger root moment is about 2.89 kN·m. The cargo reading remains zero because the truck carries no pallet. The test compares the displayed forces with the simulation’s individual contact resultants. These are simulated values for a particular position and contact time.
