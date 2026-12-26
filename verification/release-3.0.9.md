# ReachLab 3.0.9 checks

## Travel acceleration

Compare Medium, Soft and Hard on a straight dry lane using the 7500 and 4250. The [calibration notes](../qa/acceleration.md) cover the sources, timed measurements and regression tests. Check that Setup hides Travel acceleration for the Order Picker and retains the chosen level when you reopen a run.

## Seeing the fork tips against concrete

Start the 4250 Dockstocker with empty forks. Look down through the mast with the blades just above the floor. Try a little lift or side shift if the cover hides the tips. The exposed metal has dark sides, brighter bevels and a brushed top. As you move your head the highlight should travel across the blade. The scratches should stay in place.

Press **5** for Blades and drag from a low angle to a view from above. Compare the three trucks.

| Truck | Exposed steel | Paint to check |
| --- | --- | --- |
| 7500 Reach | Blade tops, sides and tips | Red vertical shanks |
| 4250 Dockstocker | Shanks, heels, blades and tips | Yellow and black extension sleeves when fitted |
| 5500 Order Picker | Worn top surface near the tips | Red roots and sides |

Press **R** twice. The first press shows the stress colours without the brushed finish. The second restores the original paint and steel. Repeat after changing trucks.

## Rendering

[The fork material](../src/forkSteel.js) uses a single shared 256 × 256 single-channel texture. The renderer averages the scratches at distance using mipmaps. [The fork mesh](../src/forkmesh.js) stores the grain coordinates on the unloaded profile, so wear follows the steel as it bends. A mask separates paint from exposed metal.

The regular warehouse lights still illuminate the scene. The material approximates broad overhead reflections from the viewing angle and surface normal. These highlights do not capture live images of the surroundings. They need no additional camera, render pass or network assets. An environment map takes precedence if supplied. The change is visual only.

## Reproduce

Run the following from the project root with Node.js and npm installed.

```sh
npm ci
npm run build
node --test test/forkSteel.test.js test/bladeColours.test.js test/crackArt.test.js
npm test
```

For optional browser checks, install Playwright for Python and its Chromium browser. Use CHROMIUM to select a local executable or SOFTWARE_GL=1 for SwiftShader. Set QA_DIR to keep the frames for visual comparison.

```sh
python3 qa/fork-steel-browser.py
LOW=1 python3 qa/fork-steel-browser.py
TOUCH=1 python3 qa/fork-steel-browser.py
```

The script loads the standalone HTML offline, checks the Stress readouts on each truck and turns the camera. Inspect the frames for contrast and highlight placement. Touch mode uses an emulated phone viewport.
