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

The [Raymond maintenance manual, publication 1031794/001E](https://www.scribd.com/document/859626933/5400-5500-5600-00100-44000-MM-1031794-001E-SCH-1) describes the centre cylinder and the two side lift chains in section 7, pages 7-122 to 7-124. The simulator gives each hoist a 2:1 chain path over moving sheaves. The lift model treats the centre cylinder, the telescoping sections, the chain anchors and the guide rollers as separate moving assemblies.

- At 1,727 mm fork height, the overhead guard reaches the height of the collapsed mast. The platform can still move along the inner rails.
- At an estimated 2,862 mm fork height, the centre ram transfers lift to the side cylinders. That choice leaves 1,024 mm of inner rail above the fork top for the cab runners.
- At full elevation the two telescoping sections have travelled 3,217 mm and 6,434 mm relative to the fixed frame. The rails overlap by 588 mm and 569 mm respectively. The inner frame reaches 10,320 mm. The guard is the highest point at 11,455 mm.
- The pitch along the moving chain surfaces follows distance measured from their anchors. For each pair the length is twice the sheave height minus the two anchor heights, plus half the sheave circumference. The rising end travels twice as far as the sheave.

The handoff point, rail sections, ram and sheave diameters, chain pitch, cover shapes, lead routing, fasteners and rocker travel are estimates. Each chain uses a profiled mesh with a repeating link surface. Individual chain joints, pin stresses, hydraulic pressures and independent wheel contact patches within a tandem pair are outside this model.

The [factory gallery](https://www.raymondcorp.com/forklifts/orderpickers/5500-orderpicker), [Johnston Equipment images](https://www.johnstonequipment.com/en/forklifts/raymond-lift-trucks/orderpickers/5500-orderpicker) and [Premier Lift Equipment's side and tractor views](https://www.premierliftequipment.com/listings/5922644-refurbished-raymond-550-opc30tt-wg-3-000-lb-107-240-triple-mast-electric-wire-guided-order-picker-brampton-on) informed the overall shape. Some images show shorter masts or different options. The simulator builds its own meshes and labels.

## Verification

Run `node --test test/pickerChassis.test.js test/pickerCab.test.js` from the source root. These checks measure the generated geometry and test the wheel transforms, chain paths, rail overlap, sway registration, controls, deck and guard. They establish consistency within ReachLab. Use the data plate and approved documentation for any real truck.
