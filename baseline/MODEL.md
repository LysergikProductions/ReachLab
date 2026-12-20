# ReachLab 2.4.0 model notes

The original 2.3.0 tree supplies the truck and warehouse simulation. Inputs to this revision also include the operator's recordings and field notes, the minimal carriage trial and the CarriageLab 02.1 two-bar study. The recordings inform motion and control behaviour. Dimensions without a surveyed reference, joint locations, forces and material properties remain model assumptions.

## One world, three time steps

The nominal steps are 1/60, 1/120 and 1/240 s. A rate change starts a new run. Pending contact impulses and prediction branches belong to their own step duration. Drive feedback, tyre slip response, steering, valve response, minimum lift pulse, average display windows and prediction horizon use physical time. The 0.50 s forecast advances 30, 60 or 120 steps. A paused advance takes 2, 4 or 8 ticks. Logs record 20 rows per simulated second at every rate.

The frame accumulator admits at most 0.50 s of elapsed time. It checks a 32 ms solver budget after each eight steps. Excess elapsed time can be lost during sustained overload. A slow renderer also stretches real input latency. Use the on-screen TPS measurement to see whether the simulation is keeping up. The solver never switches rates automatically. The benchmark bypasses physical input polling and scripted replay cannot measure the delay of your mouse or USB handle.

The 2.3.0 force law at 240 TPS provides the baseline for tyre feedback. A direct change to the step duration had shifted the 60 TPS pallet entry position by about 64 mm. Scaling force-to-impulse conversion and the inverse slip term brought the entry positions within 2 mm on the release test. Finite steps still affect impact phase, friction, stops and tip-over.

## Reach and tilt

The paired X arms run on fixed pins and moving guide rollers. In mm the pin separation along travel is d = reach − 33. Link length is fixed at √(544² + 481²) and vertical separation is √(length² − d²). Pin centres, rods, cradle and slide follow the linkage. The available reach stays at 577 mm. Side shift translates the fork bars, forks and moving load backrest through ±102 mm. The scissors remain centred.

The model locates the high tilt pin 603 mm above and 138 mm behind the level heel. Heel position and velocity follow the same pivot in mass, contact and rendering calculations. The unloaded hoist can float when forward tilt meets the floor. In a regression case this creates about 28 mm of slack while all wheels remain grounded. Checks cover 3,468 combinations of link travel, tilt and shift, plus 125 poses of the moving parts for interference outside designed fits. These discrete checks cannot establish continuous clearance. The environment still uses simplified collision volumes.

## Contact and mast response

Independent pallet runners can transfer weight to either baseleg while the forks continue to lower. In the 380 mm starting-height case, 1,100 kg shifted by 102 mm settles at about 8° with part of its weight on the baseleg. Lifting recovers the pallet. A separate 120 mm single-tip insertion case transfers only part of the weight. Geometry, slip and load position can produce a different outcome. Impact counts depend on separation between contacts and on time resolution.

The 7500 now has a damped sway mode along each horizontal axis above free lift. Unsupported length, load, travel acceleration and hydraulic acceleration contribute. The same displacement affects mass centres, carriage contacts, predicted state and the view. The response is integrated for constant forcing over each step. Assumed full-lift stiffness is 78 kN/m and damping ratio is 0.19. A numerical bound of ±85 mm per axis limits extreme transients. The modes describe movement around the loaded position and omit static mast bending. The 4250 keeps its distinct mast model.

A simulated two-second travel command followed by braking with 1,100 kg gives roughly 10 mm fore-and-aft excursion at 5 m and 39 mm at full lift. The operator reported insufficient sway at full height in the previous trial. These are provisional tuning results. Actual amplitude and damping remain unmeasured.

## Hydraulics, sound and controls

The 7500 uses a smoothed initial valve opening, a short residual response between taps, controlled release and a separate hydraulic sound envelope. The minimum click lasts 1/15 s. In the unloaded test a single cold raise click gives about 1.8 mm. After sustained raise, motion can persist for about 0.32 s. A loaded changeover can lower pump pitch while the carriage pauses and flow continues. The audible change by itself cannot identify bore, pump pressure or load. Battery and full-stroke speeds retain the existing model where the recordings do not isolate the cause.

The 7500 opens with immediate deadman lock, medium coast unless a preference is saved, a 3.25 to 1 steering disc ratio unless overridden, and 200 px mouse travel. The alternative plug-then-lock setting remains available. Steering remains available for 3 s and tilt and lowering for 25 s by default after applying the deadman brake. These timeouts are estimates. The low-level simulation defaults preserve earlier regression fixtures. Set the configuration explicitly to reproduce the game or a field experiment.

The cab adds a side-pivot handle, thumb lift paddle, reach buttons, tilt/shift control, horn button, open footwell and revised overhead sightlines. The cab monitor can stay level as the forks tilt. Controller input uses the browser Gamepad API. It supports separate travel, lift, optional wheel and pedal calibration, a neutral interlock and pause on disconnect. Virtual devices were tested. Physical device mapping, Windows behaviour and the actual tiller ratio need local verification.

## Hook bars and performance

Press R on a 7500 with standard forks. The earlier wall study is adapted to 542 mm between fork centres. The calculation uses separate left and right forces and pressure centres. Eight independent elastic cases at each of 13 slide positions give 104 precomputed solutions. Compressed signed stress components allow superposition before calculating von Mises stress. The overlay refreshes at up to about 15 Hz and does no live finite-element iterations. It displays 33 bands per bar and an ideal static tilt hold pressure. It does not feed deformation back into the contact solver.

For a centred 1,100 kg pallet the game showed 79 MPa upper, 47 MPa lower and 3.86 MPa ideal tilt hold. With a full right shift the live display reached 124 MPa upper and 89 MPa lower in the browser check. Load transfer to the guides changed. The pitch moment remained similar. [Study details and assumptions](test/strain-study/README.md) include the exact reduced-model errors and excluded conditions. Friction, lubrication, wear, real guide clearances, impact pressure, welds, fatigue and permanent deformation are unresolved.

Static trim meshes are batched. Warehouse stock can reuse geometry. Low graphics reduces the rendering workload. The three launchers retain the same physics and do not replace any solver with a visual approximation to hit a target FPS.

## Reading telemetry

The existing CSV fields keep their order. Ten trailing fields record physics TPS, USB input, two signed mast offsets, left and right baseleg force, strike count, latest approach speed, valve rise time and priming. Use the F6 JSON for per-trial wall times and frame intervals. Those are deliberately separate from simulated-time CSV samples.

This project is for investigating model behaviour. No pressure, capacity, contact tolerance, operating procedure or stability limit is certified for an actual machine.
