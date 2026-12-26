# ReachLab 3.0.7 steering checks

## How it feels

Try the 7500 or 5500 in an open area with steering set to Hold. Tap A or D for a small adjustment. Hold it to turn, then hold the opposite key. The wheel slows as it approaches straight. Release there to catch it. To turn the other way, keep holding. The first degree beyond straight stays at the crossing rate, then the steering accelerates over 200 ms.

A fresh press reaches the usual turning rate in 550 ms, including the first 100 ms for taps. The 7500 reaches its return rate in 450 ms and the 5500 in 550 ms, if the angle leaves room before the taper. The maximum rates at a given speed are unchanged.

## Continuous reversals while travelling

Run `node qa/steering-sweep.mjs` at the project root. To compare versions, use the same script with each version's source. These simulations use 240 ticks per second, 40% travel input, a lift setting of 0.31 m and no snow. After holding one steering key for three seconds, switch directly to the other. Each row covers both travel directions and both steering directions.

| Truck and load | Speed at straight | Last 1° in, both builds | First 1° out, 3.0.7 | Straight to 99% rate, 3.0.6 | Straight to 99% rate, 3.0.7 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reach, empty | 5.15 km/h | 36 ms | 40 ms | 548–549 ms | 227–228 ms |
| Reach, 1,361 kg | 4.82 km/h | 36 ms | 40 ms | 545–549 ms | 227–228 ms |
| Order Picker, empty | 4.15 km/h | 42 ms | 46 ms | 546 ms | 232 ms |

The script interpolates angle crossings between ticks. The 99% measurement uses the midpoint of the first tick whose average steering rate reaches 99% of that tick's normal speed-dependent limit. It includes the first degree after straight. Allow about one tick (4.2 ms) for sampling. These are simulator measurements.

## Small corrections

With speed inputs held at the equivalent of 6 km/h, a return from 10° took about 113 ms on the Reach and 151 ms on the Order Picker to cover the last degree before straight in both builds. Holding the same key from 1° to 5° on the other side took 142 ms instead of 264 ms on the Reach and 163 ms instead of 277 ms on the Order Picker.

## Automated checks

Run `node --test test/steeringKeys.test.js test/steeringRate.test.js test/unwind.test.js`. These tests cover short taps, holding through zero, release during the acceleration, a reversal within a tick, fine control, and the 4250's separate steering curve. The live simulation and the local and worker forecasts are also compared through a moving reversal.
