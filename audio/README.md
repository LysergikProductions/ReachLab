# Sound sources and editing notes

All 15 source pages on Freesound indicated [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) when checked on 13 December 2026. Names below describe the recorded material. Follow a source link for the original title and metadata. This dedication applies to the recordings. The dependency and font licences are listed separately in **Third-party.txt**.

| Source | Recordist | Used for |
| --- | --- | --- |
| [Metal on concrete · 686649](https://freesound.org/people/ominouswhoosh/sounds/686649/) | ominouswhoosh | forks, mast, rack |
| [Steel drop · 426849](https://freesound.org/people/Bibow/sounds/426849/) | Bibow | forks, rack |
| [Heavy chain · 199282](https://freesound.org/people/qubodup/sounds/199282/) | qubodup | staging, rack |
| [Metal chain movement · 797655](https://freesound.org/people/SecureSubset/sounds/797655/) | SecureSubset | staging, chassis |
| [Chain · 536737](https://freesound.org/people/egomassive/sounds/536737/) | egomassive | staging |
| [Inside a forklift · 792874](https://freesound.org/people/edtijo/sounds/792874/) | edtijo | brake, staging, contacts |
| [Metal pipe on concrete · 104361](https://freesound.org/people/RutgerMuller/sounds/104361/) | RutgerMuller | fork scrape |
| [Falling wood · 59319](https://freesound.org/people/vibe_crc/sounds/59319/) | vibe_crc | pallet contact |
| [Iron bar on wood · 213124](https://freesound.org/people/dkudos/sounds/213124/) | dkudos | pallet contact |
| [Steel door impact · 275441](https://freesound.org/people/Sandermotions/sounds/275441/) | Sandermotions | chassis |
| [Electric forklift and switches · 460767](https://freesound.org/people/be_a_hero_not_a_patriot/sounds/460767/) | be_a_hero_not_a_patriot | traction, brake, relay |
| [Forklift hydraulics · 451867](https://freesound.org/people/kyles/sounds/451867/) | kyles | pump, return |
| [Industrial forklift hydraulics · 221925](https://freesound.org/people/peridactyloptrix/sounds/221925/) | peridactyloptrix | auxiliary pump |
| [Pallet jack on concrete · 877389](https://freesound.org/people/Nox_Sound/sounds/877389/) | Nox_Sound | rolling |
| [Vehicle horn · 164627](https://freesound.org/people/deleted_user_2104797/sounds/164627/) | deleted_user_2104797 | horn |

## Footsteps

OpenAI Sound generated two sets of shoe sounds for ReachLab 3.0.1. The first supplies the soft heel contacts and the second supplies the sole and brush sounds. These effects are separate from the Freesound recordings listed above.

The six edited clips in **step1.wav** through **step6.wav** are mono 24 kHz, 16-bit PCM. Each lasts 275 ms. The edits roll off rumble and sharp high frequencies, soften the attack, vary the timing of the sole contact and fade the tail to silence. The game loads each sample on first use and reuses it. To change the timbre, edit the WAVs and run `npm run build`. The mixer applies a small pitch variation, alternates stereo position and scales level with walking speed.

## Lowering hiss

Version 2.0.4 preserves the filtered return recording from 451867 and opens the playback filter further. Two additional bands of the shared noise signal add a lower fluid rush and a faster, brighter hiss. Their intensity follows return flow and a load estimate. The sound is synthesized in the mixer without altering valve dynamics.

## Horn

The 1.9.2 mechanical horn uses a general vehicle recording. The 24 kHz excerpt keeps the attack, loops frames 7,060 through 21,191 at 0.96× and blends in the recorded stop from 1.057 s on release. The loop was chosen by waveform correlation. The electronic voice is synthesized. Both use the same camera-relative acoustic model. The estimated mounting point, directivity, timing and level are documented in **MODEL.md** and **src/horn.js**.

## From recording to contact

The source excerpts were converted to mono at 24 kHz. Short-window energy located the strikes, then listening and Fourier analysis guided selection and filtering. Two impacts in recording 686649 start at about 2.502 and 6.108 s. The first excerpt has strong peaks near 303, 668 and 909 Hz. The second has a prominent 2,386 Hz component. Mixing them at different rates gives the concrete strike both weight and a bright edge. The sample edits and event counters preserve a short attack.

The steel ring in **floor.wav** and **steel.wav** includes a calculated component. The offline **blade.py** script divides the unloaded cantilever into 96 Euler–Bernoulli elements with consistent mass. Dimensions follow **src/spec.js** and **src/flex.js**. Length is 1.067 m and width is 102 mm. Thickness falls from 44 to 10 mm over the last 400 mm. The nose has a 30 mm radius. Elastic modulus is 210 GPa. Steel density is assumed to be 7,850 kg/m³.

The first five estimated natural frequencies are 41.8, 225.6, 524.3, 962.0 and 1,538.6 Hz. Both mixes include a second set of modes delayed by 5.2 ms and pitched 0.5% higher. Modal levels, damping, heel restraint and the two-blade offset are approximations. This component is calculated once. The real-time mixer varies pitch, level, brightness and pan at impact. It does not solve the vibration of a coupled pallet, carriage and mast.

Run `python audio/blade.py` from the project root with NumPy and SciPy to audition the isolated resonance in **blade-ring.wav**. The combined effects are already included in the archive. **up.wav** uses a quick latch followed by lighter chain movement. **down.wav** begins with a heavier mechanism sound. **brake.wav** combines short switch and latch sounds. **wood.wav** mixes a wood drop and metal on wood. **body.wav** combines a low steel-door concussion, chassis vibration and incidental rattles.

## Continuous textures

- **scrape.wav** comes from 7.37–8.64 s of recording 104361. The 170–6,800 Hz band is locally levelled and looped with a 100 ms crossfade.
- **motor.wav** follows a harmonic that rises from about 290 to 640 Hz during three accelerations in 460767. The sampled layer aligns it near 490 Hz before blending with its smoothed spectrum. Drive-wheel rpm sets playback rate during the simulation.
- **tyres.wav** blends the spectrum of 877389 with a short excerpt from the start for roller texture.
- **pump.wav** uses a passage near 37.4 s of 451867 with peaks near 467, 824 and 1,123 Hz. **aux.wav** uses a lower register from about 29.55 s of 221925.
- **valve.wav** starts with a flowing passage near 51.55 s of 451867. Spectral smoothing suppresses narrow lines, especially the 1,057 Hz whine. This leaves a quieter rush during gravity lowering.

The editable files are 16-bit mono PCM WAVs at 24 kHz. Each loop should join cleanly without silence. The simulator bundles the edited files directly. The optional A/B player uses separate stereo MP3 renders.
