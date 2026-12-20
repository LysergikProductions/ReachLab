# 4250 operator compartment · ReachLab 2.6.5

The operator confirmed that the workplace Dockstocker uses the Reach truck’s handle, including both red switches. This version uses that same grip assembly on the original 0.515 rad angled mount. Its bearing cradle has been fitted to the shared grip. The primary controls are described in the [7500 notes](7500-cab-references.md).

The single left display in 2.6.4 combines instruments with a fork camera. Its controls follow the requested workplace behaviour. The housing, mount and optional right-hand monitor are simulator design choices. The estimates for turn speeds and angles are adjustable in Setup.

## Steering stops in 2.6.5

The operator confirmed that the 4250 crank stops at either end of travel. The crank and overlay are now bound to the rear steering angle by the previously selected ratio. The 7500 retains its free-spinning disc. See the [lock-to-lock sweep](7500-spinner-sweep.log) for checks on both trucks.

## Reading the photographs

View the truck from its entrance with the forks pointing away. The operator stands sideways with their hip at the right pad, left hand over the steering crank and right forearm supported along the front console. Compare the two hands in the [Johnston Equipment operator photograph](https://www.johnstonequipment.com/-/media/raymond/trucks/counterbalanced-4150-and-4250/767x538-carousel/767x538_intuitive_handles.jpg?h=372&hash=1338EE631CF60E530C3AFBA6468AD8D9&la=en&rev=1b95495265f5458fba786694a6e70669&w=530) with the [Brownlie design photographs](https://www.brownlie.com/raymond-standup-counterbalanced-forklift). The [standing position](https://www.johnstonequipment.com/-/media/raymond/trucks/counterbalanced-4150-and-4250/767x538-carousel/767x538_sucb_comfortstance.jpg?h=372&hash=852C0E1068299E0F3F34FE4C11D0A49E&la=en&rev=1d87a0b7e85043bc96c2500cb91379db&w=530) and [compartment](https://www.johnstonequipment.com/-/media/raymond/trucks/counterbalanced-4150-and-4250/767x538-carousel/comfortablecompartment.jpg?h=372&hash=AE65812BEFC43D784831DA31FEA733FB&la=en&rev=0ae28597c5314bd3bcb79bda35a63557&w=530) photographs show how the floor and entry relate to that posture. The views belong to the stand-up counterbalanced family and do not establish every option on a C40TT.

I used a [4250 photographed for Purple Wave, item EV1838](https://www.purplewave.com/auction/251008/item/EV1838/Raymond-4250-Warehouse_Forklift-Warehouse_Forklift-Kansas) to check the cab of an assembled truck. Its mast configuration differs from the simulated truck. These photos guide the station, sheet metal and overhead guard only. The TT mast retains its [separate dimensional reference](4250-references.md).

| Photographic detail | Construction in this version |
| --- | --- |
| [Side elevation](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838Z.JPG) and [rear three-quarter view](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838E.JPG) | Sloping front upright, straight rear upright and cantilevered grille. The right side above the pad stays open. |
| [Rear left](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZK.JPG), [overhead](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZL.JPG) and [rear right](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZP.JPG) | Offset opening, left cabinet, front cowl, right hip cushion and elbow pad. The controls face the operator diagonally. |
| [Floor](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZJ.JPG) | Inclined tread surface and a separate D-shaped presence pedal near the base of the left cabinet. |
| [Crank](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZM.JPG) | Rounded triangular insert, central bearing, short rotating arm and raised spinner. The insert stays fixed. |
| [Single-axis grip](https://www.johnstonequipment.com/-/media/raymond/trucks/counterbalanced-4150-and-4250/767x538-carousel/4250controlhandle.jpg?h=372&hash=FBB0FB323465DD9509DDFEDDABB9D6BE&la=en&rev=6140188cef6346cdbc286d67357fc8b6&w=530) and [installed handle](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZN.JPG) | These catalogue examples informed the earlier mount angle. The workplace description determines the fitted handle and its switches. |
| [Instrument panel](https://d323w7klwy72q3.cloudfront.net/i/a/2025/20251008ve/EV1838ZO.JPG) | Recessed display, switch bank, key and red disconnect. The speed and charge graphics are simulator readouts. |

## What was estimated

The photographs constrain shapes, relative location and handedness. The published truck dimensions constrain scale. There is no calibrated multi-view survey or dimensioned control drawing here. The positions below are rounded simulator coordinates. Positive X goes to the right as viewed from the entrance, Y is height from the road and negative Z points towards the forks. The origin is on the road at the rear steering axis.

| Reference point | X (mm) | Y (mm) | Z (mm) |
| --- | ---: | ---: | ---: |
| Default eye position | 163 | 1,808 | −67 |
| Operator mass centre | 205 | 1,139 | −71 |
| Steering spindle at crank base | −237 | 1,097 | −11 |
| Travel lever bearing | 33 | 1,120 | −331 |
| Presence switch hinge | −26 | 283 | −209 |

The crank radius is 106 mm. The model uses ±20° travel, ±25° of thumb motion, an 11° rocker limit, 2.6 mm red switch travel and 3 mm horn travel. These are visual estimates. The steering ratio, switch functions and drive response use ReachLab control assumptions. The optional fork camera screen is a simulator aid. The cab and guard mass remains a lumped estimate. The operator mass follows a fixed sideways stance even when the camera leans.

## Inspecting the result

Press **6**, choose **Console**, then toggle **Operator view** to look down from the standard driving eye position. The toggle restores the previous console orbit. Select **Joystick** for a close-up. Try **Isolate** to see the red switches. **E** and **Q** depress them independently without changing reach, drive, pump sound or battery demand. With the simulator running, move the controls and check the live pivots. **U** hides the interface.

The automated checks in `test/dockCab.test.js`, `test/dockGuard.test.js` and `test/dockHandle.test.js` check mounted locations, pedal motion, pivot travel, guard profiles and truck switching. These are consistency and interference checks on this reconstruction. They do not establish shop tolerances or certify an actual machine.

### Local clearance audit

Run `node qa/dock-clearance.mjs` from the source directory after installing the project dependencies. The [sampled distances](4250-controls.log) are the smallest triangle-to-triangle gaps found in 81 positions of the control handle and 360 positions of the crank. The code tests each moving part against the surrounding stationary meshes and samples the two controls separately. Distances are reported in mm and rounded for diagnosis. The pivot shaft inside the moving grip, the spindle under the crank and the recessed seat in the dashboard are intentional mechanical interfaces. These are excluded from the free-space check.

The index reports travel in 40 increments either side of neutral at 40, and crank angle in 1° increments from the centre setting. The audit also checks the stationary well against the instrument housing, storage moulding and cushion. Tolerances, wear, deflection, clothing and hand clearance are outside this mesh test.

The [finger-side browser comparison](4250-switches.log) measures the red area of each switch on the rendered image. On the 1280 × 800 low-detail test, each key reduces only its own visible cap area. Run `LOW=1 QA_DIR=frames python qa/dock-browser.py` followed by `python qa/finger-check.py frames` with Pillow installed to repeat the image check. The independent geometry tests check actual travel in metres.
