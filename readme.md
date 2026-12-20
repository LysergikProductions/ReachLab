# ReachLab

Drive a reach truck in a narrow aisle, place a pallet on a rack or unload a trailer with a Dockstocker. ReachLab is a 3D forklift simulator that runs offline in a desktop browser. The instruments show how steering, lift height and load position change the forces on the truck.

[**Download ReachLab 2.6.5**](https://github.com/LysergikProductions/ReachLab/raw/refs/heads/main/ReachLab.html) · [Feature guide](features.md) · [Technical reference](REFERENCE.md) · [Screenshots](screenshots/)

![ReachWorks 7500 extending a pallet of cartons onto a rack in the warehouse](screenshots/reach-at-rack.jpg)

## Start driving

1. Save [ReachLab.html](ReachLab.html) to your computer. If you see source code, use **Download raw file** on the GitHub file page.
2. Open the saved HTML in Chrome or Edge with WebGL 2 enabled. The models, warehouse, audio and fonts are included.
3. The **4250 Dockstocker** starts with bare forks. Press **O** for Setup to choose the **7500 reach truck**, a load and a starting scene. Select **Start run**.

| Action | Controls |
| --- | --- |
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

## Two trucks, two steering systems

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
