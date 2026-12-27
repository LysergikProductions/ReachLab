# ReachLab 3.1.4 technical reference

## Battery compartments and inspection shadows

The black steel battery cases sit on roller beds with side gates and screw adjusters. The hardware illustrates how the pack is restrained. The solver keeps the battery fixed to the chassis and uses the existing [charging model](#charging-model). Choose **6 → Battery → Hide pack** to examine the empty compartment. This view hides the tray and its leads. The 7500 and 4250 retain their body-mounted sockets. **Show pack** restores the previous camera angle. The model-specific lead paths and compartment details are [visual estimates](verification/3.1.3-battery-bays.md).

In HD the fork camera and the cab share a warehouse shadow map. Inspect changes the directional light and narrows its shadow camera around the selected part. When the [fork monitor](src/cab.js) renders during inspection, the renderer now refreshes the map for each of these two views. The [pixel comparison](qa/hd-inspect.py) checks a fixed 7500 pose in Steering and Display with and without a 24 Hz monitor refresh.

## Surface wear in 3.1.2

The finish uses the unloaded dimensions of each section in metres. The shader samples one filtered data texture at three scales, combining patchy dirt, directional scoring, gouges and local discolouration. The left and right blades take different samples. At the leading lip, steel coverage takes precedence over scattered paint. The signed blade coordinate and the unit number travel with a broken blade. Stress mode uses the existing independent colour buffer. Sleeves retain their hazard bands.

The three presets describe appearance. They do not simulate hours in service, reduce section thickness or alter yield strength. The 4250 wheel grooves use a separate visual surface without changing rolling radius, contact or tyre compound in the solver. See the [comparison notes](verification/fork-references-3.1.2.md) and [tread checks](verification/4250-tread-3.1.2.md).

Open **ReachLab.html** in a WebGL 2 browser with JavaScript enabled. The [launch screen](src/launch.js) opens before the 3D renderer. Its previews are embedded WebPs rendered from the simulator by `python qa/launch-art.py`. Choosing a truck opens its load and environment controls. The 5500 with a 29 kg pallet starts in aisle A. The [feature guide](features.md) covers all three models and the loading dock. The older 4250 and 7500 static export notes below apply to those vehicles only.

## Illustrated truck guides

**Help → Controls** opens the [7500](guides/7500.html), [4250](guides/4250.html) and [5500](guides/5500.html) references in separate tabs. The standalone simulator includes the three guides, traction tests and acceleration tests in English and Canadian French. Select **Français** in Help to change the field guide and document links. The hosted pages use the same relative path after the language prefix. For example, the French 7500 guide is at `/fr/reachlab/guides/7500.html`. No network or 3D rendering is needed to use the diagrams.

The [guide generator](tools/truck-guides.mjs) uses [the model specifications](src/spec.js), the lift-rate functions and the first 240 mm of [mast take-up](src/mast.js) after changeover. Edit the [template and diagrams](src/reference/) or the standalone 5500 page and run `npm run build`. The door margin assumes a level chassis, vertical mast and no load. Subtracting the highest of the guard, backrest and rails from the door height gives the signed margin. The diagrams exclude floor transitions, pitch, electrical limits and impacts.

The 7500 plan view uses the rocker midpoint in ReachLab. The 4250 diagram assumes both rear tires are supporting their usual share of the truck, with the turn cap settled and the forks low. The diagram gives motor speed requests. Measured wheel speeds also depend on grip, inertia and motor torque. See the [model comparisons](verification/release-3.0.3.md#illustrated-references) for configuration differences.

## Sectional doors and trailers

[Warehouse steelwork](src/warehouseArt.js) builds the same shutter assembly at docks 01–11. The shutter rises 3.05 m at the five bays selected by the trailer manifest. Its runners, cables, covers, lamps and number plate belong to the fixed surround. The surround follows its own camera cutaway. The compactor keeps its dedicated opening. Removing the signs leaves the collision clearances unchanged.

[Trailer art](src/trailerArt.js) moves with the bed. The inner and outer wall faces are single-sided and point away from each other. The roof ribs clear the lamp lenses. A 40 mm projection on the fixed fascia leaves 15 mm beyond the wall ribs.

## Blade bending, vertical shanks and fork bars

The [blade model](src/pickerStress.js) uses the standard blade gauge of each truck. Across 128 intervals it integrates self-weight, the deck reaction at its pressure centre and the signed contributions of individual direct contacts outboard of each section. Each direct row contributes its heel moment minus the section distance times its vertical force. Upward reactions oppose downward deck loads. Keeping the rows separate preserves local bending between contacts even when their net force cancels.

The overlay samples the absolute bending moment divided by the local section modulus at 33 stations per blade. The tip slope integrates the signed moment divided by flexural rigidity. A fracture truncates the integration at the cut. Hiding Stress restores the original finish. The two carriage bars use separate von Mises fields.

The [shank calculation](src/shankStress.js) samples 33 heights from the blade surface to the top of each 505 mm upright. Both hooked models use a 102 × 44 mm section. The 4250 narrows to a 38.1 mm blade through the heel. The 5500 has no upright. The [Reach](test/strain-study/bars.js) and [Dockstocker](test/strain-study/dock-bars.js) bar studies supply these bearing dimensions, measured from the heel.

| Model | Vertical seat setback | Lower bearing height | Upper return height |
| --- | ---: | ---: | ---: |
| 7500 | 59 mm | 93–173 mm | 488–500 mm |
| 4250 | 58 mm | 59–158 mm | 432–454 mm |

For a downward force V, forward force F and nose-down heel moment M, the horizontal load on the upper bar is (M + aV − lF) / (h − l), where a is seat setback and l and h are the two bearing midpoints in metres. The lower bar takes the remainder of F. Each cut includes only the fraction of the distributed bearing force below it. Steel weight is split at the cut while preserving the original shank mass and its 272 mm centre of gravity. The seat carries the vertical reaction at the top of the return.

Each shank colour estimates the largest von Mises stress through the thickness at that height. The model combines axial and bending stress with the parabolic transverse shear distribution of a rectangular section. It assumes seated hooks and omits local hook and weld stresses. The mesh blends the shank and blade colours over the heel radius for display. These nominal estimates exclude lateral bending, local stress concentrations and permanent strain. The damage model runs independently.

The [bar load calculation](src/barLoad.js) combines the pallet reaction with the direct contact rows solved on each attached blade. Each row contributes force and a signed moment about the heel using the deformed contact point. The separate vertical, longitudinal and pitch inputs retain couples even when the net force cancels. The kN display also includes lateral force, for which the elastic bar models have no separate response. Steel weight enters the stress calculation only for the parts still attached. The 4250 transfers the additional moment to the trunnions. The 7500 uses its tilt pin.

Normal pallet handling uses filtered pressure readings. Direct contact or a fracture switches both forks to the live sample. The cargo scale and the vehicle dynamics are independent of this display. High readings extrapolate the elastic model with its guides constrained. The estimate cannot predict guide separation or bar failure.

## Rack aisle exits

Each of the 15 aisles has two rack runs. Both ends of each run carry a 1.45 m × 0.28 m red strip. The centre of each strip sits 0.32 m inside the end and 0.735 m to the right of the exit path’s centreline. These dimensions approximate the reference photo. All four corners remain inside the outbound half of the run. The 5.8 m centre aisle stays clear for through traffic.

A single instanced mesh uses one small texture for all 60 strips, keeping the lettering legible on Low graphics. Polygon offset places the paint over the guide wire fill. Wire tracking and truck physics are unchanged.

## On foot

The walker advances its stride phase from distance travelled after collision resolution. Each half-cycle can trigger one shoe contact. The mixer consumes the current phase after a pause, a mute or a frame skip. Six short mono samples share the warehouse reflections. A separate Footsteps channel controls level. Dock plates have a slightly brighter tone within their actual width.

The overhead panel and its support at the gap between dock doors 09 and 10 have been removed from the rendered frame and collision geometry.

## Touch layout and input

Version 2.9.3 introduced the touch layout. The launcher selects a layout once before creating the renderer. `src/touchInput.js` recognises phone and tablet browser identifiers, including iPadOS with a desktop user agent. It also checks unrecognised small screens for touch input without a fine pointer. A desktop window resize never changes the layout. The optional `#touch` and `#desktop` fragments override detection on load.

The desktop path keeps the original viewport, HUD, texture resolution, graphics selection and physics rate. Only the touch path mounts `src/mobile.html`, `src/mobile.css` and `src/mobileDialogs.css`. It sizes the renderer against the visible canvas, starts in Low graphics and halves each dimension of the three charger atlases. The 60 TPS launcher keeps 60 TPS. The other launchers initially use 120 TPS on mobile. The comparison menu can restart a run at any available rate. See the [2.9.3 verification notes](verification/touch-2.9.3.md) for test scope and results.

The default touch wheel uses the cab encoder in all camera views. A vertical drag beginning on the rightmost 40% of the scene or the travel rail owns one analogue axis. A 6 CSS pixel neutral band reduces jitter. The remaining stroke is linear over 17% of the shorter viewport dimension, bounded to 52–92 CSS pixels. The shared travel adapter applies the truck’s direction convention. Releasing, losing capture, braking, pausing, opening a menu or rotating clears the command.

A tap on a carton uses the last rendered camera and a ray through the canvas in CSS pixels. The nearest visible source carton must be unobstructed and on the requested pallet. The normal stopped, height, gate, tether and pallet checks still apply. The packing solver places the selected carton. A drag or pinch cannot also pick. Keyboard and button picking still choose a front carton automatically.

In Low graphics on touch devices, distant stock and pushback hardware use simpler meshes. Rack cartons stay individually selectable. The small cab monitor preview refreshes at up to 20 Hz. Enlarged monitor views keep the normal update rate. The simulator draws the stability graphs when Instruments opens. See the [3.0 measurements](verification/release-3.0.0.md).

Run the following with Python Playwright and Chromium installed. The final command reproduces the desktop comparison for the 2.9.3 touch release using archived builds. The 2.9.4 cab and warehouse changes affect both layouts. Set `CHROMIUM` for a custom browser executable and `PREVIEWS` to retain image captures in the tests that support them.

```sh
python qa/touch-drive.py
python qa/touch-camera.py
python qa/touch-dialogs.py
python qa/mobile-geometry.py
python qa/desktop-parity.py /path/to/ReachLab-2.9.2.html /path/to/ReachLab-2.9.3.html
```

## 5500 engineering notes

The [reference guide](guides/5500.html) cross-references Raymond product information, dimensional and mast tables, operator views, maintenance information and photographs. Its drawings, speed curve and pallet balance diagrams run offline. The photographs and original publications remain linked at their sources. See also the [mast and chassis notes](PICKER-CHASSIS.md) and [cab notes](verification/5500-cab.md).

| Portion | Implementation |
| --- | --- |
| User-facing model | ReachWorks 5500-OPC30TT, a reconstruction of a 24 V high-lift 5500 configuration. Details from different production years appear together. |
| Geometric envelope | Fork tops span 0.083 to 9.296 m. The guard top is 2.159 m above them. The 3.886 m closed mast is higher than the guard through 1.727 m. The extended guard reaches 11.455 m. |
| Mass model | A 3,146 kg dry truck plus an 816 kg battery, 80 kg default operator and 29 kg pallet totals 4,071 kg at the start. The estimated 496 kg rising station excludes the operator and 82 kg of forks. The operator moves with the station. |
| Control orientation | Forward on the keyboard, mouse and USB controller means power unit first on the 5500. The solver and CSV retain the common forks-positive longitudinal axis. The F/R indicator and reverse sound use the operator’s direction. The handwheel and centre tyre turn in opposite signed directions about their local axes. |
| Steering display | Below deck height, one of five LEDs shows the drive tyre angle. The centre is green below 5°, the adjacent lights yellow from 5° through 30° and the outer lights red above 30°. The LEDs go dark on power loss or battery depletion. |
| Overhead contact | The [warehouse layout](src/overhead.js) supplies matching visual and collision shapes for the roof, truss members, lights and eight pipe runs. A [round pipe contact](src/pipeContact.js) tests the projected hull against the 52 mm radius. The pipe underside is 10.522 m above the slab. The lowest light face is at 10.7435 m and the lower truss chord begins at 10.9785 m. Subtract 2.159 m to estimate fork height at contact under a level guard. Actual contact depends on tilt, tire compression and sway. |
| Collision limits | The operator space between mat, console and guard also blocks an overhead member entering the open side during travel. Fixtures are rigid. Pipe rupture, bending steelwork and injury are outside the model. The lift stalls against an obstruction. Horizontal contact feeds the truck impulse solver at the point of impact and can unload wheels. |
| Moving cab | The end boots turn with the gates. Pivot supports, deck edge strips and the light brackets under the guard rise with the platform. |
| Grip | The [5500 handle](src/pickerHandle.js) uses a curved moulding and a side bearing inside the console. It retains the shared roller, horn and finger controls. E and Q operate case pickup and gates. |
| Travel view | The 5500 uses the rising operator eye for both directions. Facing the forks, the 1.704 m eye height, 148 mm setback and 1,067 mm blade put the tips up to 78.5% down the view. On short windows it reserves extra space above the speed panel. The platform supplies the local frame, so mast height cancels out. Actual fork flex, perspective and cargo occlusion still apply. |
| Automatic turn | The 5500 starts facing the power unit at 90° FOV with a 105 mm rightward offset. Trigger speeds default to 0.3 km/h truck first and 1.5 km/h forks first. A 50 ms dwell and 0.8 s cooldown limit chatter. Each threshold is capped at 80% of the available speed under the 5500 height governor or precision control. Saved preferences override the per-model starting state. |
| Drive and contact | One central steering drive and two tandem load-roller groups. The leading roller axis sits 1.524 m forward of the drive. The effective support axis lies between the rollers at 1.435 m. The rear vertices coincide, giving three support points. The unused fourth channel preserves the earlier logging layout. |
| Height governor | The selected service-manual option reduces the travel request from 10.4 km/h at 1.524 m to 1.609 km/h at 6.096 m. The truck can coast or slide faster than the requested speed. Wire acquisition and end magnets can request a lower speed. |
| Source stock and cases | Four cartons on each of six extra rack pallets. Two are required per stop. Source and destination mass, centres and principal moments are recomputed after each pick. Transfers are instantaneous. Sliding and ejection use individual cartons. The pallet uses a conservative outer envelope in the main collision solver. |
| Gate glance | Within 10° of parallel, opening the gates at rest in a rack run selects the nearer rack face. The normal landscape view uses a 100° glance and a downward pitch of about 29°. |
| Aisle guidance | A virtual receiver at each end measures the same straight run. The controller steers the actual drive wheel. Wheel slip, load and collision dynamics still determine the path. [Guidance and carton model](verification/release-2.9.8.md) |
| Gates and tether | The simulation allows gate changes at rest. A 0.32 s stroke and an open gate inhibit motion. Tether changes and stepping off require low forks, at most 0.19 m. The two sides operate together. Tether and pedal behaviour represent model choices. There is no fall dynamics model. |
| 5500 guide shoes | The [guide profile](src/pickerGuide.js) shares the rolled lip dimensions with the model. The straight inner faces are 140 mm apart. Each 45° face flares out to the flat toe 279 mm from the heel. After a bounds check, the solver uses the deepest contact on the straight wall, slope or toe. This avoids a second impulse at a seam. The parked truck uses the same shape. |
| Pallet clamp | Both [welded jaws](src/pickerGripper.js) follow the [same profile](src/pickerJaw.js) used by the [contact solver](src/pickerClamp.js). It finds the first corner and the side contact on each jaw separately, including skew. A finite forward reaction can push a light pallet ahead during entry. Once both jaws contact the runner, spring pressure and texture set the available axial grip. A free pallet and the truck exchange equal and opposite impulses at the pads. A carried pallet uses the same force budget when checking static equilibrium. |
| Mechanical release | Hold L, the desktop pedal button or the touch pedal throughout withdrawal or entry. Lifting off removes cable tension on the next physics step, even if the runner has not moved. In the 5500 CSV, `stringer_gripped` replaces `stringer_locked`. New columns report the estimated axial capacity, signed runner force (positive when pulling), entry resistance limit and pedal fraction. The force sample is from the last independent-body solve. A pallet condensed into the truck inertia has no separate impulse row. |
| Tractor beacon | A [switched amber strobe](src/pickerBeacon.js) on the stationary cover follows simulation time. Each 725 ms cycle contains a 135 ms flash, a 65 ms gap, a 220 ms flash and 305 ms of darkness. The [chassis notes](PICKER-CHASSIS.md) describe the reference and assumptions. |
| Fork readout | Each blade has a 33-station nominal bending profile. The load resultant and pressure centre feed a tapered cantilever with 128 integration intervals, steel density 7,850 kg/m³ and E of 210 GPa. Integrating M/EI gives the elastic slope. The stress display uses the rectangular section modulus and includes exposed steel weight. It omits local cam contact, weld stresses, permanent set and shocks. The independent damage solver remains active. |
| Sound | Existing samples and synthesized layers follow measured drive and lift states. The gate stops, clamp, tether and case cues use short remixed effects. These are approximations without 5500-specific recordings. |

The nominal 1,361 kg catalogue value does not establish residual capacity at 9.296 m. No serial-specific capacity plate or field measurements of controller behaviour, steering ratio, mast stiffness, cylinder handoff, clamp force or component masses were available. Treat this build as an independent dynamics experiment. It cannot certify a lift or replace training.

### Reproduce the picker checks

Run `npm ci`, `npm run build` and `npm test`. The focused suite is `node --test test/picker*.test.js`. The order test drives the truck using the regular controls at 60, 120 and 240 TPS. It checks the 515 kg combined inventory, case placement, gate interlocks, set-down and truck changes. Separate tests exercise a floor pickup, charger, worker snapshot, CSV fields, stage overlap, chain length and motion of the cab controls. With Playwright for Python and Chromium installed, `python qa/picker-browser.py` drives the standalone build. Set `CHROMIUM` to select a custom browser executable. The CSV adds platform height, gate stroke, tether, lock and order count to the existing 5500 run data.

## Shared warehouse and fleet

The slab measures 100 × 101 m. The twelve dock centres are 7 m apart. Each door measures 2.550 × 2.840 m. These openings are 53 mm wider and 46 mm higher than the modelled dry van aperture of 2.497 × 2.794 m. The latter is consistent with the swing-door trailer in the [Premier Trailer Leasing dry van specifications](https://info.premiertrailerleasing.com/hubfs/Dry%20Van%20Specs-1.pdf?hsLang=en). The building dimensions, bay layout, stock mix, walking speeds and battery assignments are design choices. Five dry vans, six shutters and one compactor occupy the twelve docks in every scenario.

Each of the 15 aisle centrelines has two banks of 9 bays on each side. The clear width between opposing frames is 3.51 m. The floor and beams at 1.72, 3.44, 5.16 and 6.88 m provide 5,400 nominal positions. The aisle banks start with 517 rack pallets from a fixed seed. A 5.8 m centre cross aisle splits the runs. The starts, worker and main physics loop use the same rack geometry and stock identities.

| Subsystem | Source files in src |
| --- | --- |
| Geometry, dock apertures, fixtures and stock | spec.js, geometry.js, warehouseArt.js, depot.js, dockPlates.js, trailerWorld.js |
| Cab changes, parked vehicles and battery bays | fleet.js, parked.js, bayLayout.js, charging.js, chargerArt.js, chargeCord.js, batteryLeads.js, battery.js |
| Parked dynamics and shared lift pressure | parkedBody.js, parkedShapes.js, parkedDynamics.js, hoist.js, liftLimit.js |
| Walking, view and footsteps | walking.js, main.js, view.js, sound.js |
| Map, unit IDs and boarding prompt | wayfinding.js, fleet.css, template.html |
| Freight, suspension, prediction | stock.js, shipment.js, dockSurface.js, dockStep.js, suspension.js, forecast.js, snapshot.js |

Each parked truck keeps its own pose, controls, attached load and battery. The operator's travel and hydraulic commands are cleared on exit. A parked chassis can slide, roll, pitch, yaw and overturn. Cargo already attached when parking stays attached. Loose freight keeps its own motion. Packs charge in occupied bays and hold their charge elsewhere. Spare trucks start fully lowered with blade flex and chain slack calculated from contact. The 5500 has fixed level forks. The 7500 and 4250 start at −3° tilt. Changing cabs preserves the actual tilt. The shared inventory and all five trailer suspensions carry over between operators. While on foot, supported trucks, loose loads, pushback carts and all five trailers continue to respond to gravity and contact. The walking model uses a 0.22 m radius, 1.72 m standing clearance and a 1.59 m eye height. No wear, looseness or lubrication changes are applied.

### Trailers and receiving

Every start builds five 16.002 m interiors and 408 inbound pallets. The Trailer preset selects the 4250 with empty forks at the chosen Dock 02 lane. The other presets keep their own practice freight. Starting a fresh simulation restores all five trailers to their initial loads. A cab change shares the same bodies and suspension states, including the reactions under parked trucks.

* Dock 02 carries 28,800 kg of fine salt, plus the pallets, bags and wrap. Default gross mass is 29,592 kg.
* Dock 05 carries 21,060 kg in 12 rows of two. The [fixed manifest](src/shipment.js) uses six water totes at 50–95% fill, six pallets of paired drums, six carton loads and six timber crates. The mix, weights and order are design choices, independent of the practice load. Totes use the existing water model.
* Docks 07 and 09 start empty, with zero cargo preload. Each deck accepts arbitrary freight.
* Dock 11 holds 12 rows of two stacks. Each stack has 15 empty blue pallets weighing 29 kg each. The model reuses the salt pallet footprint of 1.016 × 1.2192 m and height of 141 mm. Salt packaging settings do not change this manifest.

The initial bed height setting applies to all five trailers. The two springs on each trailer use the corresponding manifest's initial forces and moments for preload. Each tick, wheel and freight reactions are assigned by world position. Walls and roofs retain the identity of their trailer. All five suspensions read the same solved contacts before loose freight advances once. Each new bed pose then moves its sleeping cargo, collision surfaces and visible body. Each plate and lip follows its own sill. This model estimates vertical motion and pitch. It omits roll, frame flex and longitudinal movement.

The receiving ledger follows each pallet's original shipment, even while another cab holds it. Resting a pallet on the plate does not count as delivery. Each live CSV includes the original salt and bed fields for Dock 02 and the `mixed_` fields for Dock 05. The `chep_` fields track inbound pallet movements. Fields prefixed with `dock_07_`, `dock_09_` and `dock_11_` cover the new bays. Read fields by name when comparing with older exports.

The [warehouse checks](test/warehouseTrailers.test.js) cover all starting positions, walking, shutters and isolated forecast copies. The [bed tests](test/twinBed.test.js) check load transfer, height, slope, joints, snow and contact. The [two unloading routes](test/twoTrailers.test.js) cover both starts, including a loaded Dockstocker parked on the Dock 05 plate through a cab change.

The [outbound tests](test/inboundBays.test.js) drive an 860 kg load into each empty trailer, set it down and reverse over its plate. The [Dock 11 tests](test/chepTrailer.test.js) check the stack dimensions, pickup and transfer of weight from the bed to the forks.

Run `node qa/chep-transfer.mjs` to move the first full stack from Dock 11 into Dock 09. The check drives the 4250 across both plates and around two turns, then verifies the identity of all 15 pallets, the remaining mass at Dock 11 and the weight on the outbound bed.

### Loose CHEP pallets

A level stack is 2.115 m tall. Its 435 kg centre of gravity sits 1.0575 m above the base. Upper pallets have a reproducible horizontal offset of up to 4 mm across one axis and 3 mm across the other. Each pallet has an independent identity, position, orientation and a uniform rectangular mass approximation. The truck uses the current positions and the load supported through each contact path. An upper pallet can leave the stack or transfer some of its weight to another surface.

The [contact model](src/stackContact.js) treats broad, aligned faces as a contact patch with a pressure resultant, bounded moments and estimated friction. It can solve the forces along the column together while the layers stick. Sliding, rocking and separation are limited by the available contact area, normal force and friction. The [pickup tests](test/chepPickup.test.js) compare the fork reactions, supported mass and centre of gravity for full and split stacks. The [stack tests](test/stackContact.test.js) check the load at every interface, group settling and a lateral impact at all three tick rates. Resting pallets follow the deck until disturbed. The model omits board flex, timber damage and individual nail forces. The dimensions and mass describe the simulated pallet and may differ from a particular pallet in service.

### Trash compactor

At Dock 12, the large TRASH COMPACTOR sign fades from 15 to 25 m at a 90° vertical field of view. The fade scales with the lens up to a 40 m cutoff. Smaller decals retain their 6–10 m fade at 90°. Both use the same depth bias and draw call.

Dock 12 has a stationary press with a 1.68 m wide hopper, a 980 mm high lip and 1.18 m of opening height. The [contact envelopes](src/compactor.js) describe the housing, guards, controls and hopper. These dimensions are design choices. [Collision tests](test/compactor.test.js) check the opening and support surfaces. The press does not cycle, compact or remove objects.

### Parked trucks and hydraulic relief

**Load path.** Each parked truck has its own mass, centre of mass, inertia, linear momentum and angular momentum. The calculation excludes the operator and includes that truck’s battery, installed equipment and any attached load. For example, a standard empty 4250 weighs 4,490 kg in the model. Tread contacts use compliant normal forces, a locked drive brake, lateral friction and rolling resistance on free wheels. The support point shifts towards the tyre shoulder as the truck leans. The passive carriage can rise on chain slack. Steering, reach and tilt stay where the operator left them. Each blade keeps its plastic strain history and responds to subsequent contact.

**Contact.** Separate collision shapes represent the rollers, tyres, baselegs, battery runners, steps, mast and steelwork. The underbody dimensions follow the visual models and are estimates. The tyre shapes approximate the curved tread with chord segments. Each blade can load a different surface. Equal and opposite impulses act at the contact points in the same solve as the wheels, loose cargo, floor and fixed structures. Blades on either truck use the [same contact model](#blade-contact). When two blades touch, both compliances enter the relative velocity constraint. A truck can rotate about a wheel or its grounded forks without being attached to the lifting truck. Its weight transfers as those supports unload. The 4250 and 7500 use the parked inertia tensor during small carriage movements. The 5500 recalculates its mass distribution as the cab and rails rise. Connector tension and separation of cargo secured to an unattended carriage are outside this model.

**Parked 5500.** In the [4250 contact test](screenshots/5500-external-lift.jpg), the empty cab and forks weigh 578 kg together. The simulated vertical reaction at the 4250 blades is about 5.7 kN during free travel. Once the carriage reaches its stops, it carries the 248 kg inner section and moves the 310 kg middle section at half speed. The held reaction rises to about 9.6 kN. The assumed stage motion and masses are [model estimates](PICKER-CHASSIS.md#external-lift-of-a-parked-5500).

**Pressure.** For a powered lift against another truck, the estimated maximum chain tension at the carriage is the sum of carriage mass, bare fork mass and rated capacity, multiplied by 9.80665 m/s². The 7500 uses a rated capacity of 2,041 kg and the 4250 uses 1,814 kg. Both blades, existing payload and tools share that budget. Contact leverage and tilt determine the force required to unload each wheel. The hoist can slow, reach relief and stall. A holding valve can retain a static load after lift is released. Pump demand includes bypass flow during relief. These are model choices, without measured valve pressures or manufacturer load charts for this manoeuvre.

**Checking the result.** The [rear lift test](test/parkedEnd.test.js) raises both rear wheels of D-01 with R-02 while the front wheels carry the balance. The [side lift and relief tests](test/parkedLift.test.js) check a supported hold, lowering and a stalled 4250 at 60, 120 and 240 ticks per second. The [world tests](test/parkedWorld.test.js) cover single-blade contact, withdrawal, walking, reboarding and matching forecast and live poses. Run `python qa/end-lift-browser.py` after building to check the side lift through the offline controls.

Run `python qa/parked-picker-view.py` with Playwright and Chromium to capture the [external lift](qa/parked-picker-view.py) at 60 TPS. The 4250 reaches 4.775 m with 5° of back tilt. The check measures blade force and compares the parked cab, runners and rails. Set `LOW=1` to repeat with Low graphics.

### Charging model

The 12.5 × 0.9 m charger bank runs north–south parallel to the west dock wall, opposite Dock 04. [The shared layout](src/bayLayout.js) places the rear axle targets at x = 6.25 m. The targets are 2.5 m apart, from z = 25 m in Bay 01 to z = 15 m in Bay 05. The cabinets are centred at (7.60, 20.00) m. The lane on the rack side stays clear.

Drive east from the receiving floor, power unit first. Pull out west, forks first. The target yaw is +π/2, with the forks pointing along −X. To connect, the rear axle must sit in the painted space within 0.70 m of its centreline. The power unit must stay within 0.80 m of that line and yaw within 25° of the target. The cab step needs clearance, including a clear side on the 5500. A truck remains connected to its drive controller until the operator steps off. The battery plug transfers to the charger. The 7500 inlet faces down from behind the upper lip, and the 4250 inlet faces up in the stepped recess. The 5500 controller lead parks in its clip. The station releases the battery as the operator boards. A simulated breakaway disconnects the cable beyond 1.18 m from the bay centre, 6° of lean or 30° from the target yaw. The charger returns to standby. The simulated cable curves follow the connector positions with estimated slack and have no collision or tensile model.

The 5500 uses a 12-cell, 775 Ah flooded lead-acid model. The two 18-cell packs are 875 Ah on the 7500 and 1,240 Ah on the 4250. Usable capacity is rated capacity multiplied by battery health. The simulator sets initial charger current to 0.16 times usable ampere-hours. This gives 124 A, 140 A and 198.4 A respectively on fresh packs. Current tapers linearly with state of charge between 80% and 90%, holds at 0.045 times usable ampere-hours until 100%, then drops to zero. A constant 90% coulombic efficiency gives 4 h 10 min from 20% to 80% and 7 h 52 min from 20% to full. Cabinet current is positive. The pack records charge current with the opposite sign. The integrator uses the exact time integral of each segment in simulation seconds. Pausing, generating a prediction or closing the HTML adds no charge.

[Crown's conventional charging guidance](https://www.crown.com/en-la/blog/articles/energy-management/optimize-battery-life-expectancy-with-conventional-charging.html) informs the bulk rate. The [Crown energy brochure](https://www.crown.com/content/dam/crown/pdfs/en-ca/energy-solutions-brochure-english.pdf) gives a comparable 5% finish rate. The taper breakpoints, efficiency, voltage curve and scaling with battery health are simulation estimates. The model omits thermal limits, cooling, equalisation and cell imbalance. The grey connector uses [Anderson SB350 dimensions](https://www.andersonpower.com/content/dam/ideal-anderson-power-dotcom/product-assets/default/data-sheets/ds-sb350.pdf) as a visual reference. Harness routing, clips, mounting points and the exact plug variants on these trucks are estimates.

### Blade contact

Each blade has 33 stations. The solver integrates the changing cross-section of the tapered steel, including the rounded nose, using a 210 GPa Young’s modulus. The 7500 uses a 44 mm heel section and the 4250 uses 38.1 mm. Extension sleeves add the hollow section stiffness over the core and carry the load alone beyond the original nose. Sleeves and core share curvature. The drum clamp uses its existing arm model.

At each contact the solver transforms normal and friction forces into the fork frame and evaluates the bending moment about both axes at each section between the contact and the heel. A push off the neutral axis creates a moment. A straight centred push on a uniform section produces axial compression. Contacts on the same blade share a compliance matrix in the impulse solver, including the pallet support rows. A 12 ms Kelvin–Voigt time constant damps recovery. The mesh and collision chords use the same signed displacements. A short travel prediction at the front faces limits penetration into pallet boards and other obstacles between ticks.

**5 → Blade contact** reports direct reactions on each blade. Static payload sag remains in the adjacent vertical measurements. The twelve fork contact channels in the live CSV give signed components of direct force in N and direct tip displacement in mm for the left and right blades, positive right, up and towards the heel. The one-second force and movement peaks need not occur at the same time. An impact force is impulse divided by step duration. Brief peaks depend on the tick rate, contact geometry and approach speed. The recoverable displacement follows small-strain elastic beam theory. The independent plastic strain history changes the unloaded shape. These estimates are unsuitable for equipment ratings.

### Permanent bending

**Reference steel.** Both fork models use an estimated 825 MPa initial yield strength and 210 GPa Young’s modulus. Those are the fork inputs in CarriageLab 02.1, distinct from the S355 comparison used for the carriage plates. [Cascade’s fork brochure, p. 2](https://webcdnprd.cascorp.com/import_downloads/6089794_Forks-Brochure%20GB_R3.pdf#page=2) gives 825 MPa as a minimum for its quenched and tempered product. Its [WorldFork sheet, p. 2](https://webcdnprd.cascorp.com/import_downloads/6088183_FR-WorldFork-web.pdf#page=2) includes comparable 100 × 40 and 100 × 45 mm sections. The actual truck’s fork marking, heat treatment and stress–strain curve are unknown. [SteelConstruction.info](https://steelconstruction.info/topics/design/steel-material-properties) gives the conventional modulus.

**Hardening.** The model uses [bilinear kinematic hardening](https://opensees.berkeley.edu/OpenSees/manuals/usermanual/180.htm) with an assumed post-yield tangent of 1% of the elastic modulus, or 2.1 GPa. A rough comparison is the first 18–40 mm bar condition in [Swiss Steel’s 33MnCrB5-2 XTP sheet](https://swisssteel-group.com/content-media/documents/Data-Sheets/Engineering-Steel/33MnCrB5-XTP_en.pdf#page=1). Approximating the 0.2% proof and maximum uniform load points as a true-stress secant gives approximately 2 GPa. That bar is a different product. This comparison only establishes the scale of the assumption. Large overload predictions are especially sensitive to the tangent.

**Heel reference.** CarriageLab 02.1 reports elastic yield onset. Its fine plane-stress model used 8,816 nine-node quadrilaterals, a 20 mm estimated inside radius, a 102 × 44 mm blade and Poisson’s ratio 0.30. [plastic.js](src/plastic.js) uses the S0 cut coefficients from the fine solution in `continuum/results.json`. At point H, 2 mm below the inside radius, axial force, shear and heel moment give three signed stress components. The plane-stress von Mises combination reproduces **122.33669 MPa** for a 5,393.6575 N downward load at 600 mm. The 4250 uses an approximate transfer by area and section modulus. The original study did not solve a residual shape.

For the first 20 mm of bare blade, an estimated inner-face stress distribution uses the signed difference between H and the nominal beam stress at the corresponding depth. Subtracting the axial and bending projections keeps the correction self-equilibrated. The correction fades along the blade and stays out of the sleeve calculation. Its shape is an interpolation assumption. A full three-dimensional heel and shank would require a new contact and material calibration.

**Strain history.** Each blade uses 96 longitudinal sections. A [fibre section](https://opensees.berkeley.edu/OpenSees/manuals/usermanual/203.htm) integrates the core with six Gauss points across the width and sixteen through the thickness. For extensions, the four walls contribute separately with the same assumed material. Their combined section follows the existing shared-curvature sleeve approximation. A carried load contributes its own pressure centre per blade. Loose pallets contribute the individual solved bearing forces. Direct impacts contribute force and moment at each contact, including off-centre axial thrust. The material step combines those loads once. When no steel has yielded, the elastic solver is unchanged.

At each station the axial force and both moments define the stress a virgin elastic section would carry. A 12 ms filter follows the elastic component of the existing contact response. In normalized section coordinates the algorithm solves for axial strain and two curvatures by returning the individual fibre stresses to the translated yield interval. A 1 ms numerical regularization smooths the transition near full plastic bending. The three projected plastic strain components are integrated along the unloaded centreline using midpoint rotations. The result updates the 33 shape stations for the next contact solve. Equal steady cycles converge to the same set. Sufficient reverse loading can yield the section in the opposite direction.

**Limits.** The local strain guard in this experiment is ±13%, above the assumed tensile tearing threshold. It bounds the integration in extreme compression and overload. The model has no separate torsional cracking, wear, indentation, buckling or failure of hooks, carriage bars or gripper arms. The heel transfer and material estimates dominate uncertainty.

**Numerical checks.** A sustained vertical force applied to one bare fork at 1,067 mm is a prescribed bench load. It bypasses truck hydraulics for verification only. The bench does not reconstruct a particular impact.

| Blade | Recoverable tip displacement at 30 kN | Remaining after release | Independent continuous section estimate without heel correction |
| --- | ---: | ---: | ---: |
| 4250, 38.1 mm heel | 132.48 mm | 83.03 mm | 81.62 mm |
| 7500, 44 mm heel | 86.92 mm | 0.99 mm | 0.61 mm |

The [independent check](test/fibreSection.test.js) integrates the rectangular section’s closed-form bilinear moment–curvature law over 9,600 intervals. Beyond the heel correction the residual curvature first moment agrees within 2.5% on each model. The [live Tip test](test/yieldPreset.test.js) instead solves pallet motion, wheel loads and fork contact. With 1.30 seconds of fine lift the right blade retains about 1.7–1.8 mm across 60, 120 and 240 TPS. Centring the same load on both blades leaves neither blade permanently bent.

[Retention checks](test/plasticRetention.test.js) cover F8, truck changes, prediction copies, reattaching pallets and geometry. [Parked steel checks](test/parkedSteel.test.js) exercise action and reaction on parked tines. The live CSV adds trial and peak MPa, H equivalent MPa, peak station in mm, signed set right/down/aft in mm, current yielding and a persistent strain limit flag per fork. Use `python qa/yield-browser.py` after building to exercise the visible controls.

### Fork fracture

This is an experimental, reduced-order simulation. Its failure loads and cycle counts cannot be used to assess real equipment. The qualified fork steel, surface condition, residual stresses, test temperature and fracture toughness for these trucks are unknown. [A published fork failure investigation](https://www.sciencedirect.com/science/article/abs/pii/S1350630709002933) describes a heel fracture with evidence of earlier fatigue cracking. This motivates modelling the load history and the final impact separately.

**Initiation.** [fracture.js](src/fracture.js) samples four outer integration points in each of the 96 sections. Positive plastic increments under tensile stress consume an assumed 6% strain budget. The multiplier at the top of the heel is exp(1.5 × clamp(η − 1/3, 0, 0.4)), where η is the mean stress divided by the equivalent stress from the CarriageLab cut. Other points use unity. A weak rate term divides each contribution by 1 + 0.01 ln(1 + plastic strain rate in s⁻¹). The choice of variables follows the [ductile damage criterion](https://docs.software.vt.edu/abaqusv2026/English/SIMACAEMATRefMap/simamat-c-damageinitductile.htm). These coefficients are simulation assumptions.

**Reversals.** The strain-life curve uses [Waterloo’s SAE 4140 quenched and tempered coupon study, iteration 67](https://fde.uwaterloo.ca/Fde/Materials/SMDIdbase/Steel/FatigueReports/Iter_067.pdf), page 5 and appendix 1. With r reversals to failure, the amplitude estimate is (1447.2 × 825 / 871.3) r⁻⁰·⁰⁵⁵ / 210000 + 3.042 r⁻⁰·⁸⁰⁹. Scaling the elastic term to the fork yield estimate and extrapolating outside the measured strain range are approximations. A reversal with tensile exposure contributes 1/r to cumulative fatigue usage. Turning points have a deadband of 35 MPa divided by E. Successive half cycles approximate irregular loading. A steady hold contributes no extra cycles.

**Propagation.** When the combined usage reaches one, that section acquires a 0.10 mm surface flaw. The test preset can supply a known initial flaw on the top surface at the first station. Each section can hold one crack. The display follows the most advanced crack by fraction of the local dimension. Opening loads increase local stresses according to the remaining area and section modulus. The extra elastic compliance uses a single weakened cell at the governing crack and caps the correction at half depth. It approximates an open notch even when the material calculation closes the crack in compression.

For crack depth a in metres, the opening indicator K = 1.12 σ √(πa) uses a tensile stress estimate bounded by the local hardening response. Each counted reversal above the assumed 2 MPa√m threshold adds ½ × 1.65 × 10⁻¹¹ × ΔK³ metres. The Paris coefficients use the steel comparison in [IIW-1823-07, Table 3.6-1](https://svv.cz/files/IIW182307FatigueRecomm20121017.pdf#page=91). The constant threshold simplifies the table’s dependence on stress ratio and crack depth. The tearing estimate adds 1.2 mm per further 1% effective tensile strain at the initiating point. Failure occurs on reaching the assumed toughness of 75 MPa√m, 12% local tensile plastic strain at the flaw or a crack through 70% of the dimension. K is an approximate indicator in extensive plasticity. The model does not resolve a three-dimensional crack front or mixed modes.

**Separation.** [separation.js](src/separation.js) splits each failed blade once. The mass fraction comes from integration of the tapered core and the hollow sleeve, separately scaled to their original part masses. The shank stays attached. The split removes the piece’s spin, linear momentum and orbital angular momentum from the vehicle. A carried pallet returns to the loose contact solver where the surviving blade can take additional load. A parked truck also releases its carried pallet at the current pose. There is no automatic second break.

[fragment.js](src/fragment.js) aligns the relaxed chord to its loaded direction about the loaded mass centre. Elastic energy dissipates at separation. The steel retains its permanent curvature. A compound rigid body shares the contact solver with the trucks, scenery, cargo, carts and other pieces. Fragmentation stops after one cut per blade. The roughness, visible crack opening and fracture sounds are illustrative. The drum gripper is excluded.

**Checks.** [Material tests](test/fractureSteel.test.js) compare a steady load and repeated reversals on a pre-cracked blade, as well as a collision without a seeded crack. Brief impacts are sensitive to sampling. The inclined-stop fixture broke the right fork at 240 TPS but only damaged it at 60 TPS. For the slower [preset comparison](test/fractureWorld.test.js), all three rates gave separation around 0.95 s and 0.21 m of lift. The detached steel weighed about 25.47 kg. The same lift with fresh steel produced permanent set with no separation. Tests also cover [load transfer](test/fractureSupport.test.js), [detached steel and pickup](test/fragment.test.js), [mesh continuity](test/crackArt.test.js), recovery, cab changes and isolated prediction copies. Run `python qa/fracture-browser.py` after building for the visible-control check.

**CSV.** Twelve fields per blade extend the existing engineering columns with initiation damage and fatigue, relative and absolute crack depth, station, break flag, K and Kc, face, cause, failure mode and depth at separation. Once the original tip is gone, its displacement is unavailable. The depth at break retains the last flaw size before the bar fills.

### Reproduce the checks

The [charging tests](test/charging.test.js) and [charge curve tests](test/chargeCurve.test.js) cover connection, discharge recovery, simultaneous charging, taper, interruption and cut-off. Run `python qa/charging-browser.py` to drive the offline build into bay 05, step off and reboard using the controls. [Parked-fork tests](test/parkForks.test.js) check both the visible steel and collision surfaces. [Blade checks](test/bladeContact.test.js) compare direct bending with independent beam calculations, push an 800 kg pallet, press a single blade into an angled stop and verify recovery at 60, 120 and 240 TPS.

Run `npm test` for the [full suite](verification/tests.log). The [handoff test](test/handoff.test.js) unloads the first salt pallet via a snowy plate, drives away, walks to R-02, boards, retrieves that pallet and places it on the top beam of aisle A at 60, 120 and 240 TPS. This route uses the control inputs and checks pallet identity and receipt counts across the change. The [fleet checks](test/fleet.test.js) cover distinct battery readings, cab changes, parked collisions, pallet pockets and prediction. The [walking checks](test/walking.test.js) cover pace, clearance and access.

Run `python qa/fleet-browser.py` after building and installing Playwright for Python and Chromium. Set `CHROMIUM` for a custom browser executable, `SOFTWARE_GL=1` to use SwiftShader or `LOW=1` for low graphics. The check drives the local HTML with a controlled animation clock and exercises the initial cab, all five trailer panels, map, walk, boarding, camera change, re-entry and restart. It does not measure real-time frame rates. Use `python qa/walking-pointer.py` to check the transition from captured mouse travel into first-person look, the guide and re-entry.

## Over-door pushback racking

Each of the 12 door bays has three lanes on three levels. Each lane has one cart and a fixed front position, for 108 carts and 216 nominal pallet positions in addition to the aisle stock. Lane 09-1-L starts occupied. The Pushback scenario also seeds 09-1-C with an ordinary 900 kg load. Both use the same stock bodies, wheel contacts and fork solver as the other lanes.

The reference design is the [3D Storage Systems two-deep handbook](https://www.3dstoragesystems.com/wp-content/uploads/2023/02/3DStorageSystems_Dynamic-Storage-product-specifications-handbook-2deep-pushback.pdf). Its drawings show the low-profile cart, steel wheels, rail attachments and lift-out protection. The manufacturer's [components and photographs](https://www.3dstoragesystems.com/pushback-racking-features-and-benefits/) distinguish the centre stop, end buffers and safety tabs. The simulated layout combines these references with a three-level dock layout. The exact manufacturer and dimensions of the installation are unknown.

| Quantity | Model value | Basis |
| --- | ---: | --- |
| Rail gradient | 1 in 32, about 1.79° | Handbook recommendation |
| Rail centres | 812.8 mm | Handbook |
| Cart width / deck height above beam | 898.525 / 122.2375 mm | Converted drawing dimensions |
| Front beam undersides | 3.14, 5.01 and 6.88 m | Layout estimates |
| Lane spacing / track length | 1,400 / 2,489.2 mm | Model layout |
| Travel / rise over travel | 1,208 / 37.7 mm | Fitted to the simulator's 1,200 mm pallets |
| Cart mass / wheel spacing along rail | 68 kg / 990 mm | Estimates |
| Running diameter / flange diameter | 50.8 / 63.5 mm | Estimates |
| Side play per side / vertical tab gap | 3.97 / 4 mm | Estimates |
| Cart centre lip / fixed stop projection | 19.05 / 25.4 mm | Estimated above each bearing surface |
| Uplift threshold per tab | 4.5 kN | Assumed failure rule for the simulation only |

**Clearance.** The front beam spans the whole door. Truck contacts use the mast stages, backrest, guard and carried load. The 4250 has a 2.108 m collapsed mast and a taller overhead guard. The 7500 has a 3.327 m collapsed mast, 187 mm above the first beam underside. The 4250 can drive into Dock 02 with low forks. Raising the backrest or mast far enough blocks entry. The door and trailer retain their own lower clearances.

**Roll and retention.** The solver applies gravity to a rigid cart and solves individual normal and lateral contacts. A rolling coefficient of 0.00875 plus the grade gives about 4% of gross weight as the steady uphill force, consistent with the [manufacturer's guide to push force](https://www.3dstoragesystems.com/pushback-racking-faqs/). The free return acceleration is about 0.221 m/s². Wheel spin follows cart speed on contact and decays after lift-off. The first pallet bears on the moving frame. The centre lip catches its bottom edge. The next pallet bears on the two fixed rails behind the two front stops. When an occupied lane settles the bodies sleep together to prevent numerical creep. Contact wakes the group again.

**Loss of support.** Each tab engages only where it overlaps a fixed angle. The normal impulse per tick divided by elapsed time sets its load. When that exceeds the assumed threshold, the tab ceases to restrain uplift. Wheel support can be partial. When both flange guidance and retention are lost, the free cart keeps its linear and angular momentum. Its members, wheel envelopes and intact tabs can collide with the rack, forks, cargo and floor. Its pose persists through cab changes and worker snapshots. Rack steel stays rigid. The simulation approximates the off-track wheels with oriented collision boxes and omits bearing inertia, weld deformation, fatigue and progressive steel failure. Dimensions and contact tolerances describe this model only.

**Verification.** The [putaway cycle](test/putaway.test.js) checks the four runner corners, full withdrawal and retrieval, pallet identities and loaded return. [Rail checks](test/rail.test.js) compare return with the analytic trajectory and distinguish a lip catch from lift-clear. [Cart checks](test/pushback.test.js) cover all 108 lanes, partial support, falling, ground contact, a prediction snapshot and a cab change. [Underpass checks](test/dockClearance.test.js) include a loaded exit, raised-carriage and mast strikes, and a full-speed approach on dry concrete and snow. All four groups run the dynamic scenarios at 60, 120 and 240 TPS. Run `python qa/pushback-browser.py` to check the offline preset, cameras and side view in Chromium.

| Subsystem | Files in src |
| --- | --- |
| Layout, hardware dimensions and fixed collision shapes | pushSpec.js, geometry.js |
| Moving carts, contacts and resting state | pushback.js, physics.js, stock.js |
| Frames, lane labels, wheel assemblies and tabs | pushFrame.js, pushArt.js, depot.js |
| F4 lane view, presets and controls | pushReadout.js, settings.js, main.js |

## Steering wheels and stops

The **5500** defaults to an estimated three turns lock to lock, or 1½ from centre. Its ratio is 3π / 1.52 radians of handwheel rotation per radian of steering. The cab disc and overlay accumulate rotation beyond the drive tyre’s ±1.52 rad limits. Reversing the input immediately steers away from the stop, regardless of how far the disc has turned. The [five steering LEDs](test/pickerSteeringLed.test.js) follow the tyre angle throughout.

The reach truck defaults to **six full revolutions between steering stops**, or three from centre to either side. Select **7500** in Setup, start the run and hold **Shift + A** until the overlay says **LOCK**. Reverse with **Shift + D** and count six passes of the spinner up to the opposite lock. Press **6 → Console → Operator view** to watch the same motion on the 3D wheel. The yellow dot always shows axle angle.

The operator counted six turns while steering slowly. The model uses that same gearing at all input speeds. The steering gauge spans −1.52 to +1.52 radians. The exact ratio is 6π / 1.52 radians of handwheel rotation per radian of steering. Each partial turn is proportional. A/D and USB keep their steering rates. Dragging the wheel directly applies the measured gearing, so one full revolution changes steering by about 29.03° until a stop. Keeping an input held after LOCK can spin the wheel further. Reversing immediately turns the axle back.

The **4250 crank stops physically in both directions**. Holding a key or continuing to drag at full lock adds no extra rotation. The first movement in the opposite direction moves the crank and steers the truck immediately. This also applies to the 4250 in Trailer. The keyboard rates and the steering-based travel speed limits are unchanged.

**Setup → Lock-to-lock turns** adjusts the 5500 and 7500 independently. The 4250 uses **Steering wheel ratio**. The 4250 keeps the previously saved ratio or starts at 3.25:1 in the interactive simulator. Each truck remembers its last applied setting where browser storage is available.

For all three trucks the [spinner sweep](qa/spinner-sweep.mjs) tracks the knob drawn on the canvas and a point measured on the 3D spinner cap. It unwraps their motion at each simulation tick and checks alignment, steering angle, direction and cumulative revolutions. It covers slow and normal steering plus direct wheel rotation at 60, 120 and 240 TPS.

## Display and fork camera on the 4250 and 7500

Press **1** for the cab or **6 → Display** for a close-up. Use **O** to change trucks. With the camera in the top right, the compact layout keeps lift, load, battery, voltage, steering, speed and tilt visible. The speed triangle fills horizontally in white at the same rate in both directions. At half ground speed the white bar spans half the width. The full scale is the model’s unrestricted top speed, 12.874752 km/h for the 4250 and 12.9 km/h for the 7500. Both read 12.9 km/h to one decimal place. A lower active limit leaves this scale unchanged.

| What the truck is doing | What appears on the left display |
| --- | --- |
| Stopped or moving below the cutoff with the inner mast down | Live fork preview. Tap the image or press **K** to fill the display. Repeat to return to the preview. |
| Travelling at or above the cutoff in either direction with the inner mast down | Instruments only. Slowing restores the preview, even after manual enlargement. |
| Inner rails moving out or extended, including changeover at 1.395 m on the 4250 and 2.083 m on the 7500 | Full-screen camera at any speed. This overrides manual selection until the inner rails return. |

Use **Cab → FOV** or **Setup** to change **Hide preview at**. The 3.0 km/h default is an estimate based on the workplace description. The slider covers 1.0–6.0 km/h in increments of 0.1 km/h. **Separate fork monitor** restores the dedicated camera on the right and the full instrument layout on the left. On the 4250 this second display hangs from the right side of the overhead guard. In either dual-screen cab **K** cycles normal, large and off. The browser remembers these settings where local storage is available. In Mouse Y mode, use **K** so the mouse buttons remain available for fork movement.

### 4250 rear blue spot

The [twin lenses](src/dockGuard.js) share an optical axis angled down and slightly inward from the left side of the overhead guard. Their aim point on flat concrete is 3.4 m behind the bumper. The distance and beam spread are simulator settings chosen for visibility.

The [projector](src/dockSpot.js) casts a grid of 169 rays from the lenses onto the current slab, drain, leveller or trailer bed. Each ray checks nearby fixture, parked vehicle and stock collision shapes for obstructions. The visible patch follows the surface with a small rendering offset. It simulates a floor light only. An obstacle masks the patch without receiving a second projected image on its face. Charging, loss of traction power and leaving the cab switch off the lenses and projection.

### 7500 mast camera

The [lens and guard](src/reachCamera.js) sit on the lifting frame at the mast. They follow lift and mast sway. The [blue pallet bumper](src/reachAssembly.js) moves with the fork slide, so extension, tilt and side shift change what the camera sees. The guard and bumper each have their own contact shape. Picking up a pallet leaves the lens in place. Its centre stringer and boards can obscure the view.

The estimated optical centre lies on the truck centreline, 344 mm behind the heel and 25 mm below the blade top with the forks level and retracted. The live cab preview, enlarged picture and separate display share this position. The green reference lines indicate the height of straight, level tips at the current reach and installed blade length. Their ticks mark the tips with side shift centred. **Fork camera follows tilt** rotates the view around the lens when enabled. The default picture stays level relative to the truck.

**4 · Forks** uses the monitor’s optical centre, 52° vertical field of view and tilt setting on both trucks while the forks are empty. The 4250 camera travels with its slide. The main viewport renders directly at its own resolution and aspect ratio, even when the cab monitor is hidden. Only the in-cab screen shows the green guides and optional 0° indicator. With cargo on the forks, the assisted 72° view travels with the fork frame and moves beside a seated load.

## Orbit in a rack aisle

[Orbit](src/aisleOrbit.js) uses the truck’s current heading and the position of the camera target relative to the rack rows. With the 5500 at 2.75 m lift beside a rack, the camera looks down at 47.6° from about 28° off the fork axis. It moves across the aisle for the opposite rack. The camera holds its angle through the centre crossing while the truck stays aligned. Turning across the aisle restores the original scene preset.

The default camera stays below 10.30 m while aligned. As lift increases, the camera moves farther along the row to make room for the mast. The usual wall and rack collision checks still apply. Dragging or zooming takes manual control until the next Orbit reset.

## Automatic cab view

[Cab profiles](src/cabProfiles.js) store FOV, automatic turn, forward and reverse trigger speeds and cooldown by truck. The 7500 defaults to 95° vertical FOV and the other two cabs default to 90°. Explicitly saved angles are retained until Reset. The 7500 and 4250 start at 1.5/3.0 km/h forward/reverse. Their previous shared settings carry over. On the 5500 the previous on/off and cooldown choices carry over, with new lens and speed defaults. Home and a return to tractor travel restore the offset. Z centres the closer console view. The forks-first view still frames the bare tips.

The [walking camera](src/view.js) uses a fixed 87° vertical field of view across the fleet, independent of cab settings and temporary zoom.

[Travel views](src/cabTurn.js) use the following camera positions matched to the operator screenshots. Offsets refer to the centre of the manual lean controls. The downward angles are measured from horizontal at each truck’s default vertical FOV.

| Truck | Right | Up | Back | Looking down |
| --- | ---: | ---: | ---: | ---: |
| 5500 facing the power unit, forks up to 0.34 m | 105 mm | 100 mm | 18 mm | 22.1° |
| 5500 facing the power unit on open floor, forks at 4.77 m and above | 90 mm | 0 mm | 0 mm | 57.9° |
| 7500 facing the forks | 107 mm | 158 mm | −94 mm | 34.6° |
| 4250 facing the forks | 0 mm | 0 mm | 0 mm | 20.8° |

The 5500 faces the opposite way in the truck frame, so right and back reverse with it. Its forward view rises with the platform. With automatic turns enabled, a cubic smoothstep interpolates between the two postures using fork height. On open floor the downward tilt levels off at 4.77 m of lift (4.884 m at the platform). The same mapping runs in reverse as the platform descends. Manual aim, lean, rack checks and the view towards the forks take precedence. On the 7500 the eye is 72 mm right of the chassis centreline and 2.070 m above the chassis reference. The view turns 7.6° left towards the mast. This higher, forward stance frames the display, the front of a low bare pallet and the top of the steering wheel at the default lens. Extension, tilt, cargo and the load backrest can still obstruct the edge. At narrower fields of view, the initial downward angle decreases to leave room for the rising forks. The 4250 keeps its eye position beside the right pad and turns 3.3° left to frame the mast and instrument panel.

**5500 alongside a rack.** The camera uses the platform centre, the truck heading and the ends of both rack runs to identify the near side. The camera starts to favour the nearer rack at 0.30 m off the aisle centreline and reaches the full offset at 0.88 m. The effect fades over the last 1.35 m of each run and as the truck turns from 7° to 20° away from parallel. The view works with the wire switch in either position. The side glance blends in over 0.34 to 1.72 m of fork lift. At 5.43 m fork height (5.54 m on the platform display) and the reference screen width, the left glance is 20.9° left and 39.8° down. The right glance is 19.5° right and 33.5° down. Narrow screens turn further towards the shelf.

**5500 reverse step.** The driver looks straight along the forks as the eye settles up to 240 mm from centre on the tether side or 210 mm on the other side. A narrow portrait lens limits the step to leave room for the far tip. The head follows the turn over the whole arc, dipping 12 mm and shifting 35 mm away from the console at mid-turn. These distances are visual estimates. Only the camera moves. The operator mass and the simulated truck balance stay unchanged.

**Follow pallet edge or fork tips** starts as both fork undersides clear the normal eye line. Follow blends in over 255 mm. On the 7500 the operator leans back and to the right. The nominal eye moves from 72 to 98 mm right of centre, with a minimum of 82 mm right for the fully engaged sightline search. The same lateral preference applies when placing a pallet and withdrawing the bare forks. At full lift the nominal rearward movement from the travel stance is 162 mm on the 7500 and 68 mm on the 4250. The view leaves space below the working edge for the display. Narrow fields of view give priority to the tips or edge.

The camera favours a steady posture while lifting and makes finer corrections through gaps in the guard as motion slows. New visibility checks retain the current head and gaze velocity. The mast, guard and load can still block the view. Drag to look or lean manually. That pose holds until an operator lift or lower command moves the carriage, or **Home** resets the view. Disable Follow in **Cab → FOV** or **Setup** to stay in manual control.

## Travel acceleration

The 7500 and 4250 use a signed speed reference upstream of the wheel and battery solvers. Medium and Soft limit its rate of increase according to speed and load. Hard uses the previous lever response. Height and reach can further limit the rate. See the [measurements and supporting documents](qa/acceleration.md) for test conditions, fitted curves and assumptions.

## Coasting and plugging

On the 7500, 4250 and 5500, easing off sets a lower travel target immediately. The [drive controller](src/physics.js) starts a renewed request from the speed already attained, even when the handle is still returning. At tight steering angles the rear pivot travels mostly sideways, so the controller uses path speed for its magnitude and signed longitudinal speed for direction.

A lower same-direction request uses the selected coast limit until the truck catches the target. [The wheel solver](src/wheels.js) retains that target throughout the coast. Torque falls as the wheel approaches it, then the motor can supply just enough power to hold speed. A complete release still targets zero. Only full releases start the distance meter. The HUD and drive-state field also show partial coasts.

For a normalised opposite request of magnitude *a*, the estimated total retarding force limit is **C + a × (F − C)**. F is the model’s full plug limit. C is the current coast force limit bounded by F for the low-speed handoff. The calculation uses the commanded input after the mouse response curve or USB calibration. Shift and touch Fine scale it by the ratio of fine travel speed (up to 0.55 m/s) to the current speed cap. The 4250 and 5500 retain F = 10,300 N. The 7500 uses the current map below. The linear response is a simulation assumption. The [historical measurements](verification/release-2.9.9.md) show how stopping time varies with traction, direction and load.

The 4250 divides effort between its drives after projecting travel into each wheel’s rolling direction. The 4250 and 5500 use 4,300, 3,000 and 1,850 N for Short, Medium and Long. Their brief 7,400 N Short return phase continues to decay even with the lever held partway. Automatic speed limits retain braking authority above the cap, with a 0.025 m/s allowance for small path-speed differences on turns during partial roll-off. Deadman, power loss, tip and wire-loss stops take priority.

## 7500 traction control

The [controller](src/reachTraction.js) has two separate jobs. First it limits the torque requested for the initial weight transfer. Then it checks whether the drive is spinning. The contact solver continues to use the surface, moisture, tyre load and combined friction limit to determine the motion. The new detector never reads those values, the true contact slip or the truck’s true velocity.

**Initial command.** Let L be indicated payload divided by 2,041 kg, clamped to 0–1. The scale is a proxy for a hydraulic load signal. For retracted forks below 0.60 m, F is 7,200 − 1,200 L newtons while braking forks-first travel and 7,900 − 700 L in the other direction. Traction on take-up uses 7,400 N minus 275 L for a power-unit-first command. The factors are simulator calibration. Fork height and extension reduce that envelope. The optional travel-limit override bypasses height and extension derating during propulsion and retains the payload adjustment. Lever plugging, coast, automatic plugging and spring lock remain separate.

**Sensors.** Each physics step uses the previous completed drive and load-roller encoder readings, drive steer angle, a rounded torque-current channel, indicated load and nominal truck dimensions. At radius r and encoder speed n in rpm, tread speed v = πrn/30. The difference of the front roller speeds divided by track width estimates yaw rate. Their mean gives forward speed. The controller projects these onto the rear drive’s rolling direction with the wheelbase and its lateral offset. This accounts for normal wheel speed differences in turns. The estimate can drift during lateral sliding or when a load roller lifts.

**Load estimate.** The motor command supplies a signed torque-producing current estimate rounded to 1 A. At 30 N per amp, force less the equivalent rotating mass times tread acceleration estimates the resisting force. This includes rolling losses. The controller filters both this estimate and excess wheel acceleration with a 35 ms time constant. Excess acceleration compares the drive encoder with motor force divided by estimated moving mass. The detector remains defined through zero rpm.

**Recovery.** The rapid breakaway test requires powered overspeed above 0.12 m/s relative to the projected reference, with over 1.5 m/s² excess acceleration, a rotating shaft and measurable opposing load. With an active acceleration ramp, a powered shaft can also trigger the observer when the speed difference exceeds both 0.22 m/s and 15% of tread speed under measurable load. This catches gradual slip that builds below the original acceleration threshold. A brief event can clear by itself. After 0.18 s of persistent spin the allowed motor effort falls towards half the estimated resistance with a 0.30 s time constant. The controller waits 80 ms below 0.045 m/s speed error before increasing torque. The recovery ramp allows a small rolling difference and responds to renewed overspeed, increasing by at most 3,200 N/s. No code snaps the wheel back to ground speed.

**Instrumentation.** [Motor est.](src/tractionMeter.js) approximates AC current magnitude with perpendicular field and torque-producing components. The assumed running field is 78 A. Pack current is the simulated DC draw after motor, auxiliary, hydraulic and regeneration terms. The live CSV appends `traction_state`, `traction_limit_pct`, `motor_est_A`, `motor_load_est_N`, `encoder_error_mps`, `excess_accel_mps2` and signed `motor_iq_est_A`. The 4250 and 5500 leave these fields empty. The [evidence and reproduction notes](verification/release-3.0.3.md) explain the calibration and its limits.

## 7500 coast settings

Releasing the travel control sets the motor speed target to zero. [The coast profile](src/coast.js) limits the retarding force at the drive tread. Tyre resistance, wheel slip and the truck’s moving mass determine the resulting path and time. The 5500 and 4250 keep their previous coast settings.

| 7500 profile | Force limit at the drive tread | Basis |
| --- | ---: | --- |
| Short | 3,000 N | Reuses the 2.9.6 Medium response, including the handle return. |
| Medium | 710 N | Calibrated to a reported 5.6–6.1 s from 6 km/h to a stop with empty forks. |
| Long | 50 N | Estimate for a near-free roll. Tyre resistance accounts for most of the slowing. |

At or below 0.025 m/s the drive restores the 11,500 N holding limit. Once the 7500 is holding at rest, brief disturbances below 0.12 m/s at the tread and wheel contact retain that limit. This keeps the truck from switching into Long coast when a stationary operator extends a pallet against another load. The tyres can still slip. Powered travel, plugging and the deadman brake have separate torque controls.

The [measurement runs](verification/release-2.9.7.md) include both directions at 60, 120 and 240 physics steps per second. Press **V** to compare results in the simulator. The coast meter stops timing at 0.09 km/h, just before **Ground** rounds to 0.0 km/h.

## 4250 steering speed limits

The 4250 reads the actual rear wheel angle and the **Ground** value at the far left of the driving panel. Ground speed measures horizontal motion at the rear steering pivot. The drive-wheel tread speeds can differ greatly in a tight turn, even reversing on the inside wheel.

| Wheel angle either way | Default ground speed cap |
| --- | ---: |
| Below 8° | 12.9 km/h |
| From 8° to below 25° | 8.0 km/h |
| From 25° to below 40° | 5.0 km/h |
| 40° and above | 4.0 km/h |

The 4250 first converts the normalised throttle magnitude to a speed using the straight-line maximum of 12.874752 km/h. The target is the lowest of that request, the current steering cap and the height cap. Fine mode uses a 1.98 km/h range. At half throttle the normal request is 6.437376 km/h. The three reduced bands therefore give 6.437376, 5.0 and 4.0 km/h. The mouse readout reports the throttle percentage after the response curve. Plugging strength follows the opposite input even when the speed request is capped.

The three angles and reduced speeds are simulator estimates. Change them in **Setup → Steering speed limits**. Each crossing starts a 1.5-second eased transition from the current limit, including when straightening or reversing a turn before the last transition ends. The lower of the height and steering limits applies in both travel directions. The drive and tyre model still determines actual acceleration and braking, so brief overshoot and small speed differences can occur. Turning off **Travel limits by height and steering** disables both limits for experiments. The 7500 retains its own travel controls.

## Cab and joystick

**On either truck**, press **6 → Joystick → Isolate** to look at the red finger switches. The same handle, pivots, materials and three detail levels are installed on both vehicles. The 4250 retains its angled mounting and sideways stance. On the 4250, **E** depresses the upper switch and **Q** depresses the lower one, even in paused inspection. Neither switch sends a hydraulic command. On the 7500, **E** extends and **Q** retracts the reach mechanism.

**On the 7500**, choose **Console → Operator view** to look down at the curved grip, spinner, writing shelf, ignition, central panel and secondary grip. **Footwell** shows the left deadman pedal. Press **Space** while running to see the released pedal rise. Select **Data plate** for a head-on view. **Display** shows the live upper instrument cluster. The fork camera shares this screen by default.

The [7500 cab notes](verification/7500-cab-references.md) distinguish the workplace footage from model-family photos and estimated positions. The [4250 cab notes](verification/4250-cab-references.md) cover the operator position, angled console and grip mounting. The exterior shells, wheels, forks, mast, carriage and driving physics retain the previous design.

## Inspect the Dockstocker

Press **6** or click **Inspect**. Select a view directly or press **6** again to move through all ten. Drag to orbit, right-drag to pan, scroll to zoom and double-click to reset the current view. **U** hides the instruments, **P** pauses the simulation and **Esc** returns to Orbit.

| View | What to try |
| --- | --- |
| Truck | Turn the truck over to see the roller bed and rear steering yoke. Use **Covers off** to remove the cowl, battery gates and insulating cover. |
| Steering | Steer with **A / D**. Watch the chain engage the sprocket and pull the rear wheel carrier around its vertical axis. |
| Drives | Turn off **Isolate** to see the front wheel motors between the cowl and mast. Use **W / S** to rotate the wheels. |
| Mast | Use **↑ / ↓** to follow the sheaves, guides, cylinders, four lift-chain paths and hose runs through the changeover. |
| Tilt | Use **Z / X** to watch the two rams move between their pins. The readout gives the distance between the eyes of the left cylinder. |
| Carriage | Use **← / →** to move the carrier through 204 mm of total travel. Turn on **Isolate** to see the guides and fork hooks. |
| Joystick | Try travel, lift, shift, tilt and horn. Choose **Isolate** and press **E / Q** to move the red switches. |
| Body | **Covers off** exposes the battery and upper drives. **Internals** isolates the traction pack, power electronics, hydraulic pump, reservoir and valve bank. |
| Console | Compare the steering crank, control handle and elbow rest from above and from the driving position. |
| Display | Tap the preview or press **K**. Lift through 1.395 m to see the camera take over. |

The load and warehouse disappear from the inspection view but continue to affect the simulation. Pause before leaving a truck unattended. To study the loaded carriage, select a load in **Setup**, keep the standard forks and press **R**. Select **Carriage** and hover over a bar diagram for the estimated stress at that station. The pressure readout estimates static holding pressure in the active tilt chamber.

## 4250 model assumptions

- The published 889 mm free lift is the point where the backrest reaches the 2,108 mm closed mast height. The estimated hydraulic changeover is at 1,395 mm. The inner rails travel 3,380 mm, with the intermediate section travelling half that distance. At full lift, the fork surface is 4,775 mm high and the backrest reaches 5,994 mm.
- The C40 blade is 38.1 mm thick before the taper. The separate 7500 blade is 44 mm. Each gauge feeds the visible mesh, contact shapes, bending stiffness and mass distribution. The hook area of the 4250 uses a reconstructed 44 mm shank.
- The trunnion axis, cylinder pins, rail positions, mass centres and carriage velocity share a transform. Mast sway is a damped two-axis approximation. The steel channels remain rigid. Major collision surfaces use simplified shapes, with separate contacts along each blade.
- The 4250 uses its own upper and lower fork bar geometry, 33 stress stations per bar and an estimate of the moment about the two tilt pivots. The underlying static solution and its limitations are in [the fork bar study](test/strain-study/4250.md).
- The dimensions and hardware sources are in [the 4250 reference notes](verification/4250-references.md). The hidden equipment, mounts, chain routing, control positions, individual masses, stiffness and hydraulic details are estimates. The grip assembly is shared across both trucks. Rigid subassemblies are grouped for drawing. Individual motor windings, valve internals, seals and every fastener are outside the reconstruction.

The tests measure consistency within this simulator. Sampled clearance checks cannot cover every combination of travel, tilt and deflection. The model cannot determine service settings, safe capacity or real machine clearances.

## 4250 source map

| Assembly | Main files in src |
| --- | --- |
| Complete truck and model switching | dockstocker.js, truck.js |
| Chassis, electrical equipment and hydraulics | dockBody.js |
| Twin drives, rear wheels and steering chain | dockGear.js |
| Triplex, reeving, tilt and sideshift | dockMast.js, dockTilt.js, dockCarriage.js |
| Guard, station and control handle | dockGuard.js, dockCab.js, dockHandle.js, handle.js, reachButtons.js, cab.js, tiller.js |
| Motion, mass, sway and contacts | spec.js, inertia.js, mast.js, geometry.js, bearing.js |
| Fork sections and stress | flex.js, bladeContact.js, bladeReadout.js, forkmesh.js, pickerStress.js, barLoad.js, dockStress.js, dockModes.js, dockBasis.js |
| Steering speed governor | dockSpeed.js, physics.js, snapshot.js |
| Instruments, fork feed and automatic lean | reachDisplay.js, cab.js, cabSight.js, sightSolver.js, sightWorker.js |
| Inspection camera and controls | walkaround.js, view.js, main.js, template.html |

## Keyboard steering response

**A/D can unwind the steering up to 30% faster.** Turn right with D and hold A to steer back toward centre. Keep holding A to turn left. The 7500 and 5500 ease through straight ahead before accelerating into the next turn. The same rule applies on either side, in forward or reverse. The steering limit stays at ±1.52 rad (±87.1°). In Hold mode the steering angle stays put when you release both keys. The steering disc, mouse, USB controller and centring functions keep their own responses.

Press **V** for Wheel speeds. The teal curve shows the maximum rate for turning further. The amber curve shows the maximum rate toward centre. The two dots follow the speed measurement for the selected truck. The highlighted row identifies the active direction. The percentage compares the normal turning rate with its stationary value. Shift multiplies both rates by 0.35.

### 7500 Reach response to ground speed

The Reach uses the **Ground** reading from the last physics step. This is horizontal speed at the centre of the steering axle, including sideways motion. The limit is the same in either travel direction. Spinning or locking the drive tire has no direct effect on it.

For speed v in km/h, the following ceilings apply in radians per second once the ramp finishes and before the wheel slows near straight ahead.

```
Turn further     R(v) = 1.6 × [0.40 + 0.60 / (1 + (v / 9)²)]
Toward centre    1.3 × R(v)
```

| Ground | Turn further | Toward centre |
| ---: | ---: | ---: |
| 0 km/h | 91.7°/s | 119.2°/s |
| 6 km/h | 74.7°/s | 97.2°/s |
| 9 km/h | 64.2°/s | 83.4°/s |
| 12.9 km/h | 54.7°/s | 71.1°/s |

The 9 km/h scale and 40% asymptote are simulator tuning choices. At the same steady speed with the wheels rolling straight, the Reach retains more steering speed than the Dockstocker.

### 4250 Dockstocker and 5500 Order Picker response to drive speed

Let r be the simple moving average of absolute drive rpm. Every physics step adds one sample and removes the oldest. At 60, 120 or 240 TPS the window contains 60, 120 or 240 samples respectively. It always spans one simulated second. A fresh start or recovery fills the history with zeroes. The 5500 uses its single drive wheel. For the twin-drive 4250, each sample is the mean of the two front drive speeds in absolute rpm. Opposite directions therefore contribute equally. A locked wheel adds zeroes even if the truck slides.

These maximum rates apply after the ramp and away from the centre slowdown, in radians per second.

```
Turn further     R(r) = 1.6 × [0.25 + 0.75 / (1 + (r / 100)²)]
Toward centre    1.3 × R(r)
```

The scale of 100 rpm and the 25% asymptote are simulator tuning choices. Both curves are smooth at zero and have no speed thresholds.

| One-second average | Turn further | Toward centre |
| ---: | ---: | ---: |
| 0 rpm | 91.7°/s | 119.2°/s |
| 50 rpm | 77.9°/s | 101.3°/s |
| 100 rpm | 57.3°/s | 74.5°/s |
| 200 rpm | 36.7°/s | 47.7°/s |

### Short taps and centre crossings

**7500 Reach and 5500 Order Picker.** A/D and the mobile steering arrows start at 8% of the normal rate. At rest, a 50 ms tap from straight moves the axle 0.37° and a 100 ms tap moves it 0.73°. Up to 6 km/h, the first 100 ms stay at 8%. A fresh turn then builds speed with a cubic smoothstep on the Reach and a linear rise on the Order Picker. At cruising speed, both trucks hold 8% for 125 ms and rise linearly to the existing steering limit at 900 ms from the press. Ground speed controls the timing throughout the hold. When unwinding, the request still rises along a smooth curve to 130% at 450 ms on the Reach and 550 ms on the Order Picker.

**7500 lock-to-lock sweep.** With a key held, the steering passes straight without a pause. At rest the return shoulder begins 14° from centre at 119.2°/s. The two sides meet at a point at 35°/s. The outward curve levels off at 91.7°/s by 18°. The angle follows the axle, even after turning the handwheel past its stop. Ground speed and Shift scale the whole curve. A brief correction that reaches zero within the first 100 ms stops there for the remainder of that tap window.

In src/reachSweep.js, let u = max(0, 1 − |angle| / width). The fraction of the drop from the maximum rate to the centre rate is 0.75u^3.25 + 0.25u^20 on return and 0.81u^3.75 + 0.19u^40 on departure. Both slope and curvature reach zero at each outer shoulder. The simulator integrates the inverse rate at 0.005° intervals, then advances through that table without rounding to an angle grid. The 35°/s minimum is instantaneous. A single tick may span both sides and report a higher average.

Regenerate the [interactive comparison](verification/steering-preview.html) with `node qa/steering-preview.mjs`. Run `node --test test/reachSweep.test.js` for the shoulder, timestep and symmetry checks, or `node qa/steering-sweep.mjs` for moving reversals.

**5500 approaching straight.** Let A be the absolute angle remaining. Over the last 6°, the return rate is limited to a fraction √(0.08² + (1.30² − 0.08²) × A / 6°) of the normal rate. At constant travel speed, this gives constant angular deceleration once the limit takes effect. The 8% minimum lets small taps reach exactly zero. The simulator splits a tick at the point where the rising request meets the limit and again at straight.

**5500 holding through centre.** The wheel pauses exactly at zero. A key release in Hold mode leaves it there. Keeping the key down starts the opposite turn with a smooth rise from zero to the normal rate. A short tap that reaches centre waits out the rest of its first 100 ms before it can enter the opposite turn.

| Ground speed | 7500 fresh press to full rate | 5500 fresh press to full rate | 5500 pause at 0° | 5500 rise after pause |
| --- | ---: | ---: | ---: | ---: |
| 0 km/h | 300 ms | 300 ms | 40 ms | 100 ms |
| 6 km/h | 425 ms | 425 ms | 50 ms | 130 ms |
| 10 km/h | 804 ms | 900 ms | 59 ms | 156 ms |
| 12 km/h and above | 900 ms | 900 ms | 60 ms | 160 ms |

For absolute ground speed v in km/h, let S(x) = x²(3 − 2x) with x clamped to [0, 1]. The baseline timing uses b = S(v / 12). The blend for fresh turns is w = S((v − 6) / (V − 6)), with V = 12 on the 7500 and V = 10 on the 5500. The total time in milliseconds is (1 − w)(300 + 250b) + 900w, including the initial 100 + 25w ms at tap speed. The 7500 also blends from smoothstep to linear with weight w. These timings are simulator tuning choices.

The 5500 still pauses for (40 + 20b) ms at straight and accelerates over (100 + 60b) ms with a cubic smoothstep. The simulator stores progress through each interval so changing ground speed or holding Shift never restarts the curve. Drive wheel spin can affect the 5500 rate ceiling independently of this timing.

Shift scales the rate by 0.35. Releasing or reversing the key clears the catch and the rise. Direct handwheel input, wire guidance and auto-centring have their own responses.

**4250 Dockstocker.** The original ramp starts at 12% and reaches full rate in 550 ms. A second smoothstep adds up to 30% between 100 and 550 ms when moving toward centre. At rest a 50 ms tap moves the steering angle by 0.58° and a 100 ms tap by 1.34°. If the steering crosses centre during a physics step, the remaining time uses the ordinary rate with the same key duration.

The keyboard input queue in src/steeringKeys.js integrates the ramp over the active portion of each step. The wheel solver records its result after each step for use in the next command. The history and curve are implemented in src/steeringRate.js. The stability forecast advances a separate copy of the history. Run `node --test test/steeringKeys.test.js test/steeringRate.test.js test/unwind.test.js` for targeted checks.

## Explore the 7500

- Press **1** for Cab, **2** for Orbit, **3** for Overhead, **4** for Forks on the 7500 and 4250 and **5** for Blades. The 7500 defaults to 95° vertical FOV and the 4250 to 90°. The 7500 looks down across the controls from just right of the mast centreline. Steering starts with auto-centring off. Press **Y** to change it or **F** to centre.
- Press **6** with the 7500 active to see the underside. Press it again to cycle through the baseleg, joystick, body, complete truck, console, footwell and display. The first three views offer **Isolate**. Use **Esc** to return to the warehouse in Orbit.
- Drag to turn the inspection camera, right-drag to pan, scroll to zoom and double-click to reset the angle and framing. Press **U** for a clear view.
- The warehouse and load are hidden during inspection. The simulation keeps running until you press **P** to pause. Use **A** and **D** with the simulation running to watch the drive unit, centre rocker, steering links and caster turn together.
- In Joystick view, try **W/S** for travel, **↑/↓** for lift and lower, **E/Q** for reach, **Z/X** for tilt, **←/→** for side shift and **B** for the horn. These are live truck controls. **J** toggles mouse travel. The controls panel lists the other commands.

## Build and test

Use Node.js 24 and npm in this directory.

```sh
npm ci
npm run build
npm test
node qa/steering.mjs
node qa/spinner-sweep.mjs
node qa/handle.mjs
node qa/dock-clearance.mjs
node qa/reach-clearance.mjs
node qa/dock-ground-speed.mjs
node qa/sight-motion.mjs
node qa/sight-motion.mjs --down
```

The build writes offline HTML launchers for 60, 120 and 240 physics ticks per second. ReachLab.html is the 240 TPS launcher. The audio and model data, fonts and renderer are packaged into each launcher.

The browser check and both static exports also use Python Playwright and Chromium. Run the following from the source root. Set the CHROMIUM environment variable if you use a system browser for the check. Pass the same executable path as an optional argument to the export script.

```sh
python -m pip install playwright
python -m playwright install chromium
python qa/quick-start.py
python qa/support-browser.py
python qa/spinner-browser.py
python qa/display-browser.py
python qa/dock-display-browser.py
python qa/sight-browser.py
python qa/dock-browser.py
python tools/dock-glb.py --truck 4250 > verification/4250-export.log
python tools/dock-glb.py --truck 7500 > verification/7500-export.log
blender --background --factory-startup --python-exit-code 1 --python qa/dock-blender.py -- 4250
blender --background --factory-startup --python-exit-code 1 --python qa/dock-blender.py -- 7500
```

The two display checks drive each truck in both directions through the cutoff, lift through the changeover, try touch and keyboard controls and switch to the separate camera. The broader Dockstocker check opens the built HTML, cycles the inspection tools, applies a 1,100 kg load at maximum lift, tilt and sideshift, tests each camera, switches between trucks and opens the trailer scene. The export script writes ReachWorks-4250.glb or ReachWorks-7500.glb according to the truck selected. The Blender check compares imported mesh and face counts with the export manifest and verifies the truck root and dimensions. The exporter expands repeated links and omits floor shadows. Baked parts that move together share surfaces. Editing the source preserves control of the original component dimensions.

The [ascent](verification/sight-motion.log) and [round trip](verification/sight-cycle.log) checks use the live hydraulic model, both truck meshes and the local sight solver. They sample an open aisle at 60 frames per second, 1280 × 800, 77° and normal zoom, with bare forks and a 1,100 kg pallet. The highest measured eye acceleration across the four ascents fell from 34.12 m/s² in the [2.6.3 baseline](verification/sight-baseline-2.6.3.log) to 0.84 m/s². The entire display glass projected inside the camera frame during all four ascents. Projection alone cannot detect occlusion. Separate ray checks count visible targets, and browser checks exercise the rendered cab with the HUD.

See the [ground-speed measurements](verification/4250-ground-speed.log) for 72 runs in forward and reverse at three physics rates. Each holds a fixed angle for 1.6 seconds before 3.6 seconds of drive. The verification folder includes the [2.6.5 suite](verification/tests-2.6.5.log) and [browser steering checks](verification/steering-browser.log) along with the 2.6.4 display checks and 4250 export reports. Earlier geometry and browser checks remain as references. The optional browser comparison uses an older F6 reference file. To run that comparison, install playwright-core with `npm install --no-save --package-lock=false playwright-core`, set CHROMIUM to a local browser executable and run `node qa/check.mjs`. The baseline directory holds inherited physics notes.

## 7500 source map

| Area | Source |
| --- | --- |
| Body panels, bumper, vent openings, badge artwork and undertray | src/coachwork.js |
| Cab equipment, operator position and steering | src/cab.js, src/operator.js, src/reachCab.js, src/reachFloor.js, src/reachDisplay.js, src/tiller.js |
| Mast, fork and reach geometry | src/truck.js, src/forkmesh.js, src/reachAssembly.js |
| Bare fork finish and paint mask on all three trucks | src/forkSteel.js, src/forkmesh.js, src/crackArt.js |
| Baselegs, tandem load rollers and bogie housings | src/baselegs.js |
| Linked rear steering and wheel assemblies | src/rearGear.js |
| Handle motion, level of detail and packed surfaces | src/handle.js, src/handleData.js |
| Inspection camera, lighting, input and user interface | src/walkaround.js, src/view.js, src/main.js, src/template.html |

The joystick was packed with its six moving controls. The three mesh levels contain 219,380, 39,625 and 12,799 triangles respectively. The packed file is included. To repack the original ReachLab Joystick 01 GLB, install meshoptimizer 0.25.0 with `npm install --no-save --package-lock=false meshoptimizer@0.25.0` and run `node tools/pack-handle.mjs "path/to/original.glb"`. Compare handleData.new.js with src/handleData.js before replacing it. The packer uses the original model's node order and pivot hierarchy.

## 7500 reference geometry and limits

Two underside views guided the steering linkage, wheel carriers and sprung caster. The [7000 Series brochure](https://www.raymondcorp.com/-/media/raymond/literature/truck-literature/reach-trucks/raymond7000-series-reach-trucks-brochure.pdf?rev=64fe902058ed4c0eacc16698ae86f685) guided the exterior proportions. ReachWorks is the simulator's fictional marque. The model uses the existing simulation dimensions where available. The remaining panel shapes, pivot locations, fasteners and internal clearances are estimates.

The existing wheel model supplies independent steering angles. Both curved drag links remain rigid. The centre rocker allows up to about 0.56 mm of fore-and-aft adjustment to follow those angles. The caster coils retain their modelled length. The suspension and vehicle dynamics still use the existing simulator model.

The steering test checks link closure at 2,001 positions and samples the links against simplified tyre and pivot envelopes at 1,001 positions. The handle test exercises 41 inputs across all three detail levels. The separate GLB carries named groups and the full-detail handle in a fixed pose, without the simulator's runtime. For the Blender clearance check, export the 7500 from the source root, change into the verification folder and run the following command.

```sh
blender --background --factory-startup --python-exit-code 1 --python bvh.py -- ../ReachWorks-7500.glb
```

The 49 saved steering poses test the moving links, rocker, gearbox and caster against the undertray, floor, housings, battery enclosure, pedal and instrument panel. They only cover the listed surfaces and sampled poses. They do not establish manufacturing tolerances or validate a physical vehicle.

## Optional PayPal support

[donate.js](src/donate.js) builds one fixed PayPal donation URL. The only parameters are the public recipient ID, a short ReachLab description, the currency (CAD) and the option to select recurring support on PayPal. The suggested amount appears only in the dialogue. The URL omits the amount, simulator data and user preferences. Viewing and copying it work offline.

The simulator loads no PayPal scripts or remote images. Only **Continue to PayPal** opens a browser tab. The tab drops the opener and sets a no-referrer policy before it navigates. A blocked tab leaves the link available for copying. ReachLab receives no payment confirmation and stores no donation status.

Run `node --test test/donate.test.js` for the URL and tab checks. With Playwright for Python and Chromium installed, `python qa/support-browser.py` exercises the standalone HTML with an offline browser context and simulated clipboard and tab. Neither test submits a payment.
