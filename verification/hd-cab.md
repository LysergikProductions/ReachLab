# HD cab checks for Preview 3

## Reproducing the drive

Choose the Reach 7500, a 2,041 kg carton load and HD. In the cab, look down until the console, stop button and overhead guard shadows are visible. Run at 240 TPS and compare both a straight drive and a gentle turn near 4.4 km/h. The physical shadows can move as the truck turns. Check that the edges travel smoothly and the black grip has no dotted rows of reflected lights. At rest, watch the LCD switch between data, the camera inset and the enlarged view.

The on-screen advance button moves 1/30 s per press. At 240 TPS this is eight physics ticks. The test below also looked at consecutive individual physics steps.

## Matched Chromium comparison

Preview 2 and Preview 3 ran offline with software WebGL. The test used a 1,696 × 884 viewport at device pixel ratio 1 and Fixed 75% rendering in both versions. The console was compared at the same resolution to separate shadow changes from the switch to Native by default.

The 7500 started on the open floor at 0.34 m lift, with a 2,041 kg load, 10.6° commanded steer, full travel command, medium acceleration and no snow. The cab used a 90° field of view, look 0.073 rad and pitch −0.33 rad. After 373 steps the truck was travelling at 4.397 km/h. The next two steps moved the chassis by about 5.1 mm apiece. The test sampled the console rectangle from (595, 765) to (1040, 880), excluding the right and bottom edges. The metric is the mean absolute difference in 8-bit greyscale between frames. It includes any real motion or lighting changes in this rectangle.

| Step pair | Preview 2 | Preview 3 |
| --- | ---: | ---: |
| 373 → 374 | 1.452 | 0.271 |
| 374 → 375 | 1.383 | 0.247 |

The separate straight-translation check held the heading constant and moved the truck 5.1 mm. In the console rectangle from (587, 694) to (1070, 852), the maximum brightness change was one level out of 255 at both Native and Fixed 75%. These measurements are specific to this view and renderer. They do not measure hardware FPS.

## Automated checks

Run `node --test test/hd*.test.js` to check the shadow projection through a straight climb, the filter and LCD material hooks, monitor refresh, and preset restoration. After building, run `python3 qa/hd-browser.py` with Playwright and Chromium installed for preset switching, lamp controls and replay recovery.
