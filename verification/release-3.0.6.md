# ReachLab 3.0.6 verification

## Reach cab

In Chromium, the 7500 carried a 29 kg pallet with 4° back tilt, 37 mm left shift and the reach retracted. At 0.19 m the pallet shared support with the floor. The live display, front boards and part of the steering wheel were visible at the default 98° vertical field of view. The desktop layout check covered nine sizes from 800 × 600 through 2,560 × 1,322.

At 3.12 m, automatic tracking settled at 82 mm right of the truck centreline, compared with 72 mm in the starting view. The gaze pointed up 29.1°. Six of the seven rays to the leading underside cleared the guard. The mast and roof bars can still obstruct the view during motion. The camera keeps its right-hand bias when the load transfers to a shelf.

Run `node qa/sight-motion.mjs` and `node qa/sight-motion.mjs --down` to repeat the full lift and descent checks with the 7500 and 4250, empty and carrying 1,100 kg. Both runs include the 29 kg example. [The cab tests](../test/cabSight.test.js) also check manual override and the transition from tracking wood to tracking steel.

## Dockstocker rear light

The [guard tests](../test/dockGuard.test.js) use the actual 4250 lamp transform. They check the spot at five truck headings, on two dock plate slopes and with partial and complete beam obstruction. They check that the emitters and floor projection switch off together and come back on after power returns.

In the standalone build, press **3** on the 4250 to see the fork tips and blue light in one view. Press **2** and zoom out to see the projection from the side. The truck can be stationary for both checks. [The camera tests](../test/cabTurn.test.js) check the default overhead framing.
