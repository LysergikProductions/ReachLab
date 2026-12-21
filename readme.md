# ReachLab 2.8.2

Drive a reach truck in a narrow aisle, place a pallet on a rack or unload a trailer with a Dockstocker. ReachLab is a 3D forklift simulator that runs offline in a desktop browser. The instruments show how steering, lift height and load position change the forces on the truck.

[**Download ReachLab 2.8.2**](https://github.com/LysergikProductions/ReachLab/raw/refs/heads/main/ReachLab.html) · [Feature guide](features.md) · [Technical reference](REFERENCE.md) · [Cab and vehicle screenshots from 2.6](screenshots/)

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

Both trucks now track permanent deformation independently on each blade. End contact, load position and the blade section all matter. A bend changes the steel you see and where the next contact occurs. Switching trucks and **F8** preserve it. Restarting restores the selected starting forks. See the [material model and checks](REFERENCE.md#permanent-bending) for estimates and limitations.

## Lift one side of a parked truck

Choose **O → End lift → Start run**. Press **5** to see the tips under D-05, then hold **Shift + ↑** for about a second. Use **2** to see which wheels leave the floor. Release Lift to hold the carriage, then lower with **Shift + ↓**.

Every parked truck can move, rock and tip. How much force a lift takes depends on the contact point and what still touches the floor. Both blades share one hydraulic limit. Try [the rear lift](features.md#lift-a-parked-truck) to compare the effect of raising or lowering the other truck’s forks. These are simulated physics experiments. The dimensions and pressure settings are estimates and cannot establish safe operating limits.

## Plug in a truck

Choose **O → Charging → Start run** to line up with bay 05 by Dock 03. Reverse slowly with **Shift + S**. When the prompt changes, hold **Space** to stop and press **Tab** to step off. Walk around the truck to see the charger cable plugged into the battery and the truck lead clipped to the body. Press **F2** for charge, current and time remaining. The pack keeps charging while you drive another truck. Boarding reconnects the drive lead. Press **6 → Battery** to inspect the connection.

Four spares start on charge, with their forks fully lowered and tilted down. The starting truck keeps its scenario pose. The simulated 36 V lead-acid packs take about 7 h 52 min to go from 20% to full.

## See the blades flex

Choose **O → Push test → Empty → Start run**. Press **5** and hold **Shift + W** to push the first pallet with the tips. Each blade responds independently to the contact point and direction of force. The panel shows direct force in kN, tip movement in mm and one-second peaks. Back away to watch the blades recover. See [blade contact](REFERENCE.md#blade-contact) for how the model handles impacts and how to read the measurements.

## Try the two-deep lanes

Press **O → Pushback → Start run**. The 7500 starts opposite Dock 09 with a 1,100 kg pallet. A 900 kg pallet is already on the centre cart. Press **F4** to see the lane from the side and **2** for an outside view. Watch the four wheel contacts as the cart climbs the rails. Set the front pallet on the fixed rails, then retrieve it and watch the rear load roll back.

All twelve doors have three levels of three lanes. The lowered 4250 fits under the first beam. The 7500 hits it even with its mast fully retracted. The [feature guide](features.md#load-a-pushback-lane) walks through placement and retrieval.

## From the trailer to the top beam

1. In **O → Trailer → Start run**, take the 4250 into the trailer at Dock 02. Bring a pallet onto the receiving floor. Lower it fully and back the forks clear.
2. Reverse into a free green battery bay by Dock 03. Hold **Space** until stopped and press **Tab** to step out.
3. Walk to the rear step of **R-02** or **R-03**. Press **Tab** when the boarding prompt appears. The truck opens in Cab view.
4. Return to your pallet in the 7500 and choose an empty rack position. **F2** shows the 15 aisles, cross aisle and parked fleet.

All five trailers, the stock, truck positions and batteries stay in the same run. Applying a new Setup or restarting resets the warehouse. The earlier 2.6 truck screenshots below illustrate the vehicle controls. The building and fleet have changed.

## Start driving

1. Save [ReachLab.html](ReachLab.html) to your computer. The versioned standalone file works the same way.
2. Open the saved HTML in Chrome or Edge with WebGL 2 enabled. The models, warehouse, audio and fonts are included.
3. The **4250 Dockstocker** starts with bare forks. Press **O** for Setup to choose the **7500 reach truck**, a load and a starting scene. Select **Start run**.

| Action | Controls |
| --- | --- |
| Step out or board at the rear cab step | Tab |
| Walk in first person or quicken the pace | W A S D · hold Shift for brisk walking |
| Look around on foot | Mouse · drag or use arrow keys · Esc releases the pointer |
| Show the floor plan and fleet batteries | F2 |
| Show the nearest pushback lane from the side | F4 |
| Travel forks first or power unit first | W / S |
| Steer or centre the steering | A / D · F to centre |
| Brake by releasing the simulated deadman pedal | Space |
| Raise or lower the forks | ↑ / ↓ |
| Side shift or tilt | ← / → · Z / X |
| Extend or retract on the 7500 | E / Q |
| Make fine movements | Hold Shift |
| Change view or inspect a component | 1–5 · 6 to inspect |
| Pause or step forward | P · period |
| Open help or restart the run | H · Backspace |

## Two truck models and their steering systems

| 7500 single reach | 4250 Dockstocker |
| --- | --- |
| [![7500 lifting a pallet on the open floor](screenshots/reach-load.jpg)](screenshots/reach-load.jpg) | [![4250 at the receiving doors](screenshots/dockstocker.jpg)](screenshots/dockstocker.jpg) |
| A pantograph extends the carriage by 577 mm. The steering disc makes six revolutions between locks and can keep turning against the stop. | The whole mast tilts. The steering crank stops physically at either lock, and the travel speed cap eases down as the wheels turn. |

To see the difference, press **6**, select **Console → Operator view**, and hold **Shift + A** or **Shift + D**. The 3D spinner follows the same movement as the cab overlay. Both trucks steer back as soon as you reverse the input.

## Inside the cab

![Operator view from the 4250 facing a loaded trailer at Dock 02 with the fork camera, steering and stability instruments visible](screenshots/trailer-cab.jpg)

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

The build produces **ReachLab.html** and separate 60, 120 and 240 TPS launchers. The main file uses 240 physics ticks per simulated second. [REFERENCE.md](REFERENCE.md) covers the model assumptions, source map, browser checks and static model exports.

## Scope and licence

ReachLab is an independent simulation. Dimensions and responses include estimates. Use it to explore the model. It cannot establish safe working limits or replace operator training.

ReachLab is distributed under the [GNU General Public License version 3 only](LICENSE). See [Third-party.txt](Third-party.txt) for the renderer, fonts and sound credits, and [audio/README.md](audio/README.md) for the recording sources.
