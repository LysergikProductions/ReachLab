# ReachLab 3.0.4 verification

## Cab framing

The camera tests project landmarks on the actual cab into the operator's reference frames. The 7500 and 5500 use a 90° vertical field of view by default. At low lift, the mast hardware and console targets land within 10 pixels of the supplied 2048-pixel-wide views. At 4.77 m fork height, the 5500 disconnect and two near corners of the foot mat land within 15 pixels of the elevated view.

The 5500 test samples 101 lift positions in each direction. It checks the two endpoints, the same poses on descent, a turn during lift, manual aim, disabling automatic turns, and the separate fork and rack views. In offline Chromium, an empty Open floor start at 4.77 m and a lift through 4.77 m showed the same elevated posture. The 7500 overhead display sits partly outside the low travel view. Looking up exposes the full screen and its controls.

## Order Picker rack views

At a platform reading of 5.54 m in aisle E, the camera tests project the red disconnect and keypad within 10 pixels of the operator’s two reference views. They check the front and back edges of the upper shelf from both sides and both headings. The tests also cover both rack runs, the centre cross aisle, a change of direction during travel, narrow portrait screens, manual control and switching away from Cab during a turn.

In offline Chromium at the empty bay centred on X = 20.3 m, the top deck and both beams were visible alongside the console on either side. Holding **S** with the rack to the left moved the eye from 90 mm right of centre to 240 mm left while the driver turned towards the forks. The step took about 0.54 s. The hook cleared the left tip. Repeating the reverse view on the other side placed the eye 210 mm right of centre. At X = 45 m the reverse view returned to centre.

At 60 ticks per second, the raised truck travelled forks first on both of aisle E’s guide wires at 0.80 m/s. The eye moved back to centre for the full 5.8 m crossing, then moved back towards the same side of the platform in the second run. The largest lateral change at a row end was 3.6 mm in one tick. Both passes retained wire lock.

## Aisle Orbit

The 5500 check uses the supplied 2.75 m lift and a 1,361 kg pallet in aisle D. It compares the truck and load centres of gravity and the truck marker’s floor projection to the second screenshot. It exercises both travel headings and both rack sides. The camera sits 7.85 m from its target, about 8.08 m above the floor.

The projection checks cover all three trucks at low, intermediate and high lift, both rack sides and the centreline at 2048 × 1058, 1366 × 768 and 844 × 390. The tests check screen clearance for the truck and load, entry from open floor, travel across the break in the racks, manual adjustment and resetting Orbit. In offline Chromium, the loaded 5500 retained a manual Orbit adjustment after entering and leaving Blades. Both the 2 key and a double-click restored the raised aisle view.

## Overhead clearance

All 1,827 fixtures use the same dimensions and poses as the batched scene. The 5500 guard top is 2.159 m above fork height. The recorded heights below are approximate simulator readings with tire compression and mast sway enabled.

| Obstacle directly over the guard | Underside | Fork height at stop |
| --- | ---: | ---: |
| Red pipe | 10.522 m | 8.36 m |
| Light lens | 10.7435 m | 8.58 m |
| Lower truss chord | 10.9785 m | 8.82 m |
| Clear Open floor start | — | 9.296 m |

In the offline simulator, selecting 9.296 m in the Aisle setup placed the forks at 8.35 m. Holding lift stopped at 8.36 m with a pipe contact message. Lowering immediately freed the guard. The tests include a 1,100 kg load beneath the pipe, empty forks, high starting positions and a pass under a truss. The worker and local forecast reached the same stop as the live truck.

## Guided travel check

In the simulated 5500 Order run, engage wire guidance on aisle A. Raise to full lift, travel forks first to the pipe at world X = 25 m and release travel at contact. Wait 5 s, reverse for 4 s, lower for 4 s and drive forks first again for 12 s. The truck retained wire lock and passed under the pipe at each rate.

| Physics ticks per second | Truck X at first contact | Peak overlap during stop | Truck X after passing |
| ---: | ---: | ---: | ---: |
| 60 | 23.277 m | 2.10 mm | 26.718 m |
| 120 | 23.270 m | 2.19 mm | 26.715 m |
| 240 | 23.266 m | 1.40 mm | 26.714 m |

The solver applies the reaction at the height of the member. The small measured overlap is numerical compliance. Continuing to drive against a trapped platform can lift wheels, pitch the truck and interrupt wire guidance. The simulator treats fixtures as rigid and protects the occupied space inside the cab. It does not predict pipe failure, structural deformation or injuries.

## Repeatable checks

Run `npm ci`, `npm run build` and `npm test`. The full suite passed 936 tests. For the specific regressions, run the following command.

```sh
node --test test/aisleOrbit.test.js test/cabTurn.test.js test/cabSight.test.js test/overhead.test.js test/overheadArt.test.js test/pipeContact.test.js
```

The separate motion check runs with `node qa/sight-motion.mjs` and `FOV=77 node qa/sight-motion.mjs`. Add `--down` to check descent. The offline browser checks use `qa/cab-profiles.py` and `qa/display-browser.py`.
