# ReachLab feature guide

[Start driving](readme.md) · [Technical reference](REFERENCE.md) · [Full-size screenshots](screenshots/)

## Pick a starting scene

Press **O** to open Setup. The scene sets the initial position, load and task. Restart with **Backspace** to repeat a run with the same conditions.

| Try this | What to watch |
| --- | --- |
| Open floor | Start empty or select a pallet mass. Compare coasting, braking and reversing direction. |
| Pickup | Line up with a floor pallet. Change insertion depth to see which part of the load the forks support. |
| Rack | Start above a beam with the 7500. Lower the pallet, watch the scale unload and retract with Q. |
| Aisle | Check steering clearance from the cab, then switch to Overhead to see the path of the rear end. |
| Trailer | Use the 4250 at Dock 02. Remove pallets and observe bed height and pitch as cargo leaves the trailer. |
| Dock | Toggle snow on the dock plates. Compare individual tread speeds and wetness with ground speed. |
| Turn test | Run the same steering and braking sequence with different lift heights or load centres. |

![Reach truck operator view looking between the racks with the mast, steering dial, fork preview and live load readings](screenshots/reach-cab.jpg)

## Compare the operator stations

| ReachWorks 7500-R45TT | ReachWorks 4250-C40TT |
| --- | --- |
| [![7500 console, steering disc, joystick, pedal and rear entry](screenshots/reach-controls.jpg)](screenshots/reach-controls.jpg) | [![4250 operator station with crank, joystick and footwell](screenshots/dockstocker-controls.jpg)](screenshots/dockstocker-controls.jpg) |
| Single reach with a 7.645 m lift and 0.577 m reach | Counterbalanced truck with a 4.775 m lift and a tilting mast |
| The steering disc turns three revolutions from centre to either lock. It can keep spinning at the stop. | The crank stops at either limit. Continued input adds no rotation. Reversing moves the steering immediately. |
| E and Q operate the reach mechanism. | E and Q depress the two red switches on the shared handle. The carriage stays in place. |

**Count the turns.** In Cab, hold **Shift + A** until LOCK appears. Reverse to **Shift + D** and count the spinner passes. The 7500 uses the six-turn count observed at slow speed for all steering rates. The yellow dot tracks the wheel angle. The reach truck’s lock-to-lock turns and the Dockstocker’s steering ratio are saved separately.

**Try a tight turn.** Watch **Ground** at the far left of the driving panel. With travel limits enabled, the 4250 changes the cap to 8 km/h from 20° and 4 km/h from 50°, in either direction. Each change takes one simulated second. These are adjustable estimates in **Setup → Steering speed limits**. The height limit can reduce speed further.

![4250 steering motor, sprocket, chain and rear tyres in inspection mode](screenshots/dockstocker-steering.jpg)

## See the working edge

| Key | View |
| --- | --- |
| 1 | Cab. Drag to look, right-drag to lean, Alt + wheel to adjust eye height. |
| 2 | Orbit. Drag to rotate around the truck and use the wheel to zoom. |
| 3 | Overhead. Watch the path through an aisle or turn. |
| 4 | Forks. Look along the blades from the carriage. |
| 5 | Blades. Inspect the fork position and contacts. |
| 6 | Inspect. Choose a mechanism, isolate supported assemblies and move the controls. Esc returns to the warehouse. |

With **Follow pallet edge or fork tips** enabled, the cab view eases back as the fork undersides pass eye level. It makes smaller corrections as the carriage slows. Move the view manually to take over. **Home** or a new lift command that moves the carriage resumes tracking above eye level.

![7500 integrated display with a live fork camera, lift height, load, battery, linear speed gauge and tilt](screenshots/reach-display.jpg)

The white triangle fills left to right as ground speed approaches the truck’s unrestricted top speed. Half speed fills half the width. The camera shares this screen by default.

- Below 3 km/h, tap the preview or press **K** to enlarge it. Repeat to restore the instruments.
- At the cutoff in either travel direction the preview disappears. Slowing down brings it back.
- Once the inner mast starts to extend, the camera fills the display at any speed. The model changes stages at 1.395 m on the 4250 and 2.083 m on the 7500.
- **Cab → FOV** lets you adjust the speed cutoff, choose a separate monitor or set the camera to follow fork tilt.

## Handle different loads

Vary pallet mass, load centre, lateral offset and height. Compare both fork tips under an uneven load. Try a partially filled water tote to see the effect of slosh, or select the drum gripper and use **Enter** to open and close its jaws. Fork extensions change the reach of the blades and their bending response.

## Read the instruments

| Control | What it shows |
| --- | --- |
| G | Centre-of-gravity markers and their position relative to the support area |
| I / Shift + I | Detailed measurements and the individual component masses |
| V | Ground speed, individual wheel speeds and steering response |
| Shift + V | Battery and electrical load, including voltage drop during plugging |
| R | Carriage stress estimates, fork reactions and tilt forces for supported configurations |
| F3 / F6 | Rendering and physics rates, plus a repeatable comparison at three tick rates |
| P / period | Pause and advance one thirtieth of a simulated second |
| T | Cycle through normal speed and three slow-motion rates |

The stability display projects the support margin half a second ahead. A run can be saved as CSV in Help. See the [model notes](REFERENCE.md) for what is calculated, which values are estimated and how to repeat the tests.

## Choose your controls

- **Keyboard** — Hold Shift for finer control. Y toggles automatic steering centring. F centres once. L levels the forks.
- **Mouse** — Press J to set neutral and start mouse travel. Left and right buttons raise and lower. Use middle drag to look and Alt + middle drag to lean. Esc exits.
- **USB** — In the USB panel, calibrate a compatible controller and assign the optional steering and pedal inputs.
- **Audio** — Hold B for the horn or use M to mute. Hydraulic sounds follow lift and lowering, and contact sounds distinguish steel and wood.
