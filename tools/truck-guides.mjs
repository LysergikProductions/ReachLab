// Interactive references run without a network connection or a WebGL context.
// Use the same dimensions and lift curves as the selected simulation build.
import { readFileSync as read } from 'node:fs'
import { truck, dockTruck, def, door, hoistRate, stageHeight, railTravel } from '../src/spec.js'
import { mastExtension } from '../src/mast.js'
import { guideText } from '../src/reference/text.mjs'
import { frenchMachine } from '../src/reference/machines-fr.mjs'

const mm = n => Math.round(n * 1000)
const common = (id, spec) => {
  const dock = id === '4250'
  const handoff = mm(stageHeight(spec))
  const levels = dock ? [0, spec.cap] : [0,454,907,1361,1588,spec.cap]
  return {
    id, dock, name:spec.name, min:mm(spec.minLift), max:mm(spec.lift), handoff,
    collapsed:mm(spec.collapsed), free:mm(spec.free), rail:mm(railTravel(spec)),
    guard:dock ? 2235 : 2372, rest:dock ? 1219 : 892, aperture:mm(door.height),
    reach:mm(spec.reach), blade:spec.blade*1000, length:mm(spec.forkLength),
    wheelbase:mm(spec.wheelbase), halfTrack:mm(spec.front), face:mm(spec.head),
    rear:mm(spec.rearEdge), cap:spec.cap, ah:spec.capacityAh,
    turn:dock ? [def.turnAngle1,def.turnSpeed1,def.turnAngle2,def.turnSpeed2,def.turnAngle3,def.turnSpeed3,spec.travelMax*3.6] : null,
    // Capture the brief rail take-up from the actual mast code, to the nearest mm.
    takeup:Array.from({length:241}, (_,i) => mm(mastExtension({spec,h:(handoff+i)/1000}))),
    speeds:levels.map(m => [m,...[false,true].map(lower=>+hoistRate({spec,dock},m,lower).toFixed(5))])
  }
}

