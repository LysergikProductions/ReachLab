# ReachLab 3.0.5 verification

## 4250 cab

The travel view looks down 20.8° and left 3.3° at 90° vertical FOV. The eye stays at its previous position beside the right pad. The four monitor corners, two mast landmarks and red disconnect project within 10 pixels of the operator's 2,048-pixel-wide reference. The comparison allows for the cropped header. The [cab tests](../test/cabTurn.test.js) also cover narrower lenses, manual aiming and returning from reverse.

The [ascent and descent checks](../qa/sight-motion.mjs) exercised the 4250 and 7500, empty and carrying 1,100 kg. In every sample the working edge stayed in frame. The cab structure can still obstruct the view. Both trucks reacquired the targets at full lift and returned to their travel views on descent.

## 7500 mast camera

The operator confirmed that the camera stays at the mast when the forks extend. Its height follows the lift carriage. The [mount](../src/reachCamera.js) is centred laterally, 344 mm aft of the retracted heel and 25 mm below the top of the level blades. These offsets are estimates from the available photographs and model clearances. The monitor keeps its previous 52° vertical field of view.

The [camera tests](../test/camera.test.js) compare the optical centre against the front of the rendered lens. They check that the guard travels with the mast carriage, the blue stop travels with the fork slide and rays to both level tip centres clear the linkage. The [display tests](../test/integratedMonitor.test.js) check both screens through truck and reach changes. The green ticks indicate nominal tip positions at zero side shift. The forks move relative to these marks when shifted, tilted or deflected.

A direct comparison with the 3.0.4 camera functions at commit d1fed2d gave the following results. The sweep used empty forks, a 29 kg pallet and a 1,361 kg load, three lift heights, three side shifts, three tilt angles and an inclined chassis. The Reach also used four extension positions.

| View | Poses | Result |
| --- | ---: | --- |
| Assisted Forks view on both trucks, three manual aim angles | 1,215 | All camera matrices identical to 3.0.4 |
| 4250 cab monitor, both tilt settings | 162 | All camera matrices identical to 3.0.4 |
| 7500 cab monitor, both tilt settings | 648 | Fixed position for a given lift and mast deflection. Only the optional tilt setting changed the aim with the forks. |

In offline Chromium, tapping the 4250 preview enlarged and restored the feed. The 7500 display showed the gap between the forks with no load, the moving reach head at full extension, and the centre stringer with a 1,361 kg pallet. View **4** still showed the aisle beside that pallet. Steel and wood can block the mast camera, especially at high tilt and full reach.

## Reach head

The protective sleeve, hose routing, fittings, guard and blue bumper details are visual estimates. The roller, pin and cylinder checks cover every millimetre of 577 mm reach. The [clearance sweep](../test/reachAssembly.test.js) checks 125 combinations of extension, tilt and side shift. The revised assembly uses 11,488 triangles in 14 draw calls.

Run the checks from the source directory after installing the dependencies.

```sh
npm run build
npm test
node qa/sight-motion.mjs
node qa/sight-motion.mjs --down
```

## 7500 travel view

The 7500 defaults to 98° vertical FOV. The new eye position is 30 mm farther right, 148 mm lower and 30 mm farther back than the earlier test build. The view looks 19.4° down and 5.0° left. A saved FOV still wins. Reset in Cab → FOV selects the model default, and Home restores the travel stance.

On a 2,560 × 1,317 CSS viewport at 0.8 device scale, 12 fixed features of the rendered cab matched the supplied reference within 1.2 pixels after accounting for the cropped header. These include the lower display corners, mast bolts, shelf screws and switches. The camera toolbar wraps on smaller desktop displays to leave the monitor visible. The automatic lift lean starts at the new position and moves back to the same full-lift sightline as before.

## Steering at centre

The [sweep check](../qa/steering-sweep.mjs) starts on the dry open floor at 0.31 m lift with auto-centring off. Hold 40% travel and steer to lock for three seconds. Keep travel held, reverse steering and time the crossing between 5° either side of centre. Each row covers both steering directions and both travel directions at 240 TPS. Ground speed is measured as the steering passes through zero.

| Truck and load | Ground speed | Previous centre crossing | New centre crossing | Previous lock to lock | New lock to lock |
| --- | ---: | ---: | ---: | ---: | ---: |
| 7500 empty | 5.15 km/h | 693 ms | 285 ms | 3.01–3.02 s | 2.52–2.53 s |
| 7500 with 1,361 kg | 4.82 km/h | 686 ms | 281 ms | 2.99 s | 2.49–2.50 s |
| 5500 empty | 4.15 km/h | 759 ms | 322 ms | 3.60 s | 3.08 s |

The baseline is the first private 3.0.5 build (56fd523). These are simulator measurements. A large sweep leaves less time to release exactly at centre. At a fixed 5 km/h on the Reach, holding an extra 100 ms after zero now moves the axle 3.07° into the next turn after a full sweep. Starting from 10° still gives 0.63° in the same interval. Releasing and tapping again starts at the original 8% rate.

Run `node qa/steering-sweep.mjs` for the moving comparison. The automated tests also cover partial ticks, Shift, changing direction, release near centre, the steering limits, the independent forecast and the 4250’s existing steering.
