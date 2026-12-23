# ReachWorks 5500 · chassis and lift

The simulated OPC30TT combines a 24 V power unit with the wide baselegs and tall triplex mast. [The chassis model](src/pickerChassis.js) uses millimetres in its fabrication drawings and converts the assembly to metres at the scene boundary. The origin is the steer wheel's vertical axis at floor level. The forks point towards negative Z.

## Geometry and reference choices

| Feature | ReachLab value | Basis |
| --- | --- | --- |
| Fork top at the bottom and top of travel | 83 mm and 9,296 mm | 5500 dimension table and mast selection chart |
| Closed mast and highest overhead guard | 3,886 mm and 11,455 mm | High-lift mast selection |
| Power-unit width and height | 1,016 mm and 1,194 mm | 5500 dimensions F and R |
| Baseleg outside width | 1,422 mm | Wide high-lift configuration |
| Leg width and centre spacing | 102 mm and 1,320 mm | Dimension X and calculated spacing |
| Drive tyre | 305 × 127 mm | One polyurethane drive tyre |
| Load rollers | 152 × 92 mm | Four polyurethane tyres in two longitudinal pairs |
| Drive centre to leading roller | 1,524 mm | Dimension D in the side elevation |
| Axle pitch per pair | 178 mm | Dimension M |
| Head length | 1,930 mm | Extended tractor length in the earlier sheet |
| Battery compartment | 924 × 358 × 784 mm | Earlier 24 V 5500 table |

