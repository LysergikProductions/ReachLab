# ReachLab 2.9.3 verification

Tested the standalone launcher offline with Playwright and Chromium using software WebGL. The mobile checks use emulated touch and device profiles. They cover input and layout. They cannot predict phone GPU speed, memory limits or iOS file handling.

- [Driving and hydraulics](touch-drive-2.9.3.log) checks the 5500 order run through the first case, pallet release, all three trucks in both orientations, simultaneous steering, travel and lift, cancellation, braking, centring, reach, shift and tilt. It also opens the trailer and instrument sheets.
- [Camera and walking](touch-camera-2.9.3.log) checks touch input for drag, zoom, camera changes, walking, the map and reboarding. See the [5500 forks-first view](https://github.com/LysergikProductions/ReachLab/blob/096cc583f3d89f604063074b41dea5332bd6683d/screenshots/touch-5500-reverse.jpg).
- [Dialogs](touch-dialogs-2.9.3.log) checks small portrait and landscape layouts, setup, help, optional support and rate selection.
- [Desktop comparison](desktop-parity-2.9.3.log) uses the unmodified standalone launcher from revision 7a223a5 as the reference. It compares cab images, visible controls, viewport and canvas sizes, dialogs and default graphics settings at 1366 × 768, 720 × 540 and 1440 × 900 with a touchscreen. The first profile also checks the orbit camera after dragging and the response to drive, steer, lift and brake input.
- [Automated tests](tests-2.9.3.log) contains the complete Node test results.

The desktop comparison requires matching screenshots and control measurements. Chromium can rasterise an edge differently between runs, including on consecutive loads of the same file. The test can repeat both renders to check for an exact matching pair. No pixels are masked.

Standalone HTML SHA-256

```
f6a13d7b968deb1dbdaf9b7755928520a9ebb47c05bad781758958a4e488c36e
```
