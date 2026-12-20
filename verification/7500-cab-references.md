# 7500 operator compartment · ReachLab 2.6.5

## What to compare

Open **Setup → 7500** and apply the configuration. Press **6** and choose **Console → Operator view**. **U** removes the overlays. **Footwell → Data plate** gives a head-on view of the plate, and **Display** shows the live instruments. **Joystick → Isolate** shows the finger switches from the side facing away from the operator.

## Steering calibration in 2.6.5

The operator measured six full 360° rotations between stops by turning slowly at work. The simulation uses that count for both slow and rapid steering. The fast count remains an assumption. The steering overlay and the complete moving disc in the console share one continuous angle. The fixed bezel stays in place. The 4250 keeps its separate crank and ratio.

See [lock-to-lock sweeps](7500-spinner-sweep.log) for measured rotations of both rendered controls at each physics rate.

## Display behaviour in 2.6.3

The operator’s marked screenshot identifies the white triangular outline above the tilt reading as the travel speed indicator. The fill edge follows the magnitude of the horizontal chassis velocity, linearly across the base from zero to 12.9 km/h. Neither the drive wheel speed nor the current load-dependent speed cap changes this calibration.

The operator described the small live preview, touch expansion, speed cutoff and mast override. The exact speed setting was uncertain, so the initial 3.0 km/h value is adjustable. The compact arrangement around the preview, the 352 × 198 pixel inset on the 768 × 396 instrument canvas and tapping again to collapse are simulator design choices. The preview takes 22.9% of the active screen. The existing camera and guide markings carry over. The wider full-screen image preserves vertical field of view and includes a wider horizontal view.

The inner-rail trigger uses the same extension calculation as the 3D mast, including take-up and slack. The display remains in camera mode during a hold or reversal mid-transfer. Time spent with the camera enlarged changes no vehicle state. The display powers down with the existing simulated disconnect or a depleted pack.

## Reference evidence

| Area | Evidence used | Interpretation |
| --- | --- | --- |
| Operator position and steering | Overhead workplace video, especially around 7.8 s and near the end. Compare the operator positions on the [7500 Universal Stance page](https://www.raymondcorp.com/forklifts/reach-fork-trucks/7500-universal-stance). | A spinner and raised curved grip move with the disc. The flat metal writing surface is ahead of the disc. The operator's right side has a deep pocket and a transverse rear grip. |
| Lower console | Workplace close-up of the ignition and operator controls, including the opening frame. The older console is also visible in the [equipment gallery](https://www.yellowtagauctions.com/auctions/10115/lot/68703-raymond-7500-universal-stance-reach-forklift). | The workplace panel has an arched dark inset, a small card symbol and a grey round control. The key and spare key are on the sloping shoulder beside the joystick. The pen slot runs across the panel above the inset. The older keypad and LCD belong to a different equipment package. |
| Instruments | [Integrated display photograph](https://www.raymondcorp.com/-/media/raymond/trucks/reach-trucks/hero-features-820x725/820x725_integrated_display.jpg?rev=16eb4bf2b4ce4a2aab9e8d5a2622b3d3&la=en&iar=true&h=460&w=520&hash=0F93F998582C56135EFBCCCE8A9A7532) and the manufacturer's 7500 page. | The grey instrument housing sits high on a horizontal carrier, to the left of centre. Four outlined cells show speed, charge, tilt and steering. The left column uses live simulator measurements. The left screen also shows the fork camera. The optional separate monitor remains on the right. |
| Deadman pedal and tread | [7500-R45TT equipment inspection](https://www.rbauction.com/pdp/2015-raymond-7500-r45tt-4500-lb-reach-truck/14973828), [floor photo](https://cdn.ironpla.net/i/21643/417/59e47fc7-f41e-4ae4-8e13-fa1f096f0108-small.jpg), and the manufacturer’s operator-compartment photos. | The low pad has a straight edge towards the forks, a rounded edge towards the entry, and a narrow surround in the left portion of the mat. Two recessed retainers and rows of circular tread pads follow the floor photograph. The right vented wall faces into the well. |
| Emergency disconnect | [7500/7520 manual, 1112860E, section 7, tractor deck views](https://iparts.raymondcorp.net/iparts/docs/matrix/7500-7520_31001-Up_MM_1112860E.pdf), especially p. 7-11, fore/aft arrangement. | The red disconnect is fitted to the right side of the upper deck ahead of the key. The illustration shows an earlier truck. The location, cap size and colour of the collar on the workplace truck remain uncertain. |
| Plate | Workplace close-up of the bilingual plate, red steel panel and edge of the dark knee pad. | The new graphic is vertical below the bolster. Its model, dimensions and battery data describe the simulation. It uses the ReachWorks brand, omits workplace identifiers and does not give real operating limits. |
| Right-hand controls | Workplace overhead video and close-up images of the hand control. Compare Raymond's photograph of the secondary control on the 7500 page. | The main travel pivot, thumb control, rocker, finger switches and horn are unchanged. The rear grip and its directional diagram are modelled as fixed parts. |

The source package contains the reconstructed geometry and original simulator graphics. Workplace photographs, audio and footage used for this cab comparison are excluded.

## Fitted dimensions

Distances below are reconstructed in the simulator's frame. X increases to the right, Y is height above the road and Z decreases towards the mast. The origin lies between the rear wheels at road level.

| Component | X (mm) | Y (mm) | Z (mm) |
| --- | ---: | ---: | ---: |
| Primary travel pin | 340 | 1,241 | 67 |
| Rear grip | 342 | 1,259 | 246 |
| Steering bezel | −332 | 1,202 | 8 |
| Ignition | 260 | 1,292 | −272 |
| Disconnect base | 308 | 1,300 | −426 |
| Instrument housing | −215 | 2,080 | −526 |
| Plate centre | 0 | 516 | −139 |
| Pedal hinge | −122 | 328 | −12 |

The pedal measures about 134 mm across. With a foot on it, it lies nearly flush with the studded mat. **Space** represents taking the foot off, which raises the rounded end about 10.5 mm. No real switch travel or spring force was measured. Pedal operation uses the existing deadman logic.

## Geometry and behaviour checks

- [Reach control sweep](7500-controls.log) checks conservative clearance over the full steering rotation and grip stroke. The bearing contact and internal pivot are intentional interfaces.
- [Dockstocker control sweep](4250-controls.log) samples the angled mounting, crank and surrounding parts. The two exports carry independent instances of the same local handle geometry.
- [7500 Blender import](7500-blender-import.log) and [4250 Blender import](4250-blender-import.log) report a fingerprint of local grip geometry, part transforms, material assignments and colours. The truck-specific mounting transform is outside this comparison.
- [Steering pose check](7500-steering-clearance.log) compares the moving steering groups against the exported power unit, platform and instrument assembly at 49 steering positions.
- [Automated tests](tests.log) include pedal motion, live gauges, sightlines, power interruption, model switching and loaded Q/E response. [Browser checks](4250-browser.log) use the offline simulator.

These checks establish consistency of the virtual parts. Camera perspective, trim depth, guard construction, individual options and exact mounting positions retain uncertainty. The model cannot establish real clearances, suitability for repair or a safe load chart.
