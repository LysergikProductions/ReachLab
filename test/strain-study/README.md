# ReachLab · 7500 fork-bar estimates

The 4250 uses a [separate sideshifter calibration and twin-cylinder balance](4250.md).

Press **R** or select **Stress** on a 7500 with standard forks. The upper and lower heat strips show section-peak von Mises stress along the two hook bars. The same colours appear on their 3D surfaces. From the operator's perspective, negative offsets are to the left. Hover over a strip or click to pin a section. The two readings in the probe are upper and lower stress in MPa. Drag the panel by its title to clear the view. Double-click the title to restore its default position.

The highest colour represents 300 MPa and above. This is a display range. No colour establishes a safe working load. Twist measures the spread of the elastic rotation across a bar. Tilt hold is the estimated static pressure on the cap side of the tilt cylinder. The controls, relief valves and collision solver do not use these estimates. The field pauses during the 3D rate comparison and in clean view.

## What was transferred from CarriageLab 02.1

The offline calibration uses the coupled hook-bar model in `bars.js` and the quadratic brick solver in `bar-solid.js`. Each assumed bar is 864 × 80 × 30 mm. Each uses a 2 × 4 × 48 mesh of 384 quadratic bricks with 27 nodes per element, 4,365 shared nodes and 13,095 translation unknowns. The two bars interact through two flexible end posts. Six distributed guide reactions constrain normal movement at their assumed footprints. The solid solver uses E = 210 GPa and ν = 0.30.

The simulator uses **542 mm between fork centres**. The earlier wall study used 650 mm. This changes the overhang and the moment transmitted to the guides. Calibration here also allows different forces and pressure centres on each fork.

For ordinary pallet handling the field uses filtered per-blade normal forces and pressure centres, assuming vertical loading in the upright truck frame. During direct contact or after fracture the field reads live deck pressure and adds signed vertical and longitudinal contact forces and their moment about each heel. Detached tips no longer contribute weight. Lateral forces appear in the kN readout only. The shank and tapered blade share the 95.25 kg pair mass according to the truck inertia model. The tilting hardware uses 28% of the selected carriage mass, apportioned to the slide and tilt carrier in the 38 to 25 ratio of the wall study.

In the tilted coordinates, positive X points towards the fork tips and Y upwards. A tine supplies a force F along X, a downward force V and a clockwise moment M about the heel. The upper return force is (M + 59 V − 133 F) / 361, using N and mm. The upper seat receives −V and the lower shank patch receives F minus the upper return force. Moving the attachment points independently preserves the left and right pressure centres.

For tilt hold, moments are summed about the pin 603 mm above and 138 mm behind the level heel. The model projects the axis of a 76.2 mm bore cylinder onto its rotating eye. At level the effective arm is 476 mm. The estimate assumes zero opposing chamber pressure, no friction and no valve losses.

## Keeping the simulation responsive

`compile.mjs` solves eight independent load cases at each of 13 slide positions from 0 through 102 mm. Negative slide mirrors both the station order and the complete load split. The largest relative force residual of those 104 two-bar solves was 7.1 × 10⁻¹¹.

At each node the compiler projects the stress tensor to five signed deviatoric components. Their Euclidean norm equals the von Mises stress. The compiler partitions the 97 transverse node planes into 33 bands. It retains a sparse set of peak candidates in each band by comparing independent force and pressure-centre scenarios. The response coefficients, guide reactions and fitted rotations are packed into signed 12-bit values. The generated table is included in each offline build.

Opening the panel decodes the table once. Each update combines the eight signed responses at each retained material point, evaluates von Mises stress and takes the local maximum. The resulting band estimates interpolate between adjacent slide positions. The two neighbouring shift solutions each preserve the signed superposition before calculating equivalent stress. The solver can miss a sharp change of peak location between slide positions. The overlay samples at most about 15 times a second when the inputs change. No finite-element iterations run in the game.

## Checks

A level 2,041 kg load at a 600 mm centre, evenly divided between the forks, gives the following complete solid solves with the default 363 kg carriage. The ideal static tilt hold is 7.00 MPa for all three positions. These positions change support reactions while leaving the total pitch moment unchanged.

| Slide | Upper peak | Lower peak | Upper twist | Lower twist |
|---:|---:|---:|---:|---:|
| 0 mm | 143.57 MPa | 84.45 MPa | 0.2884° | 0.0117° |
| +50.8 mm | 186.55 MPa | 123.47 MPa | 0.5658° | 0.3940° |
| +102 mm | 224.22 MPa | 160.84 MPa | 0.8028° | 0.7368° |

Verification covers three reference poses and 57 seeded random poses with independent contact forces, pressure centres, tilt and shift. The direct and reduced calculations use the same assumed geometry, external loads and joints. Their differences quantify the reduction error only.

| Absolute difference over 120 bar results | Median | 95th percentile | Largest observed |
|---|---:|---:|---:|
| Peak stress | 0.10 MPa | 0.54 MPa | 1.33 MPa |
| Peak stress, relative | 0.10% | 0.92% | 2.55% |
| Twist spread | 0.00016° | 0.00100° | 0.00174° |
| Largest difference among 33 bands | 0.40 MPa | 1.56 MPa | 5.21 MPa |

## Limits

The model assumes continuous contact at the guides. A significantly negative calculated guide reaction triggers an unloading warning. Values in that state extrapolate the constrained elastic model. The estimate is withheld for underside support without a measured direct reaction, appreciable load bypass through the backrest, or tip-over. Extensions and the gripper disable the stress display on both trucks. Fore-aft inertia, chassis inclination, impact pressures, welds, plasticity, fatigue, guide wear and actual contact separation are outside the local study. The reconstructed dimensions and nominal material properties need physical validation. Never use these estimates to set pressures, determine a safe load or choose a repair.

## Reproduction

Run from the project directory with dependencies installed.

- `node --test test/strain.test.js` checks field accuracy against fresh solid solves, mirror symmetry, piston geometry, guide loading and colour bounds.
- `node test/strain-study/verify.mjs` repeats the 60-case comparison and prints the differences.
- `node test/strain-study/compile.mjs` regenerates the checked-in response table. This is only needed if the calibration changes.
- `node test/strain-study/ui.mjs` exercises the isolated interface and panel layout at eight viewport sizes.
- `node test/strain-study/game.mjs` opens the built ReachLab.html with software WebGL and exercises the overlay, shift, probe, clean view, Blades and the wheel inspector.

The last two optional checks need Playwright and Chromium. They can receive a Playwright module path and a Chromium executable path as their two arguments. Inspection screenshots go to the operating system's temporary directory.