The available sheets differ by configuration. The [earlier international specifications](https://toyota-material-handling.co.th/pdf/20240621_110225_C__BTOrder7_pdf_5300%20OPC_sp.pdf#page=6) describe a longer head above 8,001 mm and a larger battery space. The [later international specifications](https://toyotamaterialhandling-international.com/storage/E823FC4A01B1AC51B3C1100BC19A982C52C52BB7139395BC5436E7C2359A3F5B/70fcb2d5611a4c21a7cc5e89a2784935/pdf/media/3efc3b44bacf4bdf982b644a331edb2e/5000-series%20Orderpicker.pdf%2014117.pdf#page=6) include the 9,296 mm lift selection and a 1,880 mm head with a smaller battery bay. ReachLab uses the longer packaging and the later lift chart. It assigns 226 mm to the distance from the drive centre to the curved rear bumper and 1,704 mm to the fork heel. That split is a model assumption. Neither document establishes every detail for a single serial number.

## What moves

A single steerable traction unit drives the truck. A rocker in each leg carries two rollers. Each pair shares one simulation contact 1,435 mm from the drive axis, midway between the 1,524 mm and 1,346 mm axles. Each rocker follows the local floor difference across the two rollers. This resolves five visible wheels and three supporting contacts.

The steering disc takes three turns between stops by default. The disc and overlay keep turning at full lock. Reversing immediately turns the drive unit back. The five LEDs under deck height follow the drive unit, switching from centre green to yellow at 5° and red above 30° on either side. The gearing and thresholds are modelling choices.

The [rising cab](src/pickerCab.js) carries a deck 991 mm wide with the tread 114 mm above the fork tops. Both gates lift through 90° in 0.32 s. The pivot plates and ribbed end boots swing with the rails. Ribbed strips mark the fixed deck edges. The work lights sit on brackets under the guard. These details are estimates from the [photo gallery](ReachLab-2.9.1-Reference.html) and add no collision surfaces.

The [Raymond maintenance manual, publication 1031794/001E](https://www.scribd.com/document/859626933/5400-5500-5600-00100-44000-MM-1031794-001E-SCH-1) describes the centre cylinder and the two side lift chains in section 7, pages 7-122 to 7-124. The simulator gives each hoist a 2:1 chain path over moving sheaves. The lift model treats the centre cylinder, the telescoping sections, the chain anchors and the guide rollers as separate moving assemblies.

- At 1,727 mm fork height, the overhead guard reaches the height of the collapsed mast. The platform can still move along the inner rails.
- At an estimated 2,862 mm fork height, the centre ram transfers lift to the side cylinders. That choice leaves 1,024 mm of inner rail above the fork top for the cab runners.
- At full elevation the two telescoping sections have travelled 3,217 mm and 6,434 mm relative to the fixed frame. The rails overlap by 588 mm and 569 mm respectively. The inner frame reaches 10,320 mm. The guard is the highest point at 11,455 mm.
- The pitch along the moving chain surfaces follows distance measured from their anchors. For each pair the length is twice the sheave height minus the two anchor heights, plus half the sheave circumference. The rising end travels twice as far as the sheave.

The handoff point, rail sections, ram and sheave diameters, chain pitch, cover shapes, lead routing, fasteners and rocker travel are estimates. Each chain uses a profiled mesh with a repeating link surface. Individual chain joints, pin stresses, hydraulic pressures and independent wheel contact patches within a tandem pair are outside this model.

The [factory gallery](https://www.raymondcorp.com/forklifts/orderpickers/5500-orderpicker), [Johnston Equipment images](https://www.johnstonequipment.com/en/forklifts/raymond-lift-trucks/orderpickers/5500-orderpicker) and [Premier Lift Equipment's side and tractor views](https://www.premierliftequipment.com/listings/5922644-refurbished-raymond-550-opc30tt-wg-3-000-lb-107-240-triple-mast-electric-wire-guided-order-picker-brampton-on) informed the overall shape. Some images show shorter masts or different options. The simulator builds its own meshes and labels.

## External lift of a parked 5500

The [Raymond maintenance manual, 1031794B](https://www.scribd.com/document/559140318/Raymond-5400-5500-5600-Orderpicker-Lift-Truck-Maintenance-Manual-PDF) shows the carriage stops on the inner telescopic and the chain anchors on pages 7-92 to 7-94. Pages 8-10 and 8-11 describe powered lift. The response to another truck lifting the platform is a simulation estimate.

In the [4250 simulation](screenshots/5500-external-lift.jpg), the parked picker’s lift command stays fixed. The cab first travels on its guides. At 2,862 mm, the carriage stops pick up the inner rails. The middle section moves half as far. This leaves 224 mm of rail above the upper roller centres. The model tracks slack as a difference in travel and draws the chains along the sheaves. It omits loose chain sag, valve leakage and impact damage at the stops.

## Guarded amber strobe

The [parts catalogue](https://www.scribd.com/document/988959994/5400-5500-5600-00100-Up-PM-1062278) distinguishes the tractor mount from optional mast hardware in section 5. The [hood photograph](https://portal-images.azureedge.net/auctions-2024/bscaar10142/images/76752903-857f-4f86-8445-b180011af3a7.jpg?h=1920&mode=max&w=1920) shows a wire cage and recessed lamp. The simulated lens, bracket, cover and supports are sized by eye. The [electrical manual](https://www.scribd.com/document/859626933/5400-5500-5600-00100-44000-MM-1031794-001E-SCH-1) shows a switched supply. The simulator treats a parked or disconnected truck as keyed off.

The 25 fps side view of a 2021 machine shows seven flash cycles. At 1.903, 2.583 and 4.742 s the lamp goes dark for one frame and lights up again. The [light](src/pickerBeacon.js) repeats a pair every 725 ms, even while stationary. It flashes for 135 ms, goes dark for 65 ms, flashes for 220 ms, then stays dark for 305 ms. The split is an estimate because the recording does not resolve the gap consistently. The source recording is excluded from the distribution.

## Right-hand control

The [Raymond control close-up](https://www.raymondcorp.com/-/media/raymond/trucks/orderpickers/hero-features-820x725/variablecontrolhandle.jpg) and [OPC30TT console photograph](https://www.eliftruck.com/photos/g/ELYf4nnuRIyASYhPsh1o.jpg?process=1) informed the curved handle and its position inside the moulded recess. The picker has a concave thumb lever with raised shoulders, a pin bore and a rounded seam at the spindle. All three detail levels use the same lift travel and switch motion as the other trucks. The 4250 and 7500 keep their paddle. The pocket depth, bend radius and spindle position are inferred from photographs.

## Pallet clamp

The [5000 Series options guide](https://www.raymond-central.com/-/media/raymond/literature/truck-literature/other/raymondlifttrucksfeaturesbrochure.pdf?rev=0841c49d2f844428bb87288412689cbb#page=14) lists a wide clamp for centre stringers from 31.75 to 127 mm. The [2019 parts book, figure 8-1B](https://www.scribd.com/document/988959994/5400-5500-5600-00100-Up-PM-1062278#page=348) shows the 1080414 wide assembly with one bearing per jaw, two bars, return springs and a pedal cable. The [pedal and mounting drawings](https://www.scribd.com/document/988959994/5400-5500-5600-00100-Up-PM-1062278#page=355) and [earlier list 8-1B](https://www.scribd.com/document/686736741/manual-de-partes-5400-5500-5600-00100-Up-PM-1062278) help distinguish the variants.

### Geometry and photographs

The [5500 front view](https://www.johnstonequipment.com/-/media/raymond/trucks/orderpickers/hero-features-820x725/autolockingpalletclamp.jpg?hash=F386EEFC585833DF57371F0018FDFEB1&rev=76044f18d4524edd9ed8fad9463a2869%3Fprofile%3Doptimise&scale.width=820), [5600 oblique view](https://www.johnstonequipment.com/-/media/raymond/trucks/orderpickers/hero-features-820x725/5600_palletclamp.jpg?hash=0204A8F57832774B9CDE3412E744D2D8&rev=8cad123a4375465ea905aca12a5a1f5a%3Fprofile%3Doptimise&scale.width=820) and [5200 guide detail](https://www.raymondcorp.com/-/media/raymond/trucks/orderpickers/5200-orderpicker/820x725-5200/5200_autolockingclamp.jpg?hash=ABFFBDB2115F2D8892D145D4FB960D88&rev=e1cc6163c56848019d4e8ab301d48410%3Fprofile%3Doptimise&scale.width=820) show the smooth top sheets, slots and folded leading corners. The [used assembly](https://www.ebay.com/itm/375298157256) includes [transverse](https://i.ebayimg.com/images/g/siEAAOSwNOZl6h6o/s-l1600.webp) and [longitudinal](https://i.ebayimg.com/images/g/L6oAAOSwqApl6h6w/s-l1600.webp) tape views, [tooth and relief detail](https://i.ebayimg.com/images/g/j54AAOSwmOhl6h6V/s-l1600.webp), [oblique view](https://i.ebayimg.com/images/g/8dkAAOSwDr9l6h6a/s-l1600.webp) and [cable side](https://i.ebayimg.com/images/g/6VkAAOSw1BRl6h6d/s-l1600.webp).

| Feature | ReachLab interpretation |
|---|---|
| Steel envelope | 127 mm per guide and 140 mm throat, giving 394 mm overall. This wide assembly estimate replaces the previous 368 mm width taken from the general dimension drawing. The guides remain 279 mm long and 38 mm deep. |
| Jaw | A smooth back corner leads into a convex face with three staggered rows of teeth. The [rendered lands](src/pickerGripper.js) and [contact calculation](src/pickerJaw.js) use the same cubic curve. |
| Bearing | Each pivot is 152 mm from the centreline and 160 mm out from the fork heel. These positions follow drawing proportions. The bearing stays hidden under the steel as the jaw swings approximately 38° between stops. |
| Release | An estimated 36 mm of slide travel moves the fixed-length bars. At rest the gap is 24 mm. Full pedal travel gives 140 mm clearance. Each spring follows the moving eye and a fixed post. The deck conceals the cable route and pulleys. The simulation represents their effect as travel with slack. |
| Inspection | In **6 → Clamp**, select **Under covers** to hide the upper sheets. The lower plates, studs and jaws stay in their live positions. |

The [straight-on 550](https://i.machineryhost.com/81e74d678581a3bb7a720b019f4f1a93/41630401ab0f7f231863585a6a873874/large-2020-raymond-550-opc-30-tt-csa-certified-ee-order-picker-front-view.jpg), [560 footwell](https://i.machineryhost.com/81e74d678581a3bb7a720b019f4f1a93/19ac6af2177346dcc9cdfd5561e6faa9/large-raymond-560-opc-30-tt-wg-order-picker-csa-certified-3-000-lb-electric-wire-guidance-triple-mast.jpg) and [side view](https://i.machineryhost.com/81e74d678581a3bb7a720b019f4f1a93/a3d7e7d1b8d5b887b311b0ece87b2bad/large-alt-2014-raymond-560-opc-30-tt-csa-certified-electric-order-picker-side-view-36-v-273-inch-mast.jpg) inform the pedal position. The model has a short steel tread, a rolled lip, a hollow under the tread with a return spring and a two-screw recess above. The hinge is offset 106 mm to the operator’s right.

These dimensions combine views of different trucks. The entry footage shows the operator’s foot clear during insertion. The release footage shows the open endpoint. Bearing locations, timing, tooth dimensions, spring force and the hidden linkage are approximations. The solver uses the envelope of the tooth crests and a friction coefficient for wood contact. It does not resolve individual tooth penetration.

### Behaviour in the simulation

The 5500 order pallet uses a 94 mm runner, rack order stock 89 mm and ordinary test pallets 110 mm by default. Setup accepts whole millimetres from 32 to 127 on the order or test pallet. A centred block pallet can engage end-on. A side-entry block is too wide and an IBC has no eligible timber. The cab display reports two-sided contact. The right-foot release pedal travels down over 160 ms and holds the pads clear only while pressed. Lifting off frees the return springs immediately. The pedal rises over 85 ms, independent of whether a runner keeps the pads apart. The estimated pedal stroke is 19°.

On entry the solver clips the curved edge against each leading corner in the runner’s frame. If a single corner reaches the jaw first, its force acts off-centre. The slope of that opening curve, pad preload and an estimated effective leverage factor of 0.26 determine the maximum axial resistance before the faces roll apart. The actual impulse depends on the velocity of both bodies. A pallet with little resistance to sliding may move away first. The 29 kg bare pallet uses a 150 mm high timber deck and the order pallet's mass distribution.

When seated, each side contributes an estimated 2,480 N of effective preload plus 30 N per millimetre of additional opening. A texture coefficient of 0.53 gives about 4.0 kN of available axial grip on a centred 110 mm runner. Contact tapers over the final 12 mm as the runner slips out. Differential spring compression tends to centre an offset runner. No part of the pressure calculation depends on pull force. The shared contact solver also resolves tyre grip, floor friction, fork support, drive torque and the pallet's inertia. The grippers supply no vertical support. Spring forces, linkage ratio, friction and response times are simulation estimates. The model omits timber indentation, wear and fracture.

## Verification

Run `node --test test/pickerChassis.test.js test/pickerJaw.test.js test/pickerThumb.test.js test/pickerBeacon.test.js test/pickerDrag.test.js test/pickerCapture.test.js test/parkedPicker.test.js test/parkedPickerView.test.js test/pickerCab.test.js test/pickerSteeringLed.test.js test/steeringWheel.test.js` and `node qa/spinner-sweep.mjs` from the source root. These checks measure the generated geometry and test the wheel transforms, chain paths, rail overlap, sway registration, controls, deck and guard. They establish consistency within ReachLab. Use the data plate and approved documentation for any real truck.
