# ReachLab 2.9.6 verification

All 749 tests in the [automated suite](tests-2.9.6.log) passed. A [second run of 44 tests](controls-2.9.6.log) covered the cab, thumb lever, jaw geometry, pickup, floor contact and Dockstocker steering bands.

## 5500 clamp

Open **6 → Clamp → Under covers** on the 5500 to compare the live mechanism [at rest](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-under-covers.jpg), [partway through release](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-part-way.jpg) and [fully open](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-retracted.jpg). The cover switch only changes what gets drawn.

- [Profile tests](../test/pickerJaw.test.js) exercise all 96 whole-millimetre setup widths from 32 through 127 mm. They compare the contact solution with independently sampled crest positions at three approach angles and check spring extension and bar length through 101 pedal positions.
- [Cab geometry](../test/pickerCab.test.js) checks the position of each pivot, actual mesh clearance through the steel guides, the tread, and the spring return. [Thumb lever checks](../test/pickerThumb.test.js) probe the dish and bore at all three levels of detail, compare the shared lift motion and verify that the original paddle remains intact.
- [Pickup](../test/pickerCapture.test.js) and [drag](../test/pickerDrag.test.js) include narrow and wide runners, offset insertion, wheelspin and overload slip. The slip check measures travel relative to the initial seating position because the tangent moves with the tooth profile.

The [floor sequence](../qa/picker-drag.mjs) used a 29 kg bare pallet with a 110 mm centre runner on the default floor. The insertion input lasted 0.43 seconds so braking began before the sill reached the wood. [Measurements](runner-force-2.9.6.log) include the braking interval.

| Physics steps per second | Travel from pushing | Extra travel with pedal held during insertion | Gap held open | Gap after pedal return | Gap after unloading and withdrawal |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 492 mm | <1 mm | 140 mm | 110 mm | 24 mm |
| 120 | 491 mm | <1 mm | 140 mm | 110 mm | 24 mm |
| 240 | 491 mm | <1 mm | 140 mm | 110 mm | 24 mm |

The [reference notes](../PICKER-CHASSIS.md#pallet-clamp) identify which dimensions and behaviours are inferred. These tests check the simulation against its geometry and settings. They cannot establish the grip force or timing of a physical truck.

## 4250 steering speed limits

The [boundary tests](../test/dockSpeed.test.js) cover steering left and right, forward and reverse drive, the 1.5-second transitions and user-defined limits. The [72 driving runs](https://github.com/LysergikProductions/ReachLab/blob/01cf4ae9e10f4f9bdc38ee0f68a3345a2bd2aba4/verification/4250-ground-speed.log) use 60, 120 and 240 steps per second with a low, unloaded carriage. The steering cap is 12.875 km/h below 15°, 8 km/h from 15° to below 45° and 4 km/h at 45° or more. After settling, the largest observed difference between the requested cap and simulated ground speed was 0.088 km/h.

## Standalone browser checks

- [Pedal and clamp](picker-pedal-2.9.6.log) shows the pedal at 71% of full travel 25 ms after L was released. The jaws had already moved from 140 to 122 mm. It also checks the cover switch, empty-pallet push, clean entry with L held, grip after release and truck-first drag.
- [Desktop](picker-browser-2.9.6.log) covers all 13 picker details, load handling, inspection, camera turns and changing trucks.
- [Emulated mobile](touch-drive-2.9.6.log) exercises simultaneous controls, the momentary pedal, touch cancellation, orientation changes and all three trucks. It uses Chromium software WebGL with the network disabled. Physical phone performance was not measured.

To repeat the checks after installing the dependencies, run these commands from the source root with Node, Python Playwright and Chromium available.

```sh
npm run build
node --test test/*.test.js
node qa/picker-drag.mjs
node qa/dock-ground-speed.mjs
python qa/picker-pedal.py
python qa/picker-browser.py
python qa/touch-drive.py
```

The SHA-256 of ReachLab.html is `1f631cdc535987932826c62ab3685a1144821419a6a09d1e25379df037577302`.
