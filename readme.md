# ReachLab 3.1.4

## Fork camera and Dock 12

Press **4** with empty forks on the 7500 or 4250 for a full-resolution view through the cab monitor’s lens. The green guides stay on the monitor. On the 7500, extend and side-shift to see the forks move past the camera. Pick up a pallet and the assisted view returns. Press **4** again after dragging or zooming to restore the original framing.

The **TRASH COMPACTOR** sign at Dock 12 stays visible 2.5 times as far away. Smaller labels still fade at close range.

## Steering at speed

On the Reach and Order Picker, hold **A** or **D** at cruising speed. Steering starts at 8% for 125 ms and rises linearly to full rate by 900 ms. The gentler response blends in above 6 km/h. The same timing applies to the mobile steering arrows. Short taps, return to centre and the Dockstocker retain their familiar behaviour.

## Battery compartments and Inspect lighting

Press **6** and select **Battery** on the 7500, 4250 or 5500. Follow the red and black leads from each black-painted case to its connector. The 7500 lead loops up under the red lip near the mast. The 4250 lead crosses the top of the case and plugs down into the stepped recess. Orbit to the opposite side to see the slotted adjustment screw. Select **Hide pack** to look down onto the rollers between the two gates. **Show pack** restores the previous view. See the [battery compartment references](verification/3.1.3-battery-bays.md).

Press **Tab** to step off a stopped truck. The walking field of view stays at 87° across the fleet. The 7500 cab now defaults to 95°. To use that angle with a saved profile, choose **Cab → FOV → Reset**.

In HD, the 7500’s **Steering** and **Display** views now keep steady lighting as the fork camera refreshes.

## Fork paint, tyres and lighting

Choose **Setup → Fork paint wear** with standard forks. Select **Light**, **Working** or **Heavy**, start the run and press **5** to inspect the blades. Press **R** to switch between the finish and the stress field. Each truck in the charging area keeps its own pair of forks.

The 4250 now has tread on both the drive and steer wheels. In HD, the 5500 mast and tractor cover shield the operator's console from the amber flash. [Fork photographs and render checks](verification/fork-references-3.1.2.md) · [Tread references and estimates](verification/4250-tread-3.1.2.md)

Pick a mixed order from a warehouse rack with the ReachWorks 5500. Unload trailers with the 4250 Dockstocker or put freight away with the 7500 single reach. All three trucks share one warehouse, and the physics, instruments, audio and 3D models run offline.

