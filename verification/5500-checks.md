# 2.9.1 verification

The [regression run](tests-2.9.1.log) passed 682 tests. After adjusting the framing on shorter windows, the [focused run](controls-2.9.1.log) passed 71 tests. It repeats camera, steering, switch and monitor checks and adds nine travel and control tests. The two runs overlap.

The [control tests](../test/pickerControls.test.js) check keyboard, mouse and calibrated USB commands, including neutral and conflicting inputs. They exercise both steering directions under power, order prompts, pallet withdrawal and finger switches. USB signals are simulated. The [camera checks](../test/cabTurn.test.js) project both unloaded tips through the cab lens at three platform heights, three fields of view and five window heights. They also cover raised-platform travel limits, precision travel, cooldown and resuming travel after looking at a rack.

The [offline Chromium check](../qa/picker-browser.py) used the 240 TPS build in Low graphics mode. Its [log](5500-browser-2.9.1.log) covers order picking, handle isolation, dismounting, reboarding, switching models, both travel directions and turning the automatic camera off. The check also verifies the built-in guide opens without a network request and keeps the 39 external source links.

| What to check | Rendered views |
| --- | --- |
| Both bare tips clear the speed panel in the normal cab view | [1140 × 720](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-tips-720.jpg) and [1440 × 900](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-tips-900.jpg) |
| Pallet boards naturally block the forks. The mast leads on W | [Pallet on S](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-pallet.jpg) and [truck first on W](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-truck-first.jpg) |
| The red finger buttons and roller share the grip used on the other trucks | [Mounted](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-grip.jpg) and [isolated](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/5500-switches.jpg) |

These runs exercise the simulator. They do not verify the dimensions of a factory-installed handle or test a physical USB controller.

# 2.9.0 verification

The [Node test log](tests-2.9.0.log) records 676 passes with no failures, cancellations or skips. The tests ran under Node.js 24.24.0 in a clean installation. The full suite includes the previous vehicle, dock, freight, battery and fork-damage tests. The 5500 scenarios are in [picker.test.js](../test/picker.test.js). The camera check in [cabTurn.test.js](../test/cabTurn.test.js) projects all six case positions through the operator camera after an End turn.

The [Chromium check](../qa/picker-browser.py) uses a deterministic animation clock and the keyboard and on-screen controls. Its [log](5500-browser.log) records the new order, one carton, model inspection, set-down, release, boarding and switches between all three vehicles. It opens the embedded reference in a separate tab, checks the 39 external links are present and selects the final case to confirm a 107 kg gross mass. No remote assets are fetched by either page. External links require a connection and their availability can change.

A full six-case drive including travel between bays runs in the physics tests at each simulation rate. The browser check exercises the first case and interface. The tests do not measure interactive frame rate on a particular PC, evaluate handling on physical equipment or validate any load rating.