const spec7500 = 'https://toyotamaterialhandling-international.com/storage/679980DFEAC7081DA40BA717C87356CE378D45AEA374BE429BF6C7EB63EA939B/9893ac3198bd454abbf19ead8460a07b/pdf/media/eabf58565ab54fb2b36b5a699841ea93/7500-7520%20Single%20Reach%20Truck%2014119.pdf'
const spec4250 = 'https://raymond.mx/wp-content/uploads/2025/07/Raymond4000StandUpCounterbalancedTruckSpecSheetSIFB10040314.pdf'
const service4250 = 'https://www.scribd.com/document/686732489/4150-4250-42000-Up-MM-1193671B'
const gallery4250 = 'https://prod-cms-raymondcorp.raymondcorp.com/-/media/raymond/trucks/counterbalanced-4150-and-4250/767x538-carousel/'
const brochure7500 = 'https://www.raymondcorp.com/-/media/raymond/literature/truck-literature/reach-trucks/raymond7000-series-reach-trucks-brochure.pdf?rev=64fe902058ed4c0eacc16698ae86f685'
const details = {
  '7500': {
    title:'7500 Reach',
    intro:'The mast stays upright. A pair of crossed arms moves the carriage forward, and the forks tilt at the carriage. Explore the lift stages and watch the fork face move past the front rollers.',
    modes:[[180,'Low'],[2083,'Free lift'],[5160,'Rack level'],[7645,'Full lift']],
    start:5160,
    note:'The 3.327 m mast already stands above the dock opening. Raising the forks through free lift leaves the rails at that height. Above 2.083 m the mast extends.',
    parts:[
      [49,19,'Triplex mast','The intermediate rails rise half as far as the inner rails. The operator compartment and overhead guard stay on the chassis.'],
      [44,69,'Reach carriage','E extends the scissor arms and Q retracts them. Z and X rotate the fork carrier about a pin in the moving head. The mast stays upright.'],
      [44,91,'Tandem load rollers','Two rollers under each baseleg share a rocker. Each pair acts as one support in the tire model. The solver places that support 1,578 mm ahead of the rear steering axis.'],
      [66,72,'Power unit','The 36 V battery sits behind the mast. One rear drive tire supplies traction alongside a smaller idler. Six turns of the cab spinner take the steering from lock to lock.']
    ],
    anatomy:'The 7500 can change the distance between the load and the front supports without driving the truck. Follow that motion in the plan view below.',
    audit:[
      ['What matches','The R45TT row with the 460 mm battery compartment gives 7,645 mm of lift, a 3,327 mm closed mast and 8,560 mm extended height. The model also uses the published 2,922 kg truck mass before the battery.'],
      ['What differs','The side drawing gives 578 mm of reach, 4.5° tips up and 76 mm lowered height. ReachLab uses 577 mm, 4° and 55 mm. Both show 3° tips down. A 1 mm reach difference is consistent with rounding.'],
      ['What to measure','Check the level fork height at the lower stop, maximum tilt and the distance to each roller axle. Dimension B in the drawing appears to end at the nearer roller. The model measures to the midpoint of the pair.']
    ],
    sources:[
      ['Single-reach specifications','Toyota Material Handling International · pp. 2–3. Forks, roller spacing, tilt and reach drawing.',spec7500+'#page=3'],
      ['R45TT mast table','Same sheet · p. 5. Use the 460 mm battery bay and the 7,645 mm row. Page 7 covers lift rates and travel.',spec7500+'#page=5'],
      ['Operator compartment','Raymond 7000 Series · p. 11. Cab layout and controls.',brochure7500+'#page=11'],
      ['Extended reach mechanism','Raymond 7000 Series · p. 17. Compare the single scissor with the model.',brochure7500+'#page=17'],
      ['7500 photo gallery','Raymond · Universal Stance. Baselegs, mast, operator station and drive components.','https://www.raymondcorp.com/forklifts/reach-fork-trucks/7500-universal-stance'],
      ['Instrument close-up','Raymond · Integrated display on the mast crossbar.','https://www.raymondcorp.com/-/media/raymond/trucks/reach-trucks/hero-features-820x725/820x725_integrated_display.jpg?rev=16eb4bf2b4ce4a2aab9e8d5a2622b3d3&la=en&iar=true&h=460&w=520&hash=0F93F998582C56135EFBCCCE8A9A7532']
    ]
  },
  '4250': {
    title:'4250 Dockstocker',
    intro:'The whole mast tilts on low pivots. The overhead guard sets the initial height, then the rising load backrest takes over. Try the lift controls and explore how the two front motors turn the truck.',
    modes:[[180,'Low'],[889,'Free lift'],[1395,'Rail change'],[4775,'Full lift']],
    start:1395,
    note:'At 0.889 m the backrest reaches the closed mast height. At 1.016 m it reaches the guard. Beyond that point the backrest sets the overall height, even before the rails start to extend.',
    parts:[
      [39,40,'Tilting mast','Z tips the forks up and X tips them down. The entire mast pivots about a low mounting point between the front drives. The fork face travels in an arc.'],
      [36,62,'Load backrest','The backrest rises 1,219 mm above the fork surface. The side shift moves it with both forks. This carriage has no extending reach mechanism.'],
      [50,81,'Front drive pair','Two powered tires share the front axle line. The inside wheel slows as the rear wheels swivel. On a tight enough turn the two drives rotate in opposite directions.'],
      [69,19,'Fixed overhead guard','The guard crown sits at 2,235 mm, above the fully lowered mast. It stays with the chassis as the mast tilts or rises.']
    ],
    anatomy:'The weight behind the drive tires counterbalances the load. The front tires drive and the rear pair steers. Turn the rear pair in the diagram below to see the motor commands separate.',
    audit:[
      ['What matches','The C40 triplex row gives a 2,108 mm closed mast, 889 mm of free lift and a 5,994 mm raised height including the backrest. The 1,349 mm wheelbase and 1,875 mm head length include the model’s sideshift configuration.'],
      ['What differs','The family drawing shows the lowered fork surface at 51 mm. The model uses 55 mm. Its 1,395 mm hydraulic changeover and 3,380 mm of rail travel are estimates. A dimension sheet alone cannot establish the cylinder sequence.'],
      ['What to measure','The service manual describes a power cut to one motor between 41° and 67° of steering, then a reversal command. Compare motor current with wheel speed. A rolling tire can still turn when its motor supplies no power.']
    ],
    sources:[
      ['4250 dimensions and performance','Raymond 4000 Series · p. 2. Use the 4250 C40 column and first TT row. The 4150 tables are separate.',spec4250+'#page=2'],
      ['Steering motor logic','Raymond manual 1193671B · table 8-3, p. 8-7. Third-party scan on Scribd. Access may require sign-in.',service4250],
      ['4250 photo gallery','Raymond · Tilting mast, controls and drive assembly.','https://prod-cms-raymondcorp.raymondcorp.com/forklifts/counterbalanced-trucks/4250-stand-up-counterbalanced'],
      ['Stand-up counterbalanced trucks','Raymond 4000 Series · p. 7. Operator station and equipment options.','https://www.raymondcorp.com/-/media/raymond/literature/truck-literature/counterbalanced-trucks/raymond-4000-series-stand-up-counterbalanced-brochure.pdf#page=7'],
      ['Front drive tires','Raymond · Paired front drives, seen from the load end.',gallery4250+'4250drivewheels.jpg?h=538&hash=8D60730732690103E1DAFE9ED66DE203&la=en&rev=21d525f2462b42dea05ef60381cb0988&w=767'],
      ['Rear steering pair','Raymond · Two steering tires on a common pivot.',gallery4250+'4250dualsteerwheeldesgn.jpg?h=538&hash=C299D4397AEE8648A434F4CCD8DF3600&la=en&rev=584f7d21125145499ba07978854d54cf&w=767']
    ]
  }
}
const attr = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;')
export function guideHTML(id,lang='en') {
  if (!['en','fr'].includes(lang)) throw new RangeError('Unknown guide language '+lang)
  id=String(id)
  if (!['7500','4250'].includes(id)) throw new RangeError('Unknown truck guide '+id)
  const fr=lang==='fr', locale=lang+'-CA'
  const d=fr ? frenchMachine(id,details[id]) : details[id]
  const t=common(id,id==='4250'?dockTruck:truck)
  const {labels:l,dynamic}=guideText(lang)
  const n=value=>value.toLocaleString(locale)
  const unit=fr?' ':' '
  const file = f => read('src/reference/'+f,'utf8')
  const encode = f => read(f).toString('base64')
  const render = fileName => file(fileName).replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if(!(key in fill)) throw new Error('Missing reference field '+key)
    return fill[key]
  })
  const fill = {
    ...l, ...d, model:t.name, flavour:t.dock?l.steering:l.reach, min:t.min, max:t.max, cap:t.cap,
    locale, otherLocale:fr?'en-CA':'fr-CA', otherLabel:fr?'English':'Français',
    switchURL:(fr?'':'/fr')+'/reachlab/guides/'+id+'.html',
    diagramTitle:t.dock?l.steerTitle:l.reachTitle,
    turnPresets:[def.turnAngle1,def.turnAngle2,def.turnAngle3]
      .map(angle=>`<button data-turn="${angle}">${n(angle)}°</button>`).join(''),
    caption:t.dock?l.steerCaption:l.reachCaption,
    dynamic:JSON.stringify(dynamic),
    css:file('guide.css'), js:file('guide.js'), config:JSON.stringify(t),
    credits:['@fontsource-variable/inter','@fontsource/barlow-condensed']
      .map(pkg=>read('node_modules/'+pkg+'/LICENSE','utf8').replaceAll('--','—')).join('\n'),
    inter:encode('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
    barlow:encode('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'),
    image:encode('src/launch/'+id+'.webp'),
    modes:d.modes.map(([v,label])=>`<button data-height="${v}">${label}</button>`).join(''),
    pins:d.parts.map(([x,y,name],i)=>`<button class="pin" style="left:${x}%;top:${y}%" data-part="${i}" title="${attr(name)}" aria-label="${attr(name)}">${i+1}</button>`).join(''),
    parts:d.parts.map(([, ,name,desc],i)=>`<div class="part"><button data-part="${i}"><span>0${i+1}</span>${name}</button><p>${desc}</p></div>`).join(''),
    dimensions:[
      [l.capacity,n(t.cap)+unit+'kg '+l.at+' '+(t.dock?610:600)+unit+'mm'],
      [l.forkSize,n(t.length)+' × 102 × '+n(+t.blade.toFixed(1))+unit+'mm'],
      [l.span,n(t.wheelbase)+unit+'mm'],
      [l.tilt,t.dock?'5° / 3°':'4° / 3°'],[l.lateral,'±102'+unit+'mm'],
      [l.battery,'36'+unit+'V · '+n(t.ah)+unit+'Ah']
    ].map(([label,v])=>`<div><dt>${label}</dt><dd>${v}</dd></div>`).join(''),
    audit:d.audit.map(([title,body])=>`<div><h3>${title}</h3><p>${body}</p></div>`).join(''),
    docs:d.sources.map(([title,body,url],i)=>`<a href="${attr(url)}" target="_blank" rel="noopener noreferrer"><span>0${i+1}</span><div><b>${title} ↗</b><p>${body}</p></div></a>`).join(''),
  }
  fill.motion = render(t.dock?'steer.html':'reach.html')
  return render('template.html')
}