[Play ReachLab](https://lysergikproductions.com/reachlab/) · [Play on mobile](https://lysergikproductions.com/reachlab/#touch) · [English](https://lysergikproductions.com/) · [Français](https://lysergikproductions.com/fr/) · [Standalone simulator](ReachLab.html)

## Operator defaults

All three trucks start with water slosh on, Medium acceleration, Medium coast and **Plug then lock**. The 25-second timeout covers tilt and lowering on the 7500 and 4250. The 5500 has a fixed Medium acceleration profile and the timeout applies to lowering. To reset a saved coast preference, choose **Setup → Defaults → Start run**. The selected truck stays the same.

## 4250 Dockstocker turn limits

With the forks low, the ground speed cap eases to **8 km/h at 8°** of rear steering, **5 km/h at 25°** and **4 km/h at 40°**. Each transition takes 1.5 simulated seconds. All three limits apply to left and right turns in forward and reverse. You can change the angles and speeds in **Setup → Steering speed limits**.

## Try the new 7500 steering

At rest, hold **A** until full left lock. Release it and hold **D** all the way to the right. The return rate reaches 119.2°/s, falls to 35°/s at straight, then climbs to 91.7°/s on the other side. Press **F** to centre exactly. The same response applies in the opposite direction.

[Compare full sweeps with 3.0.9 and the sketch](verification/steering-preview.html) · [Steering model and checks](REFERENCE.md#short-taps-and-centre-crossings)

## Documentation in English and Canadian French

Press **H** and choose **Français** to switch the field guide and its links. Both languages are available offline. Driving controls and the setup screen keep their English names.

| Document | English | Français |
| --- | --- | --- |
| 7500 | [Reach](guides/7500.html) | [Chariot à mât rétractable](fr/reachlab/guides/7500.html) |
| 4250 | [Dockstocker](guides/4250.html) | [Chariot à contrepoids](fr/reachlab/guides/4250.html) |
| 5500 | [Order picker](guides/5500.html) | [Préparateur de commandes](fr/reachlab/guides/5500.html) |
| 3.0.3 tests | [Traction](reports/traction/index.html) | [Adhérence](fr/reachlab/traction/index.html) |
| 3.0.9 tests | [Acceleration](reports/acceleration/index.html) | [Accélération](fr/reachlab/acceleration/index.html) |

The report titles identify the simulation version used to collect the results. The documentation revision is 3.1.4. The numerical data in both languages comes from the archived reports.

## Try the lights

Open **ReachLab.html** locally in Chrome. Choose **Dockstocker → HD → 09 · Empty container**. The corrugated box has no interior fixtures. The yellow lamp at the door starts on. Press `\` to turn it off, drive in forks first and press **F7**. Look up to operate the rocker under the overhead guard. The truck’s rear blue beam also follows the model and casts shadows.

Compare that view with **07 · Empty trailer**, which has a channelled metal floor and five twin-strip lights. The [HD guide](features.md#hd-lighting) describes all five bays, lamp controls, performance checks and rendering limits.

The HD loader renders six overlapping views behind the loading screen. Your first look around the cab should need fewer new uploads. The simulation clock stays stopped until the first normal frame finishes. [First-look checks](verification/hd-first-look.md)

HD starts at **Native** to keep the instrument display and warehouse sharp. On a 2560 × 1440 canvas this uses all 2560 × 1440 pixels. For more headroom, select **Auto** or **Fixed · 75%**. Press **F3** to see the active scale.

HD uses the original soft shadow filter. The shadow camera travels with the truck, so a straight run no longer moves the overhead guard through the shadow grid. Small ceiling reflections on curved grips are filtered, while broad reflections on the painted hood and the diffuse light around the drain remain visible.

Desktop still starts in Standard at 240 TPS. Touch still starts in Low at 120 TPS. HD is optional and keeps the selected tick rate. **F6 → Dock 07 → Test in 3D** compares 60, 120 and 240 TPS at the current graphics quality. It can save a local JSON report.

## Earlier releases

## New in 3.0.9

**Polished fork steel.** Press **5** and rotate the Blades view to see reflections move across the bare steel on all three trucks. Painted areas keep their original finish. Press **R** to see the same stress colours as before.

**Slower launches.** The 7500 Reach and 4250 Dockstocker ease up to their existing top speeds. Try **Setup → Travel acceleration** to compare Medium with Soft or the previous Hard launch. See [measurements and sources](qa/acceleration.md).

[3.0.9 checks](verification/release-3.0.9.md)

## New in 3.0.8

**Steering on the Reach and Order Picker.** Tap **A** or **D** for a small adjustment. In 3.0.8, steering speed rose evenly after 100 ms. A fresh turn reached the normal rate in 300 ms at rest, 425 ms at 6 km/h and 550 ms at 12 km/h. On the way back, the wheel keeps turning quickly until the last 6°, then briefly catches at straight. Release there in Hold mode to keep the wheels straight, or hold through the catch to turn the other way. The opposite turn picks up faster at low travel speeds. The mobile steering arrows work the same way.

**See how the forks bend.** Blades (**5**) shows the pallet by default on all three trucks. Press **R** for a colour map from heel to tip, individual blade readings and the larger root moment. Lower the bare tips onto a pallet and watch the upward reaction bend the steel while the cargo scale stays at zero. On the Reach and Dockstocker, follow the colours up each vertical shank and across the carriage bars. Pin a height on either shank band to compare the left and right forks as the load shifts.

[Interactive steering comparison](verification/steering-3.0.8.html) · [3.0.8 checks](verification/release-3.0.8.md) · [Earlier 3.0.7 measurements](verification/release-3.0.7.md)

## New in 3.0.6

**7500 cab view.** The driver stands higher and farther forward. At the 98° field of view used in 3.0.6, the cab monitor, leading edge of a low, retracted bare pallet and part of the steering wheel fit together. If you saved a narrower view, choose **Cab → FOV → Reset** and press **Home**.

**7500 lift tracking.** Follow now leans back and slightly farther right as the load rises above eye level. It looks through the guard from the same side when you set down a pallet. Drag to override the view. Mast steel, cargo and the backrest can still block the pallet edge.

**4250 rear light.** Press **3** for Overhead. The lamp under the rear guard projects a blue spot about 3.4 m behind the bumper on level ground. Watch it sweep around a corner or cross a sloping dock plate. It stays on while the powered truck is occupied, even at rest.

[3.0.6 camera and lighting checks](verification/release-3.0.6.md)

## New in 3.0.5

**7500 cab view.** Version 3.0.5 introduced the 98° vertical field of view on the Reach and a lower stance. If you already saved a different lens, choose **Cab → FOV → Reset** and press **Home**. The Dockstocker and Order Picker keep their 90° defaults.

**Steering through centre.** Hold A or D from a large steering angle on the Reach or Order Picker to carry speed into the opposite turn. Small corrections still slow to tap speed at centre. Release the key to stop in Hold mode. Tap again for fine adjustments.

**4250 Dockstocker.** The cab now looks 20.8° down at the default field of view. The joystick, red cover, upper display and mast crown stay in frame. Press **Home** to reset your view.

**7500 Reach.** Open **6 → Display** and press **K**. As you extend the forks, the blue bumper moves away from the camera on the mast. A pallet can block the picture. Press **4** for the assisted fork view, which still looks past the pallet. The [verification notes](verification/release-3.0.5.md) cover the new guard, its estimated position and the hydraulic details.

## New in 3.0.4

**Cab views.** The Order Picker starts higher and farther right, looking down past the mast guard to the controls. The Reach looks down across the console with a smaller height increase. Press **Home** to restore the travel view. Both trucks used a 90° field of view in 3.0.4. The Dockstocker retains its previous camera position.

**Order Picker head movement.** With automatic turns on, the view tilts down as the platform rises. Beside a rack, the driver glances towards the nearer shelf while keeping the console in sight. When reversing, the driver steps towards that rack and looks back along the forks. The driver moves back to centre as the row ends. Drag or lean to aim manually.

**Orbit in rack aisles.** Press **2** for a raised view from the fork end of any truck. The camera looks along the aisle from the open side, keeping the truck and pallet in frame. Drag or zoom to take over. Press **2** again to restore the default.

**Overhead clearance.** The red pipes, lights and steel roof members now stop a lift and make contact during travel. Full lift is still available between them. The 5500 Open floor start moves 0.68 m sideways to leave room for a full lift.

## New in 3.0.3

**Illustrated references.** Open **Help → Controls** to explore the [7500 Reach](https://lysergikproductions.com/reachlab/guides/7500.html), [4250 Dockstocker](https://lysergikproductions.com/reachlab/guides/4250.html) and [5500 Order Picker](https://lysergikproductions.com/reachlab/guides/5500.html). The [offline guides](guides/) include the diagrams, controls and calculations. Each guide links to original documents and photographs.

**Quick start.** Choose Reach, Dockstocker or Order Picker. Each button goes straight to that truck’s settings. Automatic head turns start on and dock snow starts off. Choose empty forks, a bare pallet or any gross load up to the truck’s nominal capacity. The 5500 starts with a bare pallet for Order run.

**Cab controls.** Version 3.0.3 introduced a 90° vertical field of view on all three trucks. Fine mode halves the visible travel of the joystick and lift thumb lever on all three models. Switching ranges with either control held eases both the lever and its command into the new range.

**Reach traction.** A full opposite lever command now keeps the 7500 rolling through a straight reversal on dry concrete. Snow, wet tread and abrupt steering can still break grip. The motor controller lets the drive spin briefly, cuts current progressively, then eases torque back as grip returns. **Shift + V** shows the motor estimate separately from battery current. See the [test notes](verification/release-3.0.3.md) for the evidence and assumptions.

**Steering and visibility.** In 3.0.3, the Reach and Order Picker took one second to reach full steering speed into a turn. On the Reach, steering back towards centre takes just 450 ms to reach full rate. The maximum rate falls smoothly with ground speed. Both trucks slow the steering near straight ahead. Distant pallet labels fade from view. The [interactive traction report](https://lysergikproductions.com/reachlab/traction/) compares acceleration and full-speed plugging. An [offline copy](verification/traction-3.0.3.html) is included in the source.

**Support.** The desktop header has a heart shortcut to the support panel. Both layouts keep the same option in Help.

## New in 3.0.2

**Receiving doors** — Docks 01–11 share one sectional door design. The same lift hardware, tracks, controls and teal number plates appear at the open and closed bays. Door 12 keeps its compactor. The door plates and rack beams no longer carry cargo names or clearance signs. Open the receiving counter to check the contents of a trailer.

**Dock and trailer rendering** — The header ends now clear the ribbed warehouse wall. Inside each trailer, the lining and the outer skin face opposite directions so the side panels stay steady as the camera moves.

**Fork bar stress** — Press **5** and **R** on the 4250 or 7500 with standard forks. Direct blade contact now contributes to each fork reading, the upper and lower bar estimates and the tilt pressure. A bare fork pressing against a rack can load the bars with zero cargo on the scale. See the [3.0.2 checks](verification/release-3.0.2.md).

## New in 3.0.1

**5500 pallet guides** — The angled steel guides now steer an off-centre stringer towards the jaws. With a light pallet, hold **L** or **Hold pedal** as you reverse, then release once the pallet is seated. [See the same pickup before and after the fix](verification/release-3.0.1.md#5500-pallet-guides).

**Rack aisle exits** — White STOP lettering sits inside a red strip on the right as you leave a rack aisle. The 60 strips include 30 at the centre aisle. Through traffic has priority there. The strips are visual cues. They never apply the brakes or change wire guidance.

**Footsteps** — Six quieter shoe sounds replace the repeating thump.

Open the standalone build, stop the truck and press **Tab** to step off. Walk with **W A S D** or hold **Shift** for a quicker pace. In **Help → Sound**, adjust **Footsteps** independently of the truck. Set it to zero for silent walking.

The suspended STOP panel and its mounting hardware between doors 09 and 10 have been removed. The yellow rack outlines are unchanged. See the [3.0.1 checks](verification/release-3.0.1.md).

## New in 3.0

**4250 Dockstocker** — Half throttle asks for 6.44 km/h with the forks low. In a turn with an 8 km/h limit, the target stays at 6.44. In a tighter turn with a 5 km/h limit it becomes 5.00. Reducing the lever from full to half in that tight turn leaves the target at 5.00.

**Phones and tablets** — Turn the wheel with one thumb and drag up or down on the right with the other. Lift your thumb to coast. On the 5500, open the gates and tap the actual cartons to pick them.

[Touch controls](#play-on-a-phone-or-tablet) · [Speed and rendering checks](verification/release-3.0.0.md)

## Standalone models

| Open in the browser | Explore | Offline HTML |
| --- | --- | --- |
| [CarriageLab 02.1](https://lysergikproductions.com/carriagemodel/) | Change reach, tilt and side shift. Compare the stress and deflection estimates up to twice the selected rated load. | [Carriage model](carriagemodel/index.html) |
| [7500 joystick](https://lysergikproductions.com/joystickmodel/) | Rotate the handle, operate the switches, compare the source photographs and see the control axes. | [Joystick viewer](joystickmodel/index.html) |

## Travel controls in 2.9.9

On all three trucks, ease off the lever to coast down to the new speed. You can also release travel, then reapply it below your rolling speed. The motor picks up the load as the truck reaches the requested speed.

**Move past neutral to plug.** More opposite input gives stronger braking. On the keyboard, try **Shift** with the opposite travel key for a light plug, then release Shift for full plugging. On touchscreens, use **Fine**. Keep the opposite command held to reverse.

[Stopping times and controls checks](verification/release-2.9.9.md) · [How the controller works](REFERENCE.md#coasting-and-plugging)

## Order picking in 2.9.8

**Press K** or tap **Wire** on the 5500 in Order run. The truck starts over the wire in aisle A. Watch the [five lights on the console](screenshots/tech-wire.jpg). When they stay on, manual steering is inhibited. Use W and S to travel and Space to brake. Press K again for manual steering. Each [wide aisle](screenshots/aisle-a.jpg) has one track beside each rack.

Reset in the FOV panel returns the active cab to its own default. At low lift, the 5500 starts 105 mm to the right and 100 mm above the neutral eye position. Default turn speeds are 0.3 km/h towards the tractor and 1.5 km/h towards the forks. The 7500 and 4250 retain their own turn speeds. Each truck saves its own view and turn settings.

**Open the gates with Q** at rest alongside a rack. The [cab turns towards the nearer shelf](screenshots/first-case.jpg). At each stop, press E twice or tap two cartons. The picker takes [one carton at a time](screenshots/load.jpg) and [stacks it](screenshots/mixed-stack.jpg) using only the space and support already available. A hard jolt can spill cartons. If the count drops, the pick list directs you to a replacement.

| Carriage stress | Wheel slip | Mass distribution | Battery voltage |
| --- | --- | --- | --- |
| [![4250 stress diagram](screenshots/tech-stress.jpg)](screenshots/tech-stress.jpg) | [![Speed and slip traces](screenshots/tech-wheels.jpg)](screenshots/tech-wheels.jpg) | [![7500 with a liquid load](screenshots/tech-mass.jpg)](screenshots/tech-mass.jpg) | [![Voltage during a lift](screenshots/tech-battery.jpg)](screenshots/tech-battery.jpg) |

[2.9.8 checks](verification/release-2.9.8.md) · [Homepage source](https://github.com/LysergikProductions/ReachLab/tree/gh-pages) · [5500 reference drawings and photographs](https://lysergikproductions.com/reachlab/guides/5500.html) · [Feature guide](features.md) · [Technical reference](REFERENCE.md)

## Travel calibration in 2.9.7

Try the **7500** on **Open floor** with empty forks. Press **V**, select a coast setting and release travel at 6 km/h. On level concrete, **Short** stops in about 2 seconds and feels like Medium in 2.9.6. The new **Medium** takes about 5.9 seconds, in line with a timed empty run. **Long** rolls for about 13 seconds with a little motor braking. Load and floor conditions affect the result.

The **4250 Dockstocker** gained eased transitions between steering speed limits and adjustable thresholds in 0.1° increments. See the [current defaults](REFERENCE.md#4250-steering-speed-limits).

See the [coast measurements and steering checks](verification/release-2.9.7.md).

## 5500 controls in 2.9.6

The 5500 has [curved steel jaws](screenshots/grippers.jpg) with smooth heels and three staggered rows of teeth. Open **6 → Clamp → Under covers** to see the [return springs and pull bars](screenshots/under-cover.jpg). Watch a stringer spread the jaws one at a time or hold **L** to pull both clear. The contact model uses the same curved edge you see on screen.

**6 → Pedal** shows the [recessed release](screenshots/pedal-up.jpg) at the bottom of the console. **6 → Handle** shows the [concave thumb lever](screenshots/picker-handle.jpg) moving with **↑ / ↓**. The 4250 and 7500 keep their original paddles.

See the [2.9.6 build checks](verification/release-2.9.6.md) and [modelling notes](PICKER-CHASSIS.md#pallet-clamp).

## Trying the grippers

Try **5500 → Setup → Pickup → Cartons → Bare 29 kg**. Hold **Shift + S** and watch the empty pallet slide ahead of the [spring-loaded grippers](screenshots/grippers.jpg). Hold **L** while driving in to [retract the jaws](screenshots/release.jpg). Let go of **L** and the [foot pedal](screenshots/pedal-up.jpg) returns immediately. Each spring presses its jaw against the runner. With heavier freight the runner can spread the jaws on its own.

With the pallet resting on the floor, **W** can [drag the pallet](screenshots/drag.jpg). If the tyres run out of traction the drive wheel spins. If the timber slips through the grippers the truck pulls free. To leave the pallet behind, hold **L** throughout withdrawal with **Shift + W**. On a touch screen, keep **Hold pedal** pressed with one finger while moving with another.

## Play on a phone or tablet

Choose **Play on mobile** on the [English homepage](https://lysergikproductions.com/) or **Jouer sur mobile** on the [French homepage](https://lysergikproductions.com/fr/). The regular Play link also detects phones and tablets. Open the game in a browser with WebGL 2. Landscape gives you a wider view of the warehouse. Portrait keeps the wheel and buttons below the scene.

- **Steer** by dragging the wheel in circles. Tap **Centre** to straighten. The yellow dot shows the axle angle.
- **Drive** by dragging vertically on the rightmost 40% of the scene or on the marked travel control. The place where you first touch is neutral. Travel increases with distance. Release to coast or cross neutral to plug. Drag farther in the opposite direction for stronger plugging. Hold **Brake** to stop.
- **Look around** by dragging the middle of the scene. Pinch to zoom. Tap the truck number for Setup or the speed readout for Instruments. **Menu → Use buttons** restores the steering arrows and travel buttons.
- **Pick an order** on the 5500. Tap **Wire**, hold **Raise** until the prompt changes, then release. At rest, tap **Open gates**, tap two visible Cobalt cartons at the requested bin, then tap **Close gates**. Each tap moves one carton. [See all touch controls](features.md#touch-controls).

[5500 order picking](screenshots/pick.png) · [5500 portrait controls](screenshots/portrait-5500.png) · [7500 controls](screenshots/drive-7500.png) · [4250 controls](screenshots/drive-4250.png)

The layout is selected when the page opens. Desktop windows and touchscreen laptops keep the usual controls at any size. For unusual browser settings, append `#touch` or `#desktop` to the page address and reload.

## Your first order

Choose **Order Picker**, leave **Order run** selected and press **Start run**. The 5500 starts beside the first bay in aisle A with a 29 kg empty pallet. Press **K** to follow the guide wire. Hold **Up Arrow** until the prompt changes to **Q · Raise gates**. Stop, open the gates with **Q** and press **E** twice to collect the two 14 kg Cobalt cartons. The scale now reads 57 kg. Close the gates with **Q**.

Follow the prompt through the remaining five stops. **S** moves forks first to the next bay. **W** leads with the power unit. Use **Shift** for finer adjustments. Press **End** to see the stack or **2** for Orbit. The [completed 12-carton order](screenshots/order-complete.jpg) weighs 185 kg including its pallet. Lower it onto the floor. Keep **L** pressed while withdrawing with **W**.

The 5500 turns the cab view with travel by default unless you have already saved a preference. To see the tips, choose **O → Open floor → Start empty**, start the run and hold **S**. A pallet can hide the steel. **End** looks farther down at the pallet. Adjust automatic turning in **Cab → FOV**.

Press **Z** to face the controls. Press **6** for the model inspection and choose **Mast**, **Platform**, **Clamp**, **Handle** or another live close-up. **R** shows an elastic bending estimate for each blade. The [illustrated reference](https://lysergikproductions.com/reachlab/guides/5500.html) has sliders for platform height and case count, plus the source documents and photographs. The same guide opens from **Controls** in the standalone build. External links require an internet connection.

| W · Truck first | S · Forks first |
| --- | --- |
| [![Mast and aisle from the 5500](screenshots/truck-first.jpg)](screenshots/truck-first.jpg) | [![Both tips above the cab instruments](screenshots/bare-tips.jpg)](screenshots/bare-tips.jpg) |

See the [mounted joystick](screenshots/picker-handle.jpg), [finger switches](screenshots/buttons.jpg) and [2.9.1 checks](verification/5500-checks.md).

## Work five trailers from any start

Press **F2** to find the doors. **Dock 02** holds the salt shipment and **Dock 05** has mixed freight. **07** and **09** start empty. Back out with a load from **11** and try transferring it to either outbound trailer. The receiving counter beside the ReachLab logo opens a plan of each deck.

**Dock 11** carries 24 stacks of 15 blue CHEP pallets. Take the bottom pallet for the full 435 kg or enter a higher layer to split the stack. Each pallet can move. Watch the load centre in **Inspect** as you cross the plate. Select a stack in the receiving panel to track all 15 layers.

**Dock 12** houses a guarded trash compactor. The hopper holds loose items. The press stays on standby.

**O → Trailer → Start run** lines up an empty 4250 with the left or right lane at Dock 02. A 7500 can move staged pallets into the racks, but its mast is too tall to enter the trailers.

## Break a fork in the experimental build

Open **O → Tip test → Fracture test → Start run**. Hold **Shift + ↑** for about one second. The 4250 starts with a 1.8 mm crack at the right heel and only 20 mm of its tip under a 3,200 kg test pallet. Watch the depth and stress intensity in **5 · Blades**. The loose steel falls, rings on impact and stays in the warehouse when you switch cabs.

Repeat with **Yield test** for the same lift on intact steel. You can also set the starting crack depth yourself. Other scenes start with intact blades. A hard impact or repeated loading can initiate a new crack during the run. **F8** preserves damage. **Backspace** restores the selected starting condition.

The fracture model uses estimated material properties. The [fracture model and tests](REFERENCE.md#fork-fracture) explain the assumptions, limits and tick-rate sensitivity. [Download the previous stable build, 2.7.4](https://github.com/LysergikProductions/ReachLab/raw/b8a8a7c02e716802836227d435d95df79911bfaa/ReachLab.html).

## See how much bend remains

Choose **O → Tip test → Yield test → Start run**. The 4250 starts in Blades view with just the right tip under a heavy test pallet. Hold **Shift + ↑** for about 1.3 seconds, release, then lower with **Shift + ↓** until the pallet rests on the floor. Watch the teal tip return towards the amber diamond. The gap from the dashed original line is the permanent bend.

All three trucks track permanent deformation independently on each blade. End contact, load position and the blade section all matter. A bend changes the steel you see and where the next contact occurs. Switching trucks and **F8** preserve it. Restarting restores the selected starting forks. See the [material model and checks](REFERENCE.md#permanent-bending) for estimates and limitations.

## Lift one side of a parked truck

Choose **O → End lift → Start run**. Press **5** to see the tips under D-05, then hold **Shift + ↑** for about a second. Use **2** to see which wheels leave the floor. Release Lift to hold the carriage, then lower with **Shift + ↓**.

Every parked truck can move, rock and tip. How much force a lift takes depends on the contact point and what still touches the floor. Both blades share one hydraulic limit. Try [the rear lift](features.md#lift-a-parked-truck) to compare the effect of raising or lowering the other truck’s forks. These are simulated physics experiments. The dimensions and pressure settings are estimates and cannot establish safe operating limits.

When another truck [lifts the parked 5500’s forks](screenshots/5500-external-lift.jpg), the empty cab rises along its guides. At the carriage stops, the cab starts lifting the telescoping rails too. The [simulated contact force](REFERENCE.md#parked-trucks-and-hydraulic-relief) rises from about 5.7 to 9.6 kN in this test.

## Plug in a truck

Choose **O → Charging → Start run** to line up with empty Bay 05 on the receiving floor. Park with the power unit nearest the charger and the forks pointing towards the dock doors.

| Truck | Enter power unit first | Leave forks first |
| --- | --- | --- |
| 5500 | Shift + W | Shift + S |
| 7500 and 4250 | Shift + S | Shift + W |
| Touch controls | Truck | Forks |

When the prompt changes, hold **Space** to stop and press **Tab** to step off. On touch, hold **Brake**, then choose **Menu → Exit cab**. The pack keeps charging while you drive another truck. Press **F2** or open **Map & fleet** for current and time remaining. Boarding reconnects the drive lead.

Four spares start on charge. The 5500 rests with its forks level. The other trucks tilt their forks down. The starting truck keeps its scenario pose. The simulated 24 V and 36 V lead-acid packs take about 7 h 52 min to go from 20% to full.

## See the blades flex

Choose **O → Push test → Empty → Start run**. Press **5**. Use **Shift + S** on the 5500 or **Shift + W** on the other trucks to push the first pallet with the tips. Each blade responds independently to the contact point and direction of force. The panel shows direct force in kN, tip movement in mm and one-second peaks. Back away to watch the blades recover. See [blade contact](REFERENCE.md#blade-contact) for how the model handles impacts and how to read the measurements.

## Try the two-deep lanes

Press **O → Pushback → Start run**. The 7500 starts opposite Dock 09 with a 1,100 kg pallet. A 900 kg pallet is already on the centre cart. Press **F4** to see the lane from the side and **2** for an outside view. Watch the four wheel contacts as the cart climbs the rails. Set the front pallet on the fixed rails, then retrieve it and watch the rear load roll back.

All twelve doors have three levels of three lanes. The lowered 4250 fits under the first beam. The 7500 hits it even with its mast fully retracted. The [feature guide](features.md#load-a-pushback-lane) walks through placement and retrieval.

## From the trailer to the top beam

1. In **O → Trailer → Start run**, take the 4250 into the trailer at Dock 02. Bring a pallet onto the receiving floor. Lower it fully and back the forks clear.
2. Reverse into a free green battery bay opposite Dock 04. Hold **Space** until stopped and press **Tab** to step out.
3. Walk to the rear step of **R-02**. Press **Tab** when the boarding prompt appears. The truck opens in Cab view.
4. Return to your pallet in the 7500 and choose an empty rack position. **F2** shows the 15 aisles, cross aisle and parked fleet.

All five trailers, the stock, truck positions and batteries stay in the same run. Applying a new Setup or restarting resets the warehouse. The earlier 2.6 truck screenshots below illustrate the vehicle controls. The building and fleet have changed.

## Start driving

1. Save [ReachLab.html](ReachLab.html) to your computer. The versioned standalone file works the same way.
2. Open the saved HTML in Chrome or Edge with WebGL 2 enabled. The models, warehouse, audio and fonts are included.
3. Choose a truck, set your starting load and select **Start run**. Press **O** for Setup to change the scene or access more settings.

| Action | Controls |
| --- | --- |
| Step off or board at a sidegate on the 5500 or the rear step on the other trucks | Tab |
| Walk in first person or quicken the pace | W A S D · hold Shift for brisk walking |
| Look around on foot | Mouse · drag or use arrow keys · Esc releases the pointer |
| Show the floor plan and fleet batteries | F2 |
| Show the nearest pushback lane from the side | F4 |
| Travel power unit first or forks first on the 5500 | W / S |
| Travel forks first or power unit first on the 4250 and 7500 | W / S |
| Steer or centre the steering | A / D · F to centre |
| Brake by releasing the simulated deadman pedal | Space |
| Raise or lower the forks | ↑ / ↓ |
| Face rack, other side or console on the 5500 | → / ← / Z |
| Automatic wire guidance / manual steering on the 5500 | K |
| Open or close gates, pick case, retract grippers, toggle tether | Q / E / hold L / X |
| Side shift or tilt on the 7500 and 4250 | ← / → · Z / X |
| Extend or retract on the 7500 | E / Q |
| Make fine movements | Hold Shift |
| Cab, Orbit, Overhead, Blades or component inspection | 1 / 2 / 3 / 5 / 6 |
| Fork camera on the 4250 and 7500 | 4 |
| Pause or step forward | P · period |
| Open help or restart the run | H · Backspace |

## The 7500 and 4250 steering systems

| 7500 single reach | 4250 Dockstocker |
| --- | --- |
| [![7500 at the pushback rack](screenshots/dock-07.jpg)](screenshots/dock-07.jpg) | [![4250 moving freight near receiving](screenshots/tech-wheels.jpg)](screenshots/tech-wheels.jpg) |
| A pantograph extends the carriage by 577 mm. The steering disc makes six revolutions between locks and can keep turning against the stop. | The whole mast tilts. The steering crank stops physically at either lock, and the travel speed cap eases down as the wheels turn. |

To see the difference, press **6**, select **Console → Operator view**, and hold **Shift + A** or **Shift + D**. The 3D spinner follows the same movement as the cab overlay. Both trucks steer back as soon as you reverse the input.

## Inside the cab

![Operator view from the 4250 facing a loaded trailer at Dock 02 with the fork camera, steering and stability instruments visible](screenshots/tech-trailer.jpg)

Select **Trailer** in Setup to line up with the salt at Dock 02. Press **K** to enlarge the camera preview. Press **V** to compare ground speed with the speed of each tyre while crossing the dock plate.

See [features.md](features.md) for more scenes, cameras, input options and instruments.

## Build from source

Node.js 24 and npm are needed to rebuild the simulator. Run these commands from the project root.

```sh
npm ci
npm run build
npm test
node qa/spinner-sweep.mjs
```

The build produces **ReachLab.html** and separate 60, 120 and 240 TPS launchers. The main file starts at 240 physics ticks per simulated second on desktop. Touch mode starts with Low graphics and 120 ticks per second. Tap the current rate in the menu to change it. [REFERENCE.md](REFERENCE.md) covers the model assumptions, source map, browser checks and static model exports.

## Optional support

Click the heart in the desktop header or choose **Help → Support development** on either layout to view or copy the PayPal link. The simulator only opens PayPal when you choose **Continue to PayPal**. You choose the amount there. All features stay free for everyone.

## Scope and licence

ReachLab is an independent simulation. Dimensions and responses include estimates. Use it to explore the model. It cannot establish safe working limits or replace operator training.

ReachLab is distributed under the [GNU General Public License version 3 only](LICENSE). See [Third-party.txt](Third-party.txt) for the renderer, fonts and sound credits, and [audio/README.md](audio/README.md) for the recording sources.
