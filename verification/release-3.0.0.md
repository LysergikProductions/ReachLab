# ReachLab 3.0.0 checks

All 844 Node tests passed. The offline Chromium checks passed on all three truck models. Website checks used a local server with the English and French homepages. The standard launcher detected an emulated iPhone and retained the desktop controls on desktop. The mobile link also opened the wheel layout in a desktop browser.

## 4250 travel

The default steering bands give these targets with the forks low and Fine off. The same magnitude applies in reverse.

| Throttle | Straight | 11° to below 37.5° | 37.5° and above |
| ---: | ---: | ---: | ---: |
| 25% | 3.22 km/h | 3.22 km/h | 3.22 km/h |
| 50% | 6.44 km/h | 6.44 km/h | 5.00 km/h |
| 100% | 12.87 km/h | 8.00 km/h | 5.00 km/h |

[Controller tests](../test/dockSpeed.test.js) follow the 1.5-second transition in both directions, combine lift and steering limits, and compare full and half throttle at lock. Dropping below the cap lets the truck coast. Applying half input in the opposite direction still gives a half plug. The [desktop browser check](../qa/travel-browser.py) verifies the mouse percentage and speed request after the input curve.

## Mobile controls

[Touch driving](../qa/touch-drive.py) runs the packed HTML offline, with separate contacts for the wheel and joystick. It checks two front carton taps in portrait, a miss, cancellation, forward and reverse travel, coasting, plugging, buttons, hydraulics and orientation changes. [Touch camera](../qa/touch-camera.py) checks looking, pinch zoom, walking and reboarding. [Touch dialogs](../qa/touch-dialogs.py) covers Setup, Help and the comparison panel.

## Rendering work

[Mobile geometry](../qa/mobile-geometry.py) records WebGL submissions for the same 844 × 390 render area in Chromium. The 5500 faces down aisle A at 85°. The other two models face the parked fleet on open floor at 72°. The baseline is 2.9.9 at commit 550a28b. Both builds use Low graphics and 120 physics steps per second.

| Cab view | Draw calls, 2.9.9 → 3.0.0 | Triangles, 2.9.9 → 3.0.0 | Reduction in triangles |
| --- | ---: | ---: | ---: |
| 5500 | 275 → 256 | 658,516 → 388,516 | 41% |
| 7500 | 457 → 343 | 1,334,956 → 585,405 | 56% |
| 4250 | 437 → 323 | 1,103,516 → 557,204 | 50% |

These measurements cover three camera positions. Hardware, lighting, scene contents and the physics workload all affect frame rate. The browser checks used touch emulation and software WebGL. Physical phones and tablets were not benchmarked.
