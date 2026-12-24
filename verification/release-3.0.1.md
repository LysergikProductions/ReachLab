# ReachLab 3.0.1 checks

## 5500 pallet guides

In the [reverse pickup test](../test/pickerGuide.test.js), the 5500 approaches a 29 kg pallet with a 94 mm centre stringer offset by 42 mm. The old collision box filled the open corner of each guide. In this setup it blocked travel about 39 mm before the wood reached the angled face.

| Old guide at 4.4 s | New guide at 1.8 s | New guide at 4.4 s |
| --- | --- | --- |
| ![Stringer stopped in the open mouth](guides/before.png) | ![Stringer sliding along the left slope](guides/contact.png) | ![Pallet seated and gripped](guides/seated.png) |
| 278 mm short of the heel | 235 mm from the heel | 3 mm from the heel |

Both Chromium runs used the same fixed close-up camera and controls at 240 Hz. With the new guides the wood reached the spring-loaded jaws before the pedal went down at 2.7 s. The truck braked with the pedal down, crept farther in, stopped and released the pedal. Both jaws then bore on the timber.

The automated pickup runs cover left and right offsets, early and late pedal operation, and 60, 120 and 240 Hz. They check the approach, final seating distance, pallet identity and positive grip force. Separate contact probes check the parked and active truck, including the flat ends that must still block a badly misaligned runner.

Run `node qa/picker-guide.mjs` for 120 additional pickups across the three physics rates. These include 94 and 110 mm stringers, 29 kg pallets with the release pedal down, 850 kg loads driving the jaws open, offsets from 30 to 60 mm, and approaches up to 0.75° either side of square.

## Rack exits and dock clearance

The [strip placement test](../test/aisleStops.test.js) checks the four corners and the orientation of each STOP texture. On all 15 aisles, both ends of both rack runs have one strip on the driver's right. This puts 30 strips along the outer approaches and 30 at the centre crossing. All 60 strips end inside the racks. The 5.8 m centre aisle is clear for through traffic. The [dock test](../test/pushback.test.js) also checks for invisible remnants of the old hanging sign and its support.

In Chromium with software WebGL, the word STOP read upright when leaving either half of aisle G. Entering the aisle put the strip on the left with the word upside down. An overhead view confirmed the clear crossing. Checks included the outer end of aisle H and the gap between docks 09 and 10. Both graphics presets and an emulated landscape phone displayed the right-side markings.

## Mobile rendering

All strips share one mesh and one texture. The [mobile geometry check](../qa/mobile-geometry.py) counts WebGL submissions in the same three 844 × 390 cab views as [3.0.0](release-3.0.0.md). The totals include removal of the overhead STOP panel. They measure submitted work in Chromium. Frame rates on physical phones may differ.

| Cab | 3.0.0 draw calls | 3.0.1 draw calls | 3.0.0 triangles | 3.0.1 triangles |
| --- | ---: | ---: | ---: | ---: |
| 5500 | 256 | 257 | 388,516 | 388,588 |
| 7500 | 343 | 343 | 585,405 | 585,475 |
| 4250 | 323 | 323 | 557,204 | 557,274 |

## Walking audio

The [audio tests](../test/audio.test.js) check that six shoe contacts alternate across the stereo field, scale with pace, respond to dock plate position, and stay silent when stopped or muted. Skipped, paused and muted steps do not accumulate. Default walking peak levels are bounded before warehouse reflections.

Chromium played all six samples while walking at 5.2 km/h. The Footsteps slider at 0% gave silent walking and 150% increased the level. Desktop and emulated touch layouts retained the setting after reload and restored 100% on Reset mix. The isolated touch mixer check skipped 3D draw calls. The separate visual and geometry checks used WebGL.

To listen in the simulator, choose the 7500 on Open floor and step off with Tab. Walk with W and then hold Shift. Press H and select Sound. Set Footsteps to zero, resume walking, then use Reset mix to restore the default.
