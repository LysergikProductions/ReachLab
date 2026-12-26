# ReachLab 3.0.9 travel acceleration

The 7500 and 4250 now have a separate travel acceleration setting. Medium is the simulation default on both trucks. Soft requests 80% of the Medium speed ramp. Hard keeps the earlier unrestricted launch with the same physical torque, current and grip limits. The 5500 keeps its existing controller.

## Evidence for the 7500

[Raymond's 2016 comparison, slide 7](https://www.autoelevadorescentromotor.com/wp-content/uploads/2017/06/Raymond-7000-Series.pdf#page=7) plots several vehicles in a 15.24 m start-to-stop test carrying about 1,134 kg. I read the green 7500 AC/AC trace at one-second intervals before braking. The slide's 6.5-second headline appears to describe the red 7400 curve. The green line begins braking at about six seconds. The chart alone cannot provide an unrestricted time to maximum speed.

| Elapsed | Green curve, approximate | Medium simulation |
| ---: | ---: | ---: |
| 1 s | 3.4 km/h | 3.31 km/h |
| 2 s | 6.1 km/h | 6.02 km/h |
| 3 s | 8.0 km/h | 8.04 km/h |
| 4 s | 9.5 km/h | 9.47 km/h |
| 5 s | 10.6 km/h | 10.46 km/h |
| 6 s | 11.1 km/h | 11.16 km/h |

These are calibration points from a sales presentation. Reading line widths introduces uncertainty. The slide gives no controller level, battery state, travel direction or precise truck configuration. This agreement checks the fit to that chart. Independent validation still needs field data.

The [7500 R45TT specification, page 7 and footnote 4](https://toyotamaterialhandling-international.com/storage/679980DFEAC7081DA40BA717C87356CE378D45AEA374BE429BF6C7EB63EA939B/9893ac3198bd454abbf19ead8460a07b/pdf/media/eabf58565ab54fb2b36b5a699841ea93/7500-7520%20Single%20Reach%20Truck%2014119.pdf#page=7) supports retaining 12.9 km/h and 12.1 km/h above 680 kg. The [service manual, travel control](https://iparts.raymondcorp.net/iparts/docs/matrix/7500-7520_31001-Up_MM_1112860E.pdf#page=433) describes a speed request, programmed acceleration and motor encoder feedback. [Programming, page 3-16](https://iparts.raymondcorp.net/iparts/docs/matrix/7500-7520_31001-Up_MM_1112860E.pdf#page=40) lists three choices and a Hard factory default. The simulator's Medium default and numerical rates are our own.

The speed reference in m/s advances by a quadratic fit to the green curve's declining slope, with an estimated 0.18 m/s² minimum before the final cap. The gain varies from 1.15 empty through 1.00 at the chart load to 0.88 at rated load. The empty, rated and final approach portions are estimates. No reference time is forced on the chassis.

## Evidence for the 4250

The [4150/4250 manual, page 3-12](https://www.scribd.com/document/686732489/4150-4250-42000-Up-MM-1193671B) gives three travel acceleration levels, Medium by default, independent of maximum travel speeds. The [4000 series specification](https://raymond.mx/wp-content/uploads/2025/07/Raymond4000StandUpCounterbalancedTruckSpecSheetSIFB10040314.pdf) supports the existing maximum of approximately 12.87 km/h. Neither source gives a timed 4250 launch.

The [Hangcha A Series stand-up, row 5.9](https://www.hcforkliftcanada.com/wp-content/uploads/2020/12/3-Wheel-Stand-up-Lift-Truck-3000-5000lbs-1.pdf#page=6) includes a 36 V, 1,814 kg stand-up model with twin AC drives. Its published times over **10 metres** from rest are 6.0 s empty and 6.1 s laden. The Medium simulation covers the same distance in 6.00 s and 6.11 s. A distance time gives no unique acceleration curve. I chose a gentle taper with a small load correction. These are estimated 4250 characteristics.

## What was measured

Full straight travel on dry level concrete, forks at 0.17 m, 100% charge, no lift or steering input, 240 physics steps/s. Hard is the baseline. Figures below are forks first. The comparison also includes power unit first. Mean g is the change in horizontal ground speed divided by time and 9.80665 m/s², from rest to 10 km/h. The live instrument filters acceleration over 85 ms. Vertical gravity is excluded.

| Truck | Load | Hard to 10 km/h | Medium to 10 km/h | Mean g on Medium | Medium to speed limit* |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7500 | Empty | 1.74 s | 3.63 s | 0.078 | 6.87 s |
| 7500 | 1,134 kg | 2.26 s | 4.49 s | 0.063 | 7.44 s |
| 7500 | 2,041 kg | 2.71 s | 5.11 s | 0.055 | 8.49 s |
| 4250 | Empty | 1.89 s | 5.04 s | 0.056 | 6.65 s |
| 4250 | 1,814 kg | 2.63 s | 5.22 s | 0.054 | 6.91 s |

*First tick within 0.025 km/h of the existing speed limit. These are run times in the simulation, including the extrapolated portions.*

## Slip, braking and verification

The slower reference can let wheelspin build below the 7500 observer's original acceleration threshold. [Industrial truck drive patent DE102011076816A1](https://patents.google.com/patent/DE102011076816A1/en) describes identifying slip via driven and free-rolling wheel speeds. This supports the sensing concept only. ReachLab assumes passive wheel encoders and a motor-current estimate. The thresholds and recovery timings are simulator tuning. Acceleration shaping also applies in fine travel. The existing height and reach governor can impose a lower rate. Plugging, braking and coasting retain their distinct torque paths.

Run from the project root after installing dependencies.

```sh
node qa/acceleration.mjs
node qa/acceleration-report.mjs
node --test test/acceleration.test.js test/reachPlug.test.js
```

The generated chart contains all 30 runs and can be opened offline. Source links need a connection. The regression tests check reference cases in both directions at 60, 120 and 240 TPS. The separate historical traction report uses Hard to keep its approach speeds and matching motor RPM reproducible.
