# ReachLab 3.1.2 · Release checks

## Check the changes

1. Launch any of the three trucks. Standard remains selected by default. In Setup, choose standard forks, select Light, Working or Heavy in Fork paint wear and start the run. Press 5 to inspect the pair. Compare the tips, shoulders and inside heels. Press R twice to check the return from the stress field.
2. Select a 4250. In Setup, check Steering speed limits. The rear swivel crosses the bands at 8°, 25° and 40° in both directions. The target ground speeds are 8, 5 and 4 km/h respectively. Allow 1.5 simulated seconds for each cap to settle. Other limits and the physical motion of the truck also affect the measured speed.
3. Walk to the charging bays. Compare the parked forks and the tread of the two parked Dockstockers with the chosen truck. The wear presets represent prior use. They do not advance with driving time.
4. Launch a 5500 in HD. Face the console during the double flash, then inspect the beacon from outside. The tractor cover and mast provide an approximate visibility test in the local lighting shader. The flash still lights nearby exposed surfaces.
5. Open the English and French landing pages on a local server. Each has a new HD warehouse image and eight screenshots. Use the white arrows, keyboard and touch to move along the row and open each image at full size. Check that reduced motion removes smooth scrolling.
6. On each truck, change the operator settings, start a run, and choose **Setup → Defaults → Start run**. Check that the same truck starts with water slosh enabled, Medium acceleration, Medium coast, Plug then lock and a 25-second timeout. The 5500 has a fixed acceleration profile and lowering only.

## Verification

- [Browser checks](../qa/defaults-browser.py) cover all three quick starts, custom settings, resetting and saved coast preferences. [Fleet checks](../test/truckDefaults.test.js) cover the spare trucks and the change from motor braking to the spring brake at 0.8 km/h.
- Node's full test suite passed all 1,043 tests with no skips. The focused finish, stress, lighting, wheel, steering and guide run passed 40 tests.
- The ground-speed sweep covered 90 cases. The largest absolute difference between settled ground speed and the intended limit was under 0.06 km/h. These limits are simulator tuning choices.
- Chromium verified the three settings, a restart with Heavy, the French and English manual and all five document pairs. The website gallery and offline homepage launch were also checked in Chromium.
- The HD beacon comparison in [qa/hd-beacon.py](../qa/hd-beacon.py) measured zero changed pixels in the lower controls region and an illuminated exterior target. This checks the supplied viewing geometry. It does not measure frame rate on a physical GPU.
- [Fork references and comparisons](fork-references-3.1.2.md) and [tyre references and comparisons](4250-tread-3.1.2.md) describe the observed finishes and the estimates used for the new materials.
