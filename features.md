# ReachLab 3.1.4 · Features

## Battery compartments

Choose **6 → Battery** to examine the black-painted case, retention gates and adjustment screw. Drag to orbit or use the wheel to zoom. Select **Hide pack** for a view down onto the rollers and **Show pack** to return to your previous angle. Each model has its own cable route. Compare the connector on a truck in service with one [at the charging station](#charge-a-battery). The case stays fixed on its rollers throughout the simulation.

In HD, refreshing the live fork camera no longer makes the 7500 flicker in **Steering** or **Display** inspection.

## Fork paint and tyres

The 7500, 4250 and 5500 start with **Working** wear on the selected truck. In **Setup**, select standard forks to see **Fork paint wear**. **Light** leaves a narrow contact track at the toe. **Heavy** uncovers a wider path around the heel and leaves colour in protected areas. The four parked trucks have a mix of finishes. The textures stay in place as the forks deflect and as the wheels turn. The 4250 uses staggered shoulder grooves on its press-on tyres. Changing the finish leaves fork strength, traction and telemetry unchanged.

In HD, the 5500 strobe lights the exposed side of the tractor. The mast blocks direct amber light from the cab across the travel controls.

[Start driving](readme.md) · [Technical reference](REFERENCE.md) · [Warehouse and instrument screenshots](screenshots/)

## HD lighting

Choose **HD** during launch or in **Setup**. The 4250 adds a starting dock selector. All five bays are present together, with the same freight and handling as the previous release. Standard and Low keep the previous trailer graphics.

| Dock | Freight | Floor | Interior lights in HD |
| --- | --- | --- | --- |
| 02 | Salt | Aluminium | Four cool strips |
| 05 | Mixed | Timber | Three warm domes |
| 07 | Empty box trailer | Channelled aluminium | Five cool twin strips |
| 09 | Empty corrugated container on a chassis | Plywood | None |
| 11 | CHEP stacks | Timber | Two dim amber ovals |

### Working in the dark

- Press **F7**, click the headlamp button or look up and click the rocker on the 4250 overhead guard. The two fork-facing work lights start off. Touch users can switch them in the Camera menu.
- The powered, occupied 4250 automatically projects a blue spot behind it. In Overhead view (**3**), watch the spot cross a dock plate or meet a pallet.
- Open the trailer panel and select a door. **Dock lamp** controls its yellow light. **Aim** changes the vertical angle from −15° to +12° relative to the resting position. With the panel closed, `\` operates the nearest lamp. `[` lowers it and `]` raises it. The lamps start on.
- In the cab and on foot, exposure rises gradually by up to 21% as you move inside a dark trailer. It returns to normal faster when you come back out. The unlit container stays dark.

### Starting HD

During loading, HD draws six small hidden views around the starting position to prepare the side, rear, overhead and downward views. The simulation waits while the GPU finishes each view. Moving into another area can still require new resources. The truck waits until the first frame has finished on the GPU. The first launch may take longer while the browser compiles graphics programs.

**Native** is the HD default. It keeps the full drawing resolution and the original 640-pixel-wide fork camera feed. The lift and load readouts use finer texture detail. Press F3 to see the current scale.

**Auto** adjusts the resolution during sustained activity, aiming for 60 FPS. The range is 62.5% to 100% on a 2560 × 1440 canvas and the starting scale is 75%. Smaller screens use a higher minimum when needed. **Fixed · 75%** holds each dimension at three quarters of native. Both modes use a smaller preview feed. The selected physics rate stays the same.

The small embedded HD fork camera refreshes up to 24 times per second. The separate small view updates up to 30 times per second. Enlarging the monitor removes this limit. The main cab view runs independently.

### How to compare performance

The replay holds the current render scale steady. With HD active, open **F6 → Dock 07 → Test in 3D**. Keep the tab in front. Each physics rate runs a 17-second route with both work lights, a live fork monitor and an automatic head turn as the truck reverses. The replay disables audio and prediction. **Esc** cancels and restores your run. Compare the 3D FPS and live TPS columns together. P95 shows long frame intervals. **Save results · JSON** records the graphics preset, drawing resolution, renderer when available and results on this computer. HD results include the scale setting and the duration of the last HD preparation in milliseconds. This file stays on your device until you share it.

### Rendering limits

The work lights, rear spot and nearest active dock beam use shadow maps. Distant dock lamps and the overhead fixtures inside each trailer contribute local light without a separate shadow map per bulb. The warehouse integrates its ceiling strips into a 3D lighting field when HD is first enabled. Moving equipment samples this field at its current height. Broad pools of diffuse light stay under the fixtures. Ceiling reflections use the fixture grid, viewing angle and surface roughness. The concrete has a softer sheen than the truck paint. The renderer filters out fixture details that would be smaller than a pixel on a curved surface. These reflections approximate the ceiling lights only.

Light strengths and colours are visual estimates. The container shares the existing trailer’s collision envelope, deck motion and floor friction. The different floor finishes change appearance only.

## Start a run

Each fresh launch opens the truck chooser. Enter picks the Reach when using a keyboard. Selecting a truck immediately opens its options. **Back** returns to the chooser. Restarting a run keeps that run’s setup.

| Truck | Initial load | Maximum quick-start load |
| --- | --- | --- |
| 7500 Reach | Empty forks | 2,041 kg |
| 4250 Dockstocker | Empty forks | 1,814 kg |
| 5500 Order Picker | Bare pallet, 29 kg | 1,361 kg |

**Empty** removes the pallet. The next step is a 29 kg bare pallet. Slider readings include pallet weight. The **Order run** shortcut returns the 5500 to its 29 kg picking pallet in aisle A. Other starting weights open on the receiving floor. Full Setup retains the other scenarios and truck settings.

Automatic head turns start enabled for the chosen truck. Snow on dock plates starts disabled. The quick-start choices leave your saved per-truck camera preferences intact.

All three trucks start with water slosh enabled, **Medium** acceleration, **Medium** coast and **Plug then lock** on Space. The timeout is **25 seconds** for tilt and lowering on the 7500 and 4250, and for lowering on the 5500. A saved coast preference carries over between launches. Choose **Setup → Defaults → Start run** to restore the defaults for the selected truck.

**Travel acceleration** in Setup changes how quickly the 7500 and 4250 build speed. Medium is the default. Soft gives a gentler start and Hard reproduces the previous launch. The choice applies to both models for the run. Their maximum speeds, coast settings and plugging controls stay independent. The 5500 uses its own fixed profile.

## Illustrated references

Use **Help → Controls** in any truck. The outline identifies the active truck. Each reference opens in a new tab and remains usable without a connection.

| Truck | Try this in the guide |
| --- | --- |
| [7500 Reach](guides/7500.html) | Extend the carriage. Watch the fork face pass the roller midpoint and compare the distance to the centre of the pallet. |
| [4250 Dockstocker](guides/4250.html) | Move through free lift and compare the mast, guard and backrest. Try half throttle and sweep the rear steering angle through both speed limits. |
| [5500 Order Picker](guides/5500.html) | Raise the working platform. Pick all 12 cartons and track how the two layers change the weight and balance of the pallet. |

## Fine control

Hold **Shift** or enable **Fine** on touch. On all three models, full travel moves the grip 10° each way and full lift or lower rotates the thumb lever 12.5°. Partial inputs scale proportionally. Releasing Fine restores the normal 20° and 25° ranges. The other switches keep their normal travel.

Change ranges while holding a control and the lever eases into its new position. Travel speed demand, plugging effort and lift flow follow the same transition. Tapping Shift again mid-movement redirects the lever smoothly. Selecting Fine before moving either control gives that control the shorter stroke from the outset.

## 7500 traction

Reversing the travel command calls for motor braking. On dry concrete a straight full plug should bring the ground speed and tread speed through zero together. A rapid turn or wet tread can still send them apart. **V** shows the wheel speeds. **Shift + V** shows the estimated motor current, separate pack current and how much of the motor command the traction controller permits. The display cycles through **Wheelspin**, **Reducing** and **Restoring** when it intervenes. **Monitoring** means the traction controller permits full requested torque. Actual current still depends on demand and available battery power.

**Plug then lock** is the default deadman setting. The lever’s traction recovery does not replace the spring brake. See [how the estimate works](REFERENCE.md#7500-traction-control).

## Touch controls

The truck number opens Setup. Tap the speed or lift height to see stability, weight, tilt and fork loads. Scroll for wheel, mass and battery details. The simulator waits while you read a menu or change the setup.

| Action | Touch control |
| --- | --- |
| Steer | Rotate the wheel on the left. The yellow mark follows the axle. Tap **Centre** to straighten. |
| Drive | Drag up or down on the rightmost 40% of the scene or on the travel control. The first touch sets neutral. Up leads with the truck on the 5500 and the forks on the 7500 and 4250. |
| Slow down | Ease back or release to coast. Drag past neutral to plug. Keep holding to reverse. **Brake** stops the truck and clears the travel input. Start a new drag to move again. |
| Button layout | Choose **Menu → Use buttons** for steering arrows, travel buttons and the optional **Pick** button. **Menu → Use wheel** restores the default. |
| Lift | Hold **Raise** or **Lower**. Tap **Fine** for smaller movements. |
| Reach truck and Dockstocker | Hold **Shift L**, **Shift R** or a **Tilt** control. The 7500 adds **Reach +** and **Reach −**. Find **Level forks** and compatible clamp actions under **Menu**. |
| Order picker | **Wire** switches automatic steering on and off. **Rack** faces the shelf. **Console** faces the controls. At the requested height, stop, open the gates and tap two visible cartons at the requested bin. Each tap picks the carton you touched. Keep **Hold pedal** down with one finger while using **Forks** to enter a light pallet or **Truck** to withdraw. Releasing the pedal lets the grippers close. |
| Camera | Drag in the middle or on the left of the scene to look, pinch to zoom and slide two fingers together to lean in the cab. The camera icon opens views, reset, field of view and automatic turning. |
| Move between trucks | Stop, lower the platform and choose **Menu → Exit cab**. Use **Move**, **Back** and the side arrows. **Jog** toggles running. Tap **Board** at a cab step. |
| Charging | Drive towards **Truck** to enter the bay. Hold **Brake** to stop and choose **Menu → Exit cab**. After boarding, use **Forks** to pull clear. |
| Find freight | **Menu → Trailers** shows each trailer. Tap a mixed pallet for its weight or a CHEP stack for its layers. The map shows the fleet and bays. |

Idle function buttons have translucent backgrounds so floor markings and cargo remain visible in landscape. The labels and active colours stay solid. Open **Camera → Fork stress** to inspect the blades. On small screens, scroll within the stress panel for the bar readings and tap **×** to restore the order banner.

Turning the phone, pausing or leaving the app releases held controls. Changing orientation keeps the current truck and camera. The keyboard shortcuts below still work when a keyboard is connected.

## Operate the 5500

**Order run** selects the 5500 and six stops in aisle A. Four cartons sit on each source pallet. Take two per stop, one at a time. The extras can replace dropped cartons. A new run restores stock. Leaving the cab preserves progress.

| Stop | Bin | Carton | Mass to pick | Gross after both picks |
| ---: | --- | --- | ---: | ---: |
| 1 | A01 · 02 | Cobalt | 2 × 14 kg | 57 kg |
| 2 | A01 · 03 | Ochre | 2 × 12 kg | 81 kg |
| 3 | A02 · 03 | Juniper | 2 × 18 kg | 117 kg |
| 4 | A02 · 04 | Copper | 2 × 10 kg | 137 kg |
| 5 | A03 · 05 | Slate | 2 × 16 kg | 169 kg |
| 6 | A03 · 02 | Saffron | 2 × 8 kg | 185 kg |

**K** or **Wire** switches between automatic and manual steering. Start in Order run to try a centred approach. For other starts, find the [paired grooves](screenshots/wire-grooves.jpg). Approach nearly parallel from the centre of the aisle with space for alignment before the yellow rack protectors. There are 30 straight passes through aisles A–O. The short return cuts at the ends are outside the guided section.

| Console | What to do in ReachLab |
| --- | --- |
| Two green triangles flashing | Steer near a groove. The search speed is limited to 1.6 km/h. |
| Triangles and three yellow bars flashing | Allow both sensors to align. Continue slowly if off centre. Steering is now automatic. |
| [Five steady lights](screenshots/tech-wire-context.jpg) | The rising tone stops. Control travel and lifting as usual. The guidance controller handles the steering. |
| End slow | Slowdown markers near the end of the wire reduce outbound speed. |
| Lost wire | The truck brakes. Release travel, switch back to manual and realign. |

The cab turns towards the nearest shelf when you open the gates while stopped parallel to a rack. You can look around manually. The amber indicator clears when the gates finish closing. The pickup window extends 72 cm either way along the shelf and 49 cm above or below the target height. Existing cartons never move to make room for a new pick. Sudden stops and tilt can shift a box or send it over the edge. Order progress follows the cartons still on the pallet.

Press **Right Arrow** to face the rack and **Left Arrow** to look across the aisle. **Z** brings the controls into view. Use **End** to turn between the mast and fork ends. The cab camera, steering wheel, grip, display, gates, simulated operator mass and overhead guard rise with the deck. The console reads deck height. The Lift meter reads fork height, 114 mm lower.

The prompt measures travel along the aisle and lift relative to the next carton. **W** leads with the power unit. **S** leads with the forks. This mapping stays the same in every view. Release the lift control and stop before opening the gates with **Q**. **E** transfers one carton when the panel turns green. Press it again for the second carton. Close the gates to regain travel and lift. **X** toggles the tether when stopped near the floor. ReachLab automatically connects it when boarding. The gates and tether are simplified simulation controls.

The 5500 handle pivots from the right side of the moulded pocket. The thumb rests in a shallow cup that rocks with the lift input. Push it towards the mast for forward travel, or pull it towards the platform for reverse. Use **↑ / ↓** to move the thumb lever. Open **6 → Handle → Isolate** to see the two red finger buttons move with **E** and **Q**.

Open **6 → Display** and steer. The five lights below deck height track the drive tyre. The centre light is green below 5°. The adjacent yellow light covers 5° through 30° in either direction. The outer red light comes on beyond 30°. Check this before moving. The lights show wheel angle only and cannot detect shelf clearance. Switch to **Platform** and press **Q** at rest to see how the rubber gate ends swing clear of the deck.

In **6 → Beacon**, the amber lens flashes twice per cycle on the fixed cover even while you are stopped. Raise the cab to see the beacon stay with the power unit while the overhead guard rises with the platform. Pausing freezes the flash cycle. Stepping off or losing power turns it off.

The Reach defaults to a 95° vertical field of view. The other two cabs default to 90°. The walking view stays at 87° regardless of the truck or cab setting. Use **Cab → FOV → Reset** to restore the active model’s lens. The 5500 starts 105 mm to the right and 100 mm higher than the neutral eye position. Look through the guard with the display and steering lights just below it. On the 7500, look over the backrest at the leading edge of a low, retracted bare pallet with the monitor and part of the wheel still visible. Follow leans back and to the right as the forks rise above eye level. The 4250 looks down over the joystick while keeping its left monitor visible. **Home** brings back the travel view. The 5500 defaults to automatic turns at 0.3 km/h towards the tractor and 1.5 km/h towards the forks. Each truck remembers its own settings. **Cab → FOV → Turn with travel direction** follows the quick-start choice for the starting truck. As the truck picks up speed forks first, the view turns and tilts down to include both bare tips near the bottom of the frame. The pallet and cartons can block the sightline. Use **End** for a closer look at the load or **Z** for the controls. Automatic turns use ground travel, so the cab waits for the truck to change direction when you brake by reversing the drive.

With automatic turns on, the 5500 looks progressively down at the controls as the platform rises on the open floor. The view settles at a platform height of about 4.89 m and retraces the same path on descent.

Drive parallel to a row near either rack. With the gates closed, raise the platform to **5.54 m** on the cab display. The driver glances towards the upper shelf while keeping the console in sight. This works with or without wire guidance. Opening the gates while stopped still gives a full side view for picking.

When you reverse with **S**, the driver steps towards the rack as they turn to look along the forks. The driver moves back to centre when the rack ends or the truck returns to the middle of the aisle. Drag or lean to take control. Press **Home** to restore the travel view for the current height and position.

### Overhead clearance

In **Setup → Open floor**, the Order Picker has room to reach its full 9.296 m fork height. Directly below a red pipe, the guard meets the pipe at about 8.36 m of fork height. Lights and roof beams have their own clearances. Check the contact message to see which object stopped the lift. Custom starts that would put the cab through an overhead member begin just beneath it.

The simulator applies horizontal contact forces at the height of the obstruction. Continued travel input against a caught guard can lift the wheels. **F8** recovers the truck if it gets stuck.

### Gripping and releasing a pallet

Choose **O → Pickup** and hold **Shift + S** to approach a floor pallet. In **6 → Clamp**, the cutaway shows the centre runner spreading two curved, toothed jaws. Choose **Under covers** to watch the springs stretch and the pull bars move. Select it again to replace the covers. The readout gives the timber width, actual gap and force along the forks during contact. Compare narrow and wide runners with **Setup → Centre runner width**.

If the centre stringer enters slightly off-centre, it can slide down the angled face of either guide. A stringer outside the opening can hit the flat end of the guide. Pull clear and realign if this happens.

An empty pallet can move before the springs yield. Choose **Cartons → Bare 29 kg** to try this. Hold **L** or hold down the on-screen pedal control to retract the jaws. Enter with **Shift + S**, then let go of **L** when seated. The right-foot pedal rises immediately and the springs close the jaws against the runner. Watch this motion under **6 → Pedal**.

Try **W** with the pallet still on the floor. The pallet may slide, the drive tyre may spin, or the timber may slip out. Vary the pallet mass, tyre grip and pallet / floor friction to compare. To withdraw cleanly, lower the blades clear of the deck and keep **L** down while travelling truck first. Lifting off too soon can grip the runner again.

The 5500 has fixed forks. Reach, side shift, tilt, extensions and the separate drum attachment are unavailable. Use **O → Open floor** to try the full mast travel. See the [illustrated 5500 guide](guides/5500.html) for the dimensions and assumptions.

**6** opens thirteen live inspection views. Drag to orbit, right-drag to pan and scroll to zoom. The labels follow steering, roller speed, mast stage travel, deck height and battery readings. **R** shows the left and right fork stress estimates and colours the blades. Hover to compare the two at the same distance from the heel.

## Work across the warehouse

The centre aisle has priority in ReachLab. Look for the red **STOP** strip on the right as you exit a rack aisle. Trucks entering the rack aisle have a clear lane. The markings leave braking to the operator.

Every run begins in the chosen truck. Twelve numbered doors face a wide receiving floor. Aisles **A through O** run 58 m from end to end, with a 5.8 m cross aisle halfway along. Each side has 18 bays with two pallet positions across. Four beam heights plus the floor give 5,400 nominal positions. The top beams are 6.88 m above the floor.

### Watch the Dockstocker’s rear light

Select the 4250 and press **3** for Overhead. On level ground the blue spot sits about 3.4 m behind the bumper. It follows the truck as you turn. Zoom in to focus on the forks and zoom out to see both ends again. The light switches off when you step off, connect to a charger or lose power.

### Load and unload five trailers

All five trailers are at the dock in every run. Press **F2** to find them. You can start in any truck, step off with **Tab**, and board a 4250 to work the trailers. Keep the carriage low enough to clear the beam. Even with the carriage lowered, the 7500 mast cannot pass underneath.

| Door | Freight | Pallets | Starting gross mass |
| --- | --- | ---: | ---: |
| 02 | Fine salt, 60 bags of 20 kg per pallet | 24 | 29,592 kg with the default packaging |
| 05 | Six pallets each of water totes, drum pairs, cartons and timber crates | 24 | 21,060 kg |
| 07 and 09 | Empty outbound trailers | 0 each | 0 kg each |
| 11 | 24 stacks of 15 individual blue CHEP pallets | 360 | 10,440 kg |

The **Trailer** start selects the 4250 and lines up the empty forks with the selected lane at Dock 02. The ordinary **Dock** start keeps your chosen truck and faces the centre of the door. Look for the two-digit teal plate above each door. Green lights identify the five raised shutters. The other six shutters stay closed with red lights. Door positions are fixed for the run. The trash compactor occupies Dock 12.

Click the receiving counter next to the ReachLab logo and choose a door to see the pallet positions, live suspension loads and bed heights. Hover over a tile at Dock 05 for its weight and, for a tote, its fill level. Each trailer moves independently when a truck crosses its plate or a pallet leaves the floor.

At **Dock 11**, pick up a whole stack from the bottom or use a higher opening. For example, entering the sixth pallet from the floor picks up ten pallets weighing 290 kg if all ten stay together. The load marker follows their combined centre of gravity. Pin a single pallet in Inspect to follow it separately. Quick changes of speed or an off-centre pickup can shift or topple the stack.

Select **11 CHEP** and click a stack. The grid counts pallets still inside at each original position. The row below it tracks the layers from bottom to top. For **07 Out** and **09 Out**, the deck plan shows cargo positions and total mass after the load clears the forks.

**Dock 12** has guard rails and a raised hopper with a solid floor and backstop. Its press stays on standby. Items placed inside remain in the simulation.

Stage a pallet upright on the receiving floor, clear of the plate, and withdraw the forks. The counter updates when the pallet settles. Lifting it again for putaway temporarily moves it back into transit. Returning it to the trailer reverses the count. Changing trucks preserves the freight and all five trailers. Restarting or applying a new Setup resets the warehouse.

### Change cabs

Hold **Space** to stop. Press **Tab** to step off. If the cab step is blocked, move the truck clear. Lower any loose, partly supported freight first. **W A S D** walks at 1.45 m/s. Holding **Shift** increases that to 2.25 m/s. Move the mouse to look, or use drag or the arrow keys. **Esc** releases the mouse. On foot the view stays in first person. Use **Help → Sound → Footsteps** to change walking volume or mute it independently of truck sounds.

Walk to a sidegate on the 5500 or the rear step of a 4250 or 7500. Its ID, model and battery readings appear when the step is within reach. Press **Tab** to board. **F2** shows the warehouse and the distance to each truck. White marks your position. Amber marks Dockstockers, teal marks reach trucks and violet marks the order picker.

| Unit | Model | Default charge | Battery health |
| --- | --- | ---: | ---: |
| P-01, D-01 or R-01 | Starting truck | Setup | Setup |
| R-02 | 7500 | 91% | 96% |
| R-03 or P-03 | 7500 if you start in the 5500, otherwise 5500 | 44% | 71% |
| D-04 | 4250 | 69% | 85% |
| D-05 | 4250 | 24% | 59% |

The four spares start on charge in Bays 01–04 opposite Dock 04. The 5500 rests with fixed level forks and its gates open. The other trucks are fully lowered and tilted forward to −3°. The undersides contact the slab near the start of the taper. The thin noses sit slightly higher. Press **L** on the 4250 or 7500 to level the blades. Leaving a truck during a run keeps the fork position you chose. A spare value close to your configured starting value is reduced by three percentage points so the gauges stay distinct. Battery health affects usable capacity and voltage under load. Mechanical wear is outside this version.

### Lift a parked truck

**Side lift.** Choose **O → End lift → Start run**. The 7500 starts with the tips just under D-05. Press **5** and hold **Shift + ↑** for about a second. The two blades can bend by different amounts. Press **2** to see the truck lean, release Lift to hold, then lower with **Shift + ↓**. The wheels settle under gravity if the support slips away.

**Rear lift.** Choose **O → End lift**, then select **Dockstocker** above the scene buttons and start the run. D-01 starts in front of bay 01 with its own forks 300 mm up.

1. Press **Tab** to step off. Walk around to the rear step of R-02 in bay 01 and board with **Tab**.
2. Press **L** and let the blades level. Leave reach retracted. Use **5** to watch the tips. Hold **Shift + W** until the tips just enter under D-01’s rear sill, about 2.5 seconds in the default setup. Stop with **Space** and release it.
3. Hold **Shift + ↑** briefly. Switch to **2** to see the two rear tyres clear the floor. Lower with **Shift + ↓**.
4. Repeat with D-01’s own forks fully lowered and tilted forward before stepping off. Watch how contact with the slab changes the load that R-02 must support.

The contact panel shows the other truck’s ID, the number of wheels clear, the largest gap in mm and the instantaneous vertical force on the attachment in kN. The carriage scale uses a moving average, so the readings can differ in a transient. **Hydraulic relief** means there is insufficient pressure to maintain the requested lift speed. The hoist can slow or stop. The simulation keeps solving wheel loads on both trucks.

A raised, moving or badly tilted truck cannot be boarded. If a parked truck moves too far from its charger or leans too much, the simulated plug releases. Park it in the bay again to resume charging.

### Charge a battery

On **F2**, the chargers run parallel to the west dock wall, with Bay 05 at the north end and Bay 01 at the south end. Enter from the receiving floor with the power unit towards the cabinets and the forks towards the docks. The lane between the cabinets and the racks stays open.

1. Choose **O → Charging → Start run**. This lines your truck up with empty Bay 05. The preset uses 37% if Setup began at 0% or 100%. You can set another starting percentage before applying it.
2. Inspect the connector with **6 → Battery**, then return to the cab with **1**. Hold **Shift + W** on the 5500 or **Shift + S** on the other trucks to enter with the forks facing out. Follow the alignment cue. Hold **Space** until stopped and press **Tab** to step down.
3. Walk to the battery side of the truck. The charger connects to the battery leads. The 7500 socket stays under the top lip near the mast and the 4250 socket faces up in its side pocket. On the 5500, the vehicle plug rests in its clip. The cabinet changes from **STANDBY** to **CHARGING**. The cabinet and **F2** show progress while you walk or use a different truck.
4. At **FULL**, the current stops. You can reboard at any charge level. The lead returns to the cabinet, the vehicle reconnects to the pack and the station returns to **STANDBY**. Pull out forks first towards the docks with **Shift + S** on the 5500 or **Shift + W** on the 7500 and 4250.

The charger runs on simulation time. From 20% it takes about 4 h 10 min to reach 80% and about 7 h 52 min to reach 100%. Pause freezes charging. Reset starts a new run.

### Check blade reactions

Choose **O → Push test → Empty → Start run**. Press **5** and ease towards the pallet with **Shift + S** on the 5500 or **Shift + W** on the other trucks. The bare tips will meet the face of the first pallet. A glancing hit can move a tip sideways, a push above the centre of the steel can lift it, and a straight push through the centre mainly compresses it. Reversing unloads the blades. Try the same contact on one side only.

**Blade contact** tracks each fork separately. The two live values are the magnitude of the contact force and the resulting tip displacement. The direction describes the largest component. Heel means towards the truck and Nose means away from it. Peaks are independent maxima over the last second in this view. Vertical labels beside the blades include carried weight. The new contact table isolates the extra movement from pushing, scraping and striking objects.

**Blades** shows the translucent pallet by default on all three trucks. **Hide pallet** clears it from this view and **Show pallet** brings it back. Both leave the physical load in place. Drums and stacks of block pallets keep their own geometry.

Press **R** with standard forks to see bending stress from heel to tip. The left and right bands show the peak stress in MPa and the elastic slope at each tip. Hover over a band to compare the two forks at the same distance from the heel. Click once to pin the section and again to release it. The **Root moment** reading is the larger of the two absolute bending moments at the heels.

On the **7500** and **4250**, the two **Vertical shanks** bands run from the heel on the left to the top on the right. The numbers alongside the bands are the peak stresses for each upright. Hover or tap to compare both shanks at the same height in millimetres. The colours blend around the curved heel. The 5500 forks mount under the platform and have no upright section.

Each fork reading combines carried load and direct contact. Hover over it for the force components. Try pressing bare tips down on a pallet. The reactions point up and the blades bend while the cargo scale stays at zero. The 4250 and 7500 also show tilt pressure and stress in each carriage bar. Probe either bar from left to right. Both bars respond to vertical and fore-and-aft force and leverage about the heel. The stress estimates exclude sideways loading. A detached tip stops contributing once it separates.

### Compare springback and permanent set

Choose **O → Tip test → Yield test → Start run**. The preset uses the normal pallet and fork physics. It selects the Dockstocker, a 3,200 kg test pallet with its centre offset towards the right blade, and 20 mm of insertion. No preset force or bend is applied.

1. Hold **Shift + ↑** for about 1.3 seconds, until Lift reads roughly **0.24 m**. Release it and watch the right blade. The teal dot shows its current position. The dashed line follows the original blade at the current tilt.
2. Use **Shift + ↓** until the pallet is supported by the slab and load on the tip drops to zero. The amber diamond marks the estimated unloaded position. The amount that springs back is elastic. The remaining displacement is the **permanent set**.
3. For a comparison, select **Yield test** again, choose **Both** and set **Lateral CoG offset** to **0 m**. Repeat the same motion. Both blades return to their original shape in the reference run.

| Reading | Meaning |
| --- | --- |
| Tip Δ in the carriage panel | Total vertical tip displacement relative to the original profile. Amber indicates retained deformation. Press **5** for both blades. |
| Permanent set | Magnitude of the unloaded tip offset in millimetres, plus the direction of its largest component. |
| Trial | Elastic stress estimate divided by the assumed original yield strength. A peak above 100% can remain in history after the steel stops yielding. |
| Peak | Highest trial percentage for this fork in this run. The separate contact peaks use a one-second window. |
| Yielding / Set | Plastic strain is changing / an unloaded offset remains. The blade can still flex elastically. |
| At limit | A local strain reached the numerical limit. Treat further displacement as illustrative. |

**Tab** keeps the damage with the truck. Its forks can still bend while parked. **F8** recovers the chassis and keeps the bend. **Backspace** restores the starting condition, including any initial crack in Tip test. The stress overlay for the carriage bars remains a separate calculation.

## Follow a crack to separation

In **O → Tip test**, choose **Fracture test** and **Start run**. Watch the far blade in **5 · Blades** as you hold **Shift + ↑**. The right heel starts with a 1.8 mm surface flaw. In the reference lift the crack grows to about 2.08 mm, then the fork breaks at roughly 0.21 m lift height. There is no timer. Changing the load, engagement or crack size can change the outcome. **Yield test** selects the same setup with fresh steel.

- **Right heel crack** sets the initial depth from 0 to 6 mm for bare forks in Tip test. It always affects the right blade. Choose **Both** to see how a load can shift to the remaining blade.
- **Damage** tracks progress towards crack initiation at the most affected section. **Fatigue** gives the portion due to repeated loading. A pre-existing crack starts at 100% damage, with its own depth and position.
- **K** shows the estimated opening stress intensity alongside the assumed toughness in MPa√m. The depth bar tracks the fraction cracked through the section.
- **Broken** marks the cut with a red cross. **From heel** is the distance along the original blade. The line under the depth bar gives the estimated failure mechanism and the crack depth just before separation.

The stub remains solid and the rest becomes a loose piece of steel. Another truck can push the piece or lift it if its tips can get underneath. A bent piece can leave a useful gap. A flat piece may simply slide along the slab. You can hear the break separately from the sound of the steel landing.

A crack or break stays with that truck through **Tab** and **F8**. Press **Backspace** to reset this experiment. Cracks can also develop during normal play. Fork extensions use a combined section. The drum gripper is outside this experiment.

## Load a pushback lane

Open **O → Pushback → Start run** for the 7500 at **09-1-C**. The lane label gives the door, level and left, centre or right position seen from receiving. **F4** toggles a side view of the closest lane at fork height. **2** shows the whole truck and **4** puts the camera at the forks.

1. **Follow the first load.** The 900 kg pallet sits on a cart with a small centre lip at the aisle end. Move your 1,100 kg pallet forward to push the first load uphill. In this preset, the forks start extended with 1.4° of upward tilt to account for the deployed plate at Dock 09.
2. **Watch Travel.** In the default keyboard setup, hold **Shift + W** and brake with **Space** at about 790 mm. Let the cart coast and settle. Use progressively shorter taps of **Shift + W** until travel settles near 1,200 mm. The cart has 1,208 mm of travel. Striking the rear stop can move the load relative to the cart.
3. **Seat the second pallet.** Use **Shift + ↓** to lower to about 3.45 m on the lift display. The front pallet rests on the two fixed rails. Its aisle edge must clear both short stops. Check the load reading before retracting with **Q**. Back clear with **Shift + S**.
4. **Retrieve the front pallet.** Extend with **E**, re-enter the pockets and lift just clear of both stops. In this exercise the indicated lift height is about 3.59 m. Back away slowly. Watch the rear pallet follow on its original cart until the buffers catch it.

For an empty lane, place the first pallet directly on the cart. The centre lip retains its lower edge. To practise retrieval alone, set the carried mass to zero in the Pushback setup and adjust the fork height to the pallet pockets.

**F4** shows how many rollers carry weight. One end may lift while the other stays on the rails. The two retaining tabs can fail independently. A detached cart can hit the rack, land on the forks or fall to the floor, where it remains an obstacle. Changing trucks preserves its state. **Backspace** restores the starting scene.

## Pick a starting scene

Press **O** to open Setup. The scene sets the initial position, load and task. Restart with **Backspace** to repeat a run with the same conditions.

| Try this | What to watch |
| --- | --- |
| Open floor | Start empty or select a pallet mass. Compare coasting, braking and reversing direction. |
| Pickup | Line up with a floor pallet. Change insertion depth to see which part of the load the forks support. |
| Rack | Start above a beam with the 7500. Lower the pallet, watch the scale unload and retract with Q. |
| Pushback | Put away a second pallet on the fixed rails and retrieve it to let the rear load return. |
| Aisle | Check steering clearance from the cab, then switch to Overhead to see the path of the rear end. |
| Trailer | Line up the empty 4250 with the left or right salt lane at Dock 02. |
| Dock | Toggle snow on the dock plates. Compare individual tread speeds and wetness with ground speed. |
| Tip test | Compare Yield test and Fracture test, change the initial right heel crack or load both blades. |
| End lift | Try the 7500 side lift or select Dockstocker after End lift to set up the rear lift. |
| Charging | Enter Bay 05 power unit first, step off and check charging progress in F2. |
| Turn test | Run the same steering and braking sequence with different lift heights or load centres. |

![The 5500 starting on the guide wire](screenshots/wire-cab.jpg)

## Compare the operator stations

| ReachWorks 7500-R45TT | ReachWorks 4250-C40TT |
| --- | --- |
| [![7500 cab and fork monitor](screenshots/switch-7500.jpg)](screenshots/switch-7500.jpg) | [![4250 cab and fork monitor](screenshots/switch-4250.jpg)](screenshots/switch-4250.jpg) |
| Single reach with a 7.645 m lift and 0.577 m reach | Counterbalanced truck with a 4.775 m lift and a tilting mast |
| The steering disc turns three revolutions from centre to either lock. It can keep spinning at the stop. | The crank stops at either limit. Continued input adds no rotation. Reversing moves the steering immediately. |
| E and Q operate the reach mechanism. | E and Q depress the two red switches on the shared handle. The carriage stays in place. |

**Tap or hold.** The 7500 and 5500 start a fresh A/D or mobile arrow press at 8% of the available steering rate. Full rate takes 300 ms at rest and 425 ms at 6 km/h. Above 6 km/h the rise gets gentler. From 12 km/h on the Reach or 10 km/h on the Order Picker, the first 125 ms stay at 8%, then the rate rises linearly to 100% at 900 ms. Shift gives finer control.

**7500 full sweep.** At rest, hold A to reach the left stop, release and hold D through straight. Steering eases down from 119.2°/s at 14° left to 35°/s at centre. It passes through without a pause and eases up to 91.7°/s at 18° right. The opposite sweep mirrors these rates. Travel speed and Shift scale the entire profile. Press F to centre exactly. [Inspect the curves](verification/steering-preview.html).

**5500 and 4250.** The Order Picker still slows over the last 6°, pauses at zero for 40–60 ms and picks up again over 100–160 ms. The Dockstocker keeps its own steering curve. Direct wheel, mouse and USB inputs keep their existing responses.

**Compare speeds.** Press **V** and watch the steering curves. The Reach uses ground speed in km/h. Its steering rate falls more gently with speed than the Dockstocker’s in straight travel. The Dockstocker and Order Picker use the last second of drive-wheel rpm.

**Count the turns.** In Cab, hold **Shift + A** past **LOCK**. On the 5500 and 7500 the disc keeps spinning while the yellow axle marker stays put. Reverse to **Shift + D** and the marker moves immediately. Count the spinner passes to the opposite lock. The defaults are three turns for the 5500 and six for the 7500. The 4250 crank stops at both limits. Each truck saves its own steering ratio.

**4250 turn limits.** On low forks, 50% throttle requests 6.44 km/h. In the 8 km/h band it still requests 6.44 km/h. In the tighter turns the truck targets 5 or 4 km/h. Pull back to 25% for about 3.22 km/h in all three bands.

**Ease off the throttle.** In any truck on the open floor, hold **W** until Ground reaches 6 km/h. Keep holding W and add **Shift**. Watch **Coasting** change to **Driving** as the truck settles near 2 km/h. You can do the same with **Fine** on touchscreens or by easing back a mouse or USB lever.

**Control plugging.** On another run, switch from W to **Shift + S** while rolling. Release Shift for a stronger plug. The farther an analogue command goes past neutral, the greater the opposing torque. Return to neutral to coast again, or keep the opposite command held to reverse. Use **Shift + V** to watch the battery response.

**Compare coasting.** Choose **7500 → Open floor → Start empty** in Setup. Press **V** and select **Medium**. On a clear stretch of floor, release **W** or **S** at 6 km/h. Leave the controls alone until **Last coast** shows the time and distance. Expect about 5.9 seconds and 4.9 metres. Try **Short** and **Long** from the same speed. Allow at least 11 metres of clear floor after release for Long. **Space** or another travel input interrupts the measurement.

**Try a tight turn.** Watch **Ground** at the far left of the driving panel. With travel limits enabled, the 4250 changes the cap to 8 km/h from 8°, 5 km/h from 25° and 4 km/h from 40°, in either direction. Each change takes 1.5 simulated seconds. These are adjustable estimates in **Setup → Steering speed limits**. The height limit can reduce speed further.

![7500 steering assembly in motion in inspection mode](screenshots/tech-steering.jpg)

## See the working edge

| Key | View |
| --- | --- |
| 1 | Cab. Drag to look, right-drag to lean, Alt + wheel to adjust eye height. |
| 2 | Orbit. In an aisle, look down from the fork end. Drag to rotate or scroll to zoom. Press 2 again for automatic framing. |
| 3 | Overhead. Watch the path through an aisle or turn. |
| 4 | Forks. With empty forks, the 7500 and 4250 use the cab camera. Only the monitor shows the green guides. With a load, the camera follows the fork frame. Press 4 again to reset the view. |
| 5 | Blades. Show or hide the pallet and inspect forces, tip deflection and one-second peaks. |
| 6 | Inspect. Choose a mechanism, isolate supported assemblies and move the controls. Esc returns to the warehouse. |

### Camera options on the 7500 and 4250

With **Follow pallet edge or fork tips** enabled, the cab view eases back as the fork undersides pass eye level. It makes smaller corrections as the carriage slows. Move the view manually to take over. **Home** or a new lift command that moves the carriage resumes tracking above eye level.

![4250 cab, second display and open salt trailer](screenshots/tech-trailer.jpg)

The white triangle fills left to right as ground speed approaches the truck’s unrestricted top speed. Half speed fills half the width. The camera shares this screen by default.

- Below 3 km/h, tap the preview or press **K** to enlarge it. Repeat to restore the instruments.
- At the cutoff in either travel direction the preview disappears. Slowing down brings it back.
- Once the inner mast starts to extend, the camera fills the display at any speed. The model changes stages at 1.395 m on the 4250 and 2.083 m on the 7500.
- **Cab → FOV** lets you adjust the speed cutoff, choose a separate monitor or set the camera to follow fork tilt.

On the 7500, press **6 → Display** and enlarge the picture with **K**. Extend the reach with **E**. The camera stays back on the lifting frame as the forks move away. Shift left and right to see the blue bumper move across the picture. With a pallet on the forks, the boards and stringer can obscure the view. Press **4** for a view from beside the pallet.

## Handle different loads

Vary pallet mass, load centre, lateral offset and height. Compare both fork tips under an uneven load. Try a partially filled water tote to see the effect of slosh, or select the drum gripper and use **Enter** to open and close its jaws. Fork extensions change the reach of the blades and their bending response.

## Read the instruments

| Control | What it shows |
| --- | --- |
| G | Centre-of-gravity markers and their position relative to the support area |
| I / Shift + I | Detailed measurements and the individual component masses |
| V | Ground speed, individual wheel speeds and steering response |
| Shift + V | Battery and electrical load, including voltage drop during plugging |
| R | Fork bending on all three trucks with standard forks, plus shank stress, bar stress and tilt pressure on the 7500 and 4250 |
| F3 / F6 | Rendering and physics rates, plus a repeatable comparison at three tick rates |
| P / period | Pause and advance one thirtieth of a simulated second |
| T | Cycle through normal speed and three slow-motion rates |

The stability display projects the support margin half a second ahead. A run can be saved as CSV in Help. See the [model notes](REFERENCE.md) for what is calculated, which values are estimated and how to repeat the tests.

## Choose your controls

- **Keyboard** — Hold Shift for finer control. Y toggles automatic steering centring. F centres once. L levels the forks on the 4250 and 7500. Hold L on the 5500 to open the grippers.
- **Mouse** — Press J to set neutral and start mouse travel. Left and right buttons raise and lower. Use middle drag to look and Alt + middle drag to lean. Esc exits.
- **USB** — In the USB panel, calibrate a compatible controller and assign the optional steering and pedal inputs.
- **Audio** — Hold B for the horn or use M to mute. Hydraulic sounds follow lift and lowering, and contact sounds distinguish steel and wood.

## Optional support

Open **Help (H) → Support development** on either layout, or use the heart in the desktop header. It has no effect on driving, saving, access to features or the licence.

- **Show full link** reveals the complete PayPal destination.
- **Copy link** works without leaving the simulator. If the browser blocks clipboard access, copy the selected text manually.
- **Continue to PayPal** opens a new tab. PayPal handles the amount, frequency, sign-in and payment.
- **Esc** or **Close** returns you to the screen you opened Support from.
