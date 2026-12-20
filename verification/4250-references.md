# ReachWorks 4250-C40TT • dimensional reference

The model represents a stand-up counterbalanced truck with three mast sections and integral sideshift. The reference is a Raymond 4250-C40TT equipped for a nominal 4,775 mm fork elevation. ReachWorks is the simulator’s fictional brand. Some details vary by production year and equipment package.

## Published dimensions

The [Raymond 4150 and 4250 specification sheet](https://www.raymondcorp.com/images/pdf/trucks/4150_4250_SpecSheet.pdf#page=4) gives these values for the C40 column and the first TT mast row. Converted values are rounded here.

| Reference | Value |
| --- | --- |
| Length from rear edge to fork face with sideshift | 1,875 mm |
| Wheelbase and overall width across tyres | 1,349 mm and 1,080 mm |
| Front drive tyres, diameter × width | 413 × 178 mm |
| Rear steering tyres, diameter × width | 254 × 127 mm |
| Mast cross tie and overhead guard height | 627 mm and 2,235 mm |
| Entry step and battery roller height | 239 mm and 191 mm |
| Battery bay width and maximum lead-acid pack size | 540 mm and 978 × 533 × 820 mm |
| System voltage and nominal battery capacity | 36 V and 1,240 Ah |
| Nominal capacity at 610 mm load centre | 1,814 kg |
| Standard mast tilt | 3° forward and 5° back |
| Lift speed, rated load / empty | 0.330 / 0.559 m/s |
| Lowering speed, rated load / empty | 0.508 / 0.457 m/s |

## How the three stages fit

With the mast vertical, the published closed height is 2,108 mm. The top of the 1,219 mm backrest reaches that height when the fork surface reaches 889 mm. This explains the listed free lift. The guard remains higher than the closed mast. At maximum elevation the same backrest sets the 5,994 mm overall height.

The published figures leave the cylinder changeover point and bare rail travel unspecified. The model estimates a 1,395 mm fork height at changeover. The main stage then has 3,380 mm of carriage travel left. A moving sheave advances the intermediate section by 1,690 mm and the inner one by 3,380 mm. This leaves roughly 360 mm of rail engagement at each interface for a 2,050 mm guide. Counting the full 5,994 mm as steel rail height would leave only about 107 mm. Actual overlap depends on the channel ends, tie positions and roller centres.

## Hardware evidence and limits

The [operator photographs and production 4250 close-ups](4250-cab-references.md) document the 4250 cab, the original mounting angle and the workplace grip fitted in 2.6.2.

The [4000 Series brochure](https://www.raymondcorp.com/-/media/raymond/literature/truck-literature/counterbalanced-trucks/raymond-4000-series-stand-up-counterbalanced-brochure.pdf) shows the sloped covers, open mast, operator station and guard. The [4250 product gallery](https://prod-cms-raymondcorp.raymondcorp.com/forklifts/counterbalanced-trucks/4250-stand-up-counterbalanced) shows the single-axis handle, carriage, paired steering wheels and counter-rotating drives. The simulation interprets the advertised lateral shift as approximately 102 mm each way.

The [4150/4250 maintenance manual, publication 1193671](https://www.scribd.com/document/686732489/4150-4250-42000-Up-MM-1193671B), sections 7 and 8, identifies the steering chain, mast pivots on the two drive units, double-acting tilt and sideshift cylinders, and separate single-acting free and main lift systems. Pages 7-122 to 7-129 cover the later TT layout with paired free-lift cylinders. The [later specification sheet](https://raymond.mx/wp-content/uploads/2025/07/Raymond4000StandUpCounterbalancedTruckSpecSheetSIFB10040314.pdf#page=2) differs from the earlier sheet on bare carriage height and rear tyre material.

The published standard C40 fork measures 1,067 × 102 × 38.1 mm. The model uses that blade section for the mesh, contacts, flex and sleeve core. A reconstructed heel transitions to the 44 mm shank at the hooks. Pivot coordinates, chain and hose paths, fasteners, panel contours, individual masses, tyre properties and hydraulic transients are reconstructions. The simulator cannot establish actual operating capacity, machine clearances or service tolerances.
