# ReachLab 2.9.7 verification

## 7500 coast from 6 km/h

The calibration target was an operator’s **5.6–6.1 seconds** with empty forks on Medium. Short and Long come from the operator’s recollection of the settings. Only Medium had a measured time.

The [28 straight-line runs](reach-coast-2.9.7.log) use the default floor, both travel directions and 60, 120 and 240 physics steps per second. The empty truck starts each coast within 0.001 km/h of 6 km/h. The time below ends when **Ground** first rounds to 0.0 km/h. The distance is from the simulator’s coast meter, which finishes slightly earlier at 0.09 km/h.

| Empty forks | Time to 0.0 km/h | Distance |
| --- | ---: | ---: |
| Short | 2.04–2.07 s | 1.69–1.72 m |
| Medium | 5.85–5.92 s | 4.92–4.97 m |
| Long | 12.84–12.97 s | 10.83–10.94 m |
| Diagnostic free roll | 14.12–14.25 s | 11.92–12.03 m |

For the free roll comparison the [test script](../qa/reach-coast.mjs) removes motor drag above the holding threshold and leaves rolling resistance and contact forces in place. Long retains a 50 N motor force limit. It stops about 1.3 s earlier than free roll. Free roll is only a test condition.

At 240 steps per second, Medium took 6.23–6.29 s with 1,100 kg on the forks and 6.47–6.53 s with 2,041 kg. The [profile tests](../test/v14.test.js) also check the order of stopping distances, tyre slip, braking, reversing and the effect of mass on each mode. With weak motor drag on Long, the extra rolling loss at the front rollers can shorten a loaded coast.

A [step-by-step comparison](reach-short-2.9.7.log) with [2.9.6](https://github.com/LysergikProductions/ReachLab/tree/01cf4ae9e10f4f9bdc38ee0f68a3345a2bd2aba4) matched the old Medium to the new Short on every step. The 12 runs covered both directions, empty forks and 1,100 kg at all three rates. We compared position, signed and ground speeds, handle position, motor force and battery charge from acceleration to 3.5 seconds after releasing travel at 6 km/h.

The [extension tests](../test/v12.test.js) start from rest on all three profiles. The carriage pushes a pallet forward, the chassis yields less than 30 mm, and the pallet stays put as the carriage retracts. The [drive tests](../test/reachCoast.test.js) distinguish a small disturbance during neutral hold from the end of a moving coast.

## 4250 steering speed limits

The [boundary tests](../test/dockSpeed.test.js) check left and right steering, forward and reverse travel, and changing direction during a 1.5-second transition. At low lift height the cap is 12.875 km/h below 11°, 8 km/h from 11° to below 37.5°, and 5 km/h at 37.5° and above. In [72 driving runs](4250-ground-speed.log), the largest difference between the settled ground speed and the cap was 0.068 km/h.

## Standalone HTML

- The [desktop check](travel-browser-2.9.7.log) applies a fractional steering angle, resets the defaults, reopens Setup and checks the 5 km/h cap. It then measures two empty Medium coasts with W and S. Releasing a keyboard input during acceleration can change the precise starting speed within the displayed 6.0 km/h.
- The [emulated mobile check](touch-drive-2.9.7.log) covers touch travel, steering, hydraulics, cancellation, rotation and order picking on the same offline build. Both checks use Chromium with software WebGL. Physical phone performance was not measured.

All [758 automated tests](tests-2.9.7.log) passed, including a separate run of [66 travel, pallet and battery tests](controls-2.9.7.log). See the [technical notes](../REFERENCE.md#7500-coast-settings) for the force limits.

SHA-256 of ReachLab.html is `a48d1feb51623fec21288f84420f53b65deb2ac726ab328336822f8f7fa8313a`.

Run from the source root with the Node dependencies, Python Playwright and Chromium installed.

```sh
npm run build
node --test test/*.test.js
node --test test/{battery,brake,dockSpeed,governedDrive,reachCoast,v12,v14}.test.js
node qa/reach-coast.mjs
# Optional comparison with a 2.9.6 checkout that has its dependencies installed
node qa/reach-short.mjs ../ReachLab-2.9.6
node qa/dock-ground-speed.mjs
python qa/travel-browser.py
python qa/touch-drive.py
```
