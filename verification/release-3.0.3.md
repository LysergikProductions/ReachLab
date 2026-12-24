# ReachLab 3.0.3 verification

## Why the old 7500 spun

In the baseline empty, forks-first reversal, the original lever controller could request 10.3 kN at the tread. During weight transfer, roughly 10.9 kN of drive-wheel normal force at a model dry coefficient of 0.68 gave about 7.4 kN of available longitudinal effort. The tread reversed while the chassis was still travelling forwards. A constant increase in tire grip would also change cornering and wet-floor behaviour.

The new initial torque limits use travel direction, indicated load, lift and reach. A separate motor controller responds to overspeed. Neither part of the new detection logic queries ground truth from the tire solver. The friction cone still decides how much force is transmitted. A sudden turn can consume much of this capacity laterally. The deadman pedal keeps its own plug and spring-lock logic.

## What the evidence establishes

- [Raymond 7500/7520 maintenance manual, publication 1112860E](https://iparts.raymondcorp.net/iparts/docs/matrix/7500-7520_31001-Up_MM_1112860E.pdf), sections 6-44, 6-88 and 8-4 to 8-5. The truck has motor-current diagnostics and rotational feedback. Test A11 gives an 80 A reference at 4.8 km/h and a maximum 275 A for a plug from that speed. The test has a specified speed configuration. This is not a universal current ceiling.
- [Sakai, Sado and Hori, 2000](https://doi.org/10.1541/ieejias.120.281). The authors experimentally tested a method that estimates skid from electric motor current and speed. The experiment used an electric car. It supports the principle, without proving a particular reach-truck calibration.
- [Crown US8131422B2](https://patents.justia.com/patent/8131422), figures 5–7. A reach-truck design compares drive acceleration with acceleration predicted from torque and mass. It cuts torque, holds it and gradually restores it. A patent describes a possible design.
- [Monash University Accident Research Centre, forklift guide](https://www.monash.edu/__data/assets/pdf_file/0017/218123/guidebook-forklifts-03.pdf#page=39). Toyota used front and rear wheel speeds to detect slip on a stand-up reach truck. [EP1225078A2](https://patents.google.com/patent/EP1225078A2/en) describes projecting the rolling reference through steering geometry on industrial trucks.
- [Texas Instruments, sensored field-oriented control](https://www.ti.com/lit/an/sprabp8/sprabp8.pdf). The simplified instrumentation uses separate field and torque-producing current components. ReachLab does not simulate individual inverter switches or reconstruct the proprietary drive firmware.

The detector uses signed torque current rather than dividing motor load by rpm. Dividing by rpm is unstable through zero, which is exactly where a reversal must work. The [reference](../REFERENCE.md#7500-traction-control) gives the model assumptions and thresholds.

## Check the current hypothesis

The assumed 30 N/A torque gain and 78 A running field component were chosen to be compatible with the low-speed A11 references. With empty forks and travel held at 4.8 km/h using the simulated lever, estimated motor current settled at 79.8 A. The highest readings during the subsequent reversals were 258.7 and 274.6 A. These are calibration checks. They cannot independently verify the current at maximum speed.

A second experiment starts with identical 0.9 s acceleration histories at 80% charge. In the wet branch the drive tread stays saturated for 0.6 s before drying normally. The controller only sees its simulated instruments. At 0.10 s on wet tread, motor current is still about 259 A, although tread speed has reached 9.14 km/h and the truck is travelling at 5.60 km/h. The controller begins trimming its ceiling around 0.20 s, then begins restoring it around 0.74 s as rolling speeds converge.

| Reading at matched wheel rpm | Wet spin at 0.25 s | Steady dry cruise |
| --- | ---: | ---: |
| Drive wheel | 198.32 rpm | 198.32 rpm |
| Truck | 6.22 km/h | 12.82 km/h |
| Estimated motor magnitude | 190.2 A | 79.8 A |
| Estimated torque component | 173.5 A | 16.7 A |
| DC battery current | 666.5 A | 60.5 A |
| Battery voltage | 33.49 V | 36.83 V |

The wet tire still resists rotation. Dry rolling at the same wheel speed takes much less torque. The pack sees DC power, which depends on torque, shaft speed, losses, other loads and battery state. Its amps are not directly comparable to motor phase amps. Pack voltage rebounds as demand falls in both the wet recovery and the dry transition to cruise. That rebound alone cannot identify a skid.

## Full-speed plugging to the first stop

Drive the empty 7500 for 5 s on dry concrete with the forks at 0.17 m, 80% starting charge and straight steering. At 12.89 km/h, branch from the same rolling state for all three surfaces and hold full opposite travel. Wet tread stays saturated for 0.60 s before normal drying. Low grip uses μ = 0.18 for 2.50 s, then returns to 0.68. Time starts at lever reversal. Distance is horizontal displacement to the first interpolated zero of longitudinal truck speed. The drive wheel may reverse much earlier.

| Initial direction | Surface | Time (s) | Distance (m) | Reverse spin (s) |
| --- | --- | ---: | ---: | ---: |
| Forks first | Dry floor | 2.00 | 3.57 | 0.00 |
| Forks first | Wet tread | 3.00 | 5.49 | 0.80 |
| Forks first | Low grip | 4.44 | 9.14 | 1.57 |
| Power unit first | Dry floor | 1.85 | 3.30 | 0.00 |
| Power unit first | Wet tread | 2.72 | 4.82 | 0.70 |
| Power unit first | Low grip | 4.30 | 8.71 | 1.50 |

The table uses 240 physics steps per second. At 60, 120 and 240 steps per second, the six corresponding distances each varied by less than 0.06 m. The direction-dependent torque map allows stronger braking from power-unit-first travel. The reverse-spin timer excludes both speeds within the 0.025 m/s deadband. These distances are model outputs only.

## Steering and distant labels

The 7500 and 5500 take one second to reach full outward steering speed. When unwinding from lock, the 7500 takes 450 ms and the 5500 takes one second. The 7500 holds the initial 8% rate for 100 ms, then ramps to 130% over 350 ms. Both retain the final 14° slowdown. Check a 100 ms tap, a held return from lock, and the first 100 ms after straight ahead at 60, 120 and 240 TPS. At rest the first and last checks each move the steering axle by about 0.73°. The 4250 still reaches full speed in 550 ms. The wheel overlay and cab spinner must agree through both stops.

The [steering tests](../test/steeringRate.test.js) compare the 7500 with a straight-rolling 4250 in 0.01 km/h steps through 12.90 km/h. They also vary ground speed independently of drive rpm in both steering directions. The 7500 limit falls smoothly from 91.7°/s at rest to 54.7°/s at 12.9 km/h. The corresponding return ceilings are 119.2°/s and 71.1°/s. These values are simulator settings. The 4250 and 5500 retain their one-second drive rpm average.

In the built app, keyboard and touch both moved the 7500 from 45.3° to 22.4° after 450 ms of opposite steering at rest. During acceleration, the steering panel showed 87.5°/s at 2.6 km/h and 54.7°/s at 12.9 km/h.

Compare the same cartons near aisles I and J at a 90° field of view. The new weight plates, barcodes and shipping tickets remain fully visible through 6 m and fade to zero by 10 m. Zoom extends the cutoff to at most 16 m. The close labels and rack signs should stay legible when crossing the aisle. These changes do not alter pallet mass, handling, or collision geometry.

## Fine control during travel and lift

Hold travel and lift together and alternate Shift every 50 ms. Compare the lever angles, travel speed request and lift command at 60, 120 and 240 TPS. The [Fine transition tests](../test/fineTransition.test.js) compare the responses at matching times and check partial inputs, reversals, braking, release to neutral and forecast copies. The simulated transition reaches 90% of a full range change in about 114 ms. This timing is a control preference. Starting with Fine already selected uses the short stroke immediately.

## Illustrated references

The [offline guide tests](../test/truckGuides.test.js) check that the embedded pages match their standalone versions. For the 7500 and 4250 they compare rail height at 1 mm intervals and both hydraulic rate curves at 1 kg intervals against the simulator. The [browser checks](../qa/illustrated-guides.py) open all three pages from Help with the network disabled and exercise the diagrams at desktop and mobile widths.

- **7500.** [Toyota single-reach drawing, p. 3](https://toyotamaterialhandling-international.com/storage/679980DFEAC7081DA40BA717C87356CE378D45AEA374BE429BF6C7EB63EA939B/9893ac3198bd454abbf19ead8460a07b/pdf/media/eabf58565ab54fb2b36b5a699841ea93/7500-7520%20Single%20Reach%20Truck%2014119.pdf#page=3). Compare the 76 mm lowered fork surface, 4.5° upward tilt and start and end points of dimension B against the specific truck. The simulator uses 55 mm, 4° and a 1,578 mm span measured to the midpoint of the tandem pair. The two rollers are 133 mm apart. Using a different axle as the reference would move the support in the stability model.
- **4250.** [Raymond 4000 Series, p. 2](https://raymond.mx/wp-content/uploads/2025/07/Raymond4000StandUpCounterbalancedTruckSpecSheetSIFB10040314.pdf#page=2). The family drawing shows a 51 mm lowered height. ReachLab uses 55 mm. [Manual 1193671B, table 8-3](https://www.scribd.com/document/686732489/4150-4250-42000-Up-MM-1193671B) describes a motor power cut from 41° to 67° and a reversal command beyond that band. ReachLab projects the requested path speed onto both drive tires. With the steer pair fully loaded, the inner target changes sign at atan(1.349 / 0.451), about 71.5°. The 11° and 37.5° speed limits are independent settings. The guide leaves both control strategies unchanged.
- **5500.** The nominal two-layer order has two cartons per stop. With the 29 kg pallet, the gross masses after six and twelve cartons are 117 kg and 185 kg. The balance drawing assumes the cartons remain in their original positions.

## Reproduce the checks

Run from the source root after installing dependencies.

```sh
npm ci
npm run build
npm test
node qa/spinner-sweep.mjs
node qa/reach-sweep.mjs
node qa/traction-trace.mjs > traction.csv
MODE=plug DIR=1 node qa/traction-trace.mjs > plug-forks.csv
MODE=plug DIR=-1 node qa/traction-trace.mjs > plug-power.csv
node qa/traction-report.mjs
python qa/quick-start.py
python qa/illustrated-guides.py
python qa/cab-profiles.py
python qa/support-browser.py
```

The browser probes use Python Playwright with Chromium. The dry-floor sweep runs at 60, 120 and 240 physics steps per second, in both travel directions. Its rated-load height sweep covered 294 reversals, and its starting-speed sweep covered another 174, including near-zero reversals. No counterspin occurred outside the 0.025 m/s deadband. Peak absolute tread-to-ground difference during plugging was below 0.020 m/s in each sweep. These are simulated manoeuvres, not operating instructions.

[Controller tests](../test/reachPlug.test.js) block the observer from reading true slip, speed and contact measurements. They cover dry reversal, wet launch, abrupt steering, persistent low grip, brake takeover, snapshot restoration and travel-limit settings. [Current tests](../test/tractionMeter.test.js) include a dry current drop without slip and a spinning tire before the current drop. [Handle checks](../test/dockHandle.test.js) and [picker checks](../test/pickerCab.test.js) measure both joints across all three levels of detail with Fine active and released.

The main uncertainty is the real truck’s sensing and control strategy. In particular the two front encoders are a modelling choice. Front-roller slip or lift can degrade their reference. A useful independent validation would compare synchronized drive speed, vehicle speed, current and steering traces recorded during normal service. The model does not establish real stopping distances or safe limits.
