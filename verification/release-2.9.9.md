# ReachLab 2.9.9 travel checks

## Easing off and plugging

Each trial began on level concrete with Medium selected, empty forks and the display reading 6.0 km/h. The [measurement script](../qa/throttle-coast.mjs) copied the same moving truck for every comparison. On a reduction to 3.6 km/h, all three trucks matched neutral coasting to within 0.001 km/h until 3.8 km/h. They then settled within 0.02 km/h of the requested speed.

The table shows simulated time to 0.09 km/h in the original direction, the threshold for the end of plugging. These are forks-first runs at 240 physics steps per second. The percentages are normalised travel commands after input calibration.

| Truck | Coast | 10% opposite | 25% | 50% | 100% |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7500 Reach | 5.83 s | 3.26 s | 1.96 s | 1.18 s | 0.83 s |
| 4250 Dockstocker | 2.37 s | 1.94 s | 1.53 s | 1.13 s | 0.75 s |
| 5500 Order Picker | 2.00 s | 1.65 s | 1.31 s | 0.98 s | 0.65 s |

The [full results](throttle-coast-2.9.9.log) cover both directions at 60, 120 and 240 physics steps per second, plus 1,100 kg payloads on the Reach and Dockstocker at 240. Increasing opposite input shortened the stop in all 22 comparisons. [Lever sweeps](lever-response-2.9.9.log) use simulated mouse positions and an asymmetric USB axis through the real input adapters. The mouse curve and USB dead zone give different commands at the same physical displacement.

The linear blend between coast and maximum plugging force is an estimate. Only the 7500 Medium coast has an operator-reported interval for this comparison. Load transfer, tyre grip, rolling resistance and drive slip can all affect the result. Holding an opposite command beyond the stop starts travel in that direction.

## Regression coverage

- [Controller tests](../test/throttleCoast.test.js) compare all three coast settings, easing off during acceleration and at cruise, reapplying from neutral, different plugging inputs and fine control. Other cases cover steady turns near the speed cap and the 4250 at full lock with the inner drive reversed.
- [Pallet withdrawal](../test/v12.test.js) measures the 2.5 s of reverse travel after the initial 20% plug has arrested forward motion. The plug has its own 1.5 s timeout. The original distance, stability and wheel-contact checks still apply across all 60 approaches.
- [Electrical tests](../test/plugPower.test.js) allow for the longer 30% plug while checking the transition from regeneration to power draw. [Braking tests](../test/brake.test.js) check the independent deadman response and spring lock.
- The [desktop](travel-browser-2.9.9.log) and [emulated touch](touch-drive-2.9.9.log) checks use the offline HTML in Chromium with software WebGL. They exercise the controls on all three models. The [test log](tests-2.9.9.log) contains the complete Node suite.

The SHA-256 digest of `ReachLab.html` is `5688af1559777852238c64f0248fb2cc4892d51ceeee113efbdca5c1f9798fec`.

Run from the source root with Node dependencies, Python Playwright and Chromium installed.

```sh
npm run build
node --test --test-concurrency=5 test/*.test.js
node qa/throttle-coast.mjs
node qa/lever-response.mjs
python3 qa/travel-browser.py
python3 qa/touch-drive.py
```
