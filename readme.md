# ReachLab 2.7.1

Drive a reach truck in a narrow aisle, place a pallet on a rack or unload a trailer with a Dockstocker. ReachLab is a 3D forklift simulator that runs offline in a desktop browser. The instruments show how steering, lift height and load position change the forces on the truck.

[**Download ReachLab 2.7.1**](https://github.com/LysergikProductions/ReachLab/raw/refs/heads/main/ReachLab.html) · [Feature guide](features.md) · [Technical reference](REFERENCE.md) · [Cab and vehicle screenshots from 2.6](screenshots/)

## Try the two-deep lanes

Press **O → Pushback → Start run**. The 7500 starts opposite Dock 09 with a 1,100 kg pallet. A 900 kg pallet is already on the centre cart. Press **F4** to see the lane from the side and **2** for an outside view. Watch the four wheel contacts as the cart climbs the rails. Set the front pallet on the fixed rails, then retrieve it and watch the rear load roll back.

All twelve doors have three levels of three lanes. The lowered 4250 fits under the first beam. The 7500 hits it even with its mast fully retracted. The [feature guide](features.md#load-a-pushback-lane) walks through placement and retrieval.

## From the trailer to the top beam

1. In **O → Trailer → Start run**, take the 4250 into the trailer at Dock 02. Bring a pallet onto the receiving floor. Lower it fully and back the forks clear.
2. Park near the green battery bays by Dock 03. Hold **Space** until stopped and press **Tab** to step out.
3. Walk to the rear step of **R-02** or **R-03**. Press **Tab** when the boarding prompt appears. The truck opens in Cab view.
4. Return to your pallet in the 7500 and choose an empty rack position. **F2** shows the 15 aisles, cross aisle and parked fleet.

The trailer, stock, truck positions and batteries stay in the same run. Applying a new Setup or restarting resets the warehouse. The earlier 2.6 truck screenshots below illustrate the vehicle controls. The building and fleet have changed.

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

Select **Trailer** in Setup to start at Dock 02 with 24 pallets. Press **K** to enlarge the camera preview. Press **V** to compare ground speed with the speed of each tyre while crossing the dock plate.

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
