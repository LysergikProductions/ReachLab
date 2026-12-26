# First look around the HD cab

The six views use the main camera’s position and orientation with square 94° fields of view. Each draws to a small part of the real window behind the opaque loader. This lets the renderer see warehouse geometry, textures and material combinations before the first drive. CPU assembly, texture uploads, material preparation and each view have separate status messages. The active operator camera stays in place.

## Development check

The test ran a 7500 from a cold page load in Chromium with software WebGL, a 1040 × 600 viewport and device scale 1. Both runs used the same start and graphics options. We sampled the renderer resource counts at the first normal frame, then after each look with motion paused. The baseline was 3.1.0 Preview 3. The comparison used the 3.1.0 sweep before the final text changes.

| Moment | Geometries | Textures | Programs |
| --- | ---: | ---: | ---: |
| Baseline, start | 142 | 56 | 61 |
| Baseline, after left and rear views | 270 | 108 | 66 |
| With sweep, start | 270 | 109 | 66 |
| With sweep, after all six directions | 270 | 109 | 66 |

The first rear draw took 1,040 ms of wall time in the JavaScript draw call before the change and 28 ms with the sweep. That measurement excludes the separate GPU fence wait. Time to ready increased from 39.6 s to 55.6 s on this software renderer. These are two individual measurements. They do not predict frame rate or load time on a hardware GPU.

Repeat on the target computer by launching HD from a cold page, then looking left, back, right, up, down and ahead without driving. Compare the first lap with a second lap. F6 exports preparation time and sweep details in the comparison JSON. New areas, different equipment and resources evicted by the driver can still take time to draw.
