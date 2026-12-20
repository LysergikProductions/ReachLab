# Caged water tote

Watch the load centre through a change of direction. While the truck brakes, water continues towards the previously leading face. When the truck stops, the centre can cross back more than once. Empty and completely filled totes have no moving free surface in this model.

## Published dimensions and assumptions

The [SCHÜTZ ECOBULK LX 1000 product sheet](https://www.schuetz-packaging.net/downloads/datenblaetter-ibc/datenblatt-ecobulk-lx-green-layer/datasheet-schuetz-ecobulk-lx-green-layer-en.pdf) gives a nominal 1,000 L capacity, 1,200 × 1,000 × 1,160 mm external dimensions and 60 kg tare with the wooden base. These are reference dimensions for the simulator. The sample photograph establishes appearance only.

| Fill | Nominal water mass | Gross mass | Resting centre above the base |
|---|---:|---:|---:|
| Empty | 0 kg | 60 kg | 388.5 mm |
| Half | 500 kg | 560 kg | 410 mm |
| Full | 1,000 kg | 1,060 kg | 630 mm |

The simulator uses 1 kg/L and an equivalent rectangular cavity starting 180 mm above the base. The cavity is 940 mm wide and 930 mm high. Its depth is about 1,144 mm, chosen so the volume is exactly 1 m³. Full means that this cavity has no air space. Real containers may retain headspace at nominal capacity.

Only total tare is known. The estimate assigns 27 kg to a 150 mm high uniform base and 33 kg to the cage and bottle, represented as a thin rectangular perimeter. Each fill level has its own static inertia. The simulation combines the second moments of these parts and the water, including their different heights. The resulting equivalent box dimensions apply to inertia, while the outer envelope determines collision. The centroid moves as the liquid moves. The inertia about that centroid stays at its resting value for the chosen fill.

## Slosh and centre of gravity

Each horizontal direction has a damped oscillator for the surface slope. For a span L and resting water depth h, the frequency follows the first rectangular gravity-wave mode in [NASA SP-106, section 2.2, equation 2.13b](https://ntrs.nasa.gov/api/citations/19670006555/downloads/19670006555.pdf#page=24).

- The wave number is k = π/L. The natural angular frequency satisfies ω² = g k tanh(kh).
- In the tote frame, use container acceleration plus world-up gravity. The vertical component supplies effective g. The steady surface slope approaches the negative horizontal component divided by effective g.
- At half fill, the small-amplitude periods are approximately 1.15 s across the tote and 1.31 s along it. The damping ratio of 0.14 is an estimate. The model integrates both axes at the simulation step.
- At extreme accelerations, effective gravity is limited to 0–2 g and the rise across the surface is limited to one cavity height. Outward motion at this bound is absorbed. These limits keep the approximation finite during impacts.

The model approximates the surface with a plane. Its centre height is solved to conserve volume even when a corner uncovers the floor or touches the top. At high fill, solving for the air pocket gives the complementary water shape. The horizontal first moments and the integral of squared column heights give all three coordinates of the water centre. The combined load centre weights that position and the tare by mass. The water is included once in the gross payload.

This is an upright, low-order model. It omits breaking waves, internal impact pressures, bottle deformation, leakage and flow after inversion. The assumed damping, internal geometry and mass split have no calibration against real tote motion. The simulated tipping response cannot establish real operating limits.

## Contact with the floor and forks in 2.0.2

For a loose tote, the simulation advances the water once before assembling the contacts for that tick. The total linear momentum belongs to the combined load. The point touching a surface moves with the solid container. For a gross centroid c measured in the tote frame and an orientation R, the estimated point velocity is

`v_point = v_gross + ω × r − R (c_new − c_old) / Δt`

Here r runs from the gross centre to the contact in world coordinates. The last term accounts for the change in the water distribution. The solver includes it at floor, rack, fork and pallet contacts. On release from a rigid carry, the gross velocity includes internal motion so the solid deck retains its velocity at the transfer.

Floor friction can therefore supply the reaction to a wave while the pallet stays still. When the available grip runs out, sliding is free to occur. During free flight, the shell recoils as the wave moves and the total horizontal momentum is conserved. The next wave step uses filtered shell acceleration. A turning point of the wave alone cannot put the pallet to sleep. The body, internal motion and shell acceleration must all remain quiet for more than 75 steps.

The approximation uses a finite difference for centroid velocity and fixed inertia for a given fill. It does not resolve local fluid velocity or the full internal angular momentum of the water.

## Checks

Run `node --test test/floor-grip.test.js` to check set-down, slip under reduced grip, recoil in free flight, decay at three fill levels, dry breakaway and oblique slides.

Run `node --test test/liquid.test.js` from the source directory. The tests check the mass and vertical second moment, a steady acceleration, free decay, isolation of forecast copies, and numerical limits during shocks. Independent integration over a 240 × 240 grid checks the volume and all three centroid coordinates in nine cases with clipped surfaces. This verifies the maths of the approximation. It does not validate the approximation against a real truck.
