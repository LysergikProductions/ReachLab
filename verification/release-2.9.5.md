# ReachLab 2.9.5 verification

The [automated suite](tests-2.9.5.log) passed 744 of 744 tests. The [focused rerun](controls-2.9.5.log) covers 36 cab, steering lamp, gripper and beacon checks after the final switch trim adjustment.

## Pallet contact and release

[Run the floor sequence](../qa/picker-drag.mjs) with `node qa/picker-drag.mjs`. These [measurements](runner-force-2.9.5.log) use the bare 29 kg pallet, a 110 mm centre runner and the default floor. Distance includes the braking interval.

| Physics ticks/s | Pushed before stopping | Additional movement while inserting with L held | Gap with L held | Gap after letting go | Gap after withdrawal and pedal return |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 507 mm | <1 mm | 140 mm | 110 mm | 24 mm |
| 120 | 507 mm | <1 mm | 140 mm | 110 mm | 24 mm |
| 240 | 505 mm | <1 mm | 140 mm | 110 mm | 24 mm |

The [contact tests](../test/pickerDrag.test.js) also check a spinning drive wheel, overload slip, force limits, equal and opposite impulses, steering during a pull, a moving release and a short pedal tap. With an 850 kg pallet the [pickup tests](../test/picker.test.js) check that the truck and grounded load move together on the default floor and separate after release. The applied forces are simulated. Mechanical and timing assumptions are in the [chassis notes](../PICKER-CHASSIS.md).

## Browser checks

- [Desktop](picker-browser-2.9.5.log) covers all 13 picker inspection views, a 38 mm custom runner, 94 mm order pallet, case pickup, driving, parking, truck changes and automatic camera turns.
- [Touch](touch-drive-2.9.5.log) covers a two-finger pedal and travel hold, cancellation, rotation, all three trucks and hydraulic commands in emulated mobile Chromium.
- [Final HTML](picker-pedal-2.9.5.log) checks the handle, roller, [raised](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-pedal.jpg) and [lowered](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-pedal-down.jpg) pedal, [spring resistance](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-pushing.jpg), retraction, regripping and truck-first drag with the same empty pallet. At the first sample 25 ms after key release the pedal was already returning.

Run `python qa/picker-browser.py`, `python qa/touch-drive.py` and `python qa/picker-pedal.py` with Playwright and Chromium installed. These checks use software WebGL. They do not measure performance on physical phones or tablets.

The SHA-256 of ReachLab.html is `9a590c67802df2a4988f837dc5175396157f57a15c2bfedb54497315c2749ffd`.
