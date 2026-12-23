# ReachLab 2.9.4 verification

The [full automated suite](tests-2.9.4.log) passed at 724 tests. After easing the pedal release from each jaw's starting position, the [13 clamp and cab checks](clamp-2.9.4.log) passed again. The [spinner sweep](spinner-2.9.4.log) measures the moving 3D knob and overlay separately from the axle at 60, 120 and 240 ticks per second.

The [offline desktop run](picker-browser-2.9.4.log) checks order picking, changing trucks, the 94 mm order pallet and a custom 38 mm runner, all 12 picker inspection views and the automatic turn. The [touch run](touch-drive-2.9.4.log) exercises all three trucks on emulated mobile Chromium. Both runs use software WebGL. They do not measure frame rate on physical devices.

The [fleet checks](charging-2.9.4.log) cover the floor map, walking to the relocated bank, boarding, a charging cycle and lifting D-05. The separate [P-03 lift fixture](../qa/parked-picker-view.py) starts with clear steel, raises the parked 5500 through physical contact and checks the runners and both stages in the rendered truck. The [solver test](../test/parkedPicker.test.js) follows it back down. All contact forces are simulation results.

The SHA-256 of ReachLab.html is `9e320e02bd56a63846d60512a323955e6f06fbc9d189f2373064952750ddd228`.
