// English and French editions of the historical ReachLab reports on gh-pages.
// Input: reachlab/{slug}/index.html, commit b6c595c1352957a48604d49a8dc10ec5a9c7c54e.
// Pass the original English page to each generator separately.
// Keep its embedded measurement record, navigation hashes and plotting code.
// Never invoke the physics model when translating these historical results.

const accelerationBody = `<main>
<header><strong>REACH<span class="brand">LAB</span> &nbsp; / &nbsp; 3.0.9</strong><span>Essais de déplacement &nbsp;·&nbsp; 240 TPS</span></header>
<h1>Du démarrage à la vitesse maximale</h1>
<p>Comparez trois réglages d’accélération sur une dalle de béton sèche et horizontale. Le réglage « Moyenne » est devenu la valeur par défaut en version 3.0.9. Le réglage « Forte » conserve le démarrage des versions précédentes.</p>
<div class="controls">
<label>Chariot<select id="truck"><option value="7500">7500 · Chariot à mât rétractable</option><option value="4250">4250 · Chariot à contrepoids</option></select></label>
<label>Charge<select id="load"></select></label>
<label>Sens de marche<select id="dir"><option value="1">Fourches en avant</option><option value="-1">Groupe moteur en avant</option></select></label>
</div>
<section>
<nav aria-label="Grandeur à afficher">
<div><button data-index="1">Vitesse</button><button data-index="2">Distance</button><button data-index="3">Accélération</button></div>
<output id="read" for="cursor"></output>
</nav>
<svg id="plot" role="img"></svg>
<input id="cursor" type="range" min="0" max="10" step=".05" value="3" aria-label="Temps écoulé depuis le départ, en secondes">
<div class="labels" id="labels"></div>
<p id="note"></p>
</section>
<h2>Levier de marche en butée</h2>
<table><thead><tr><th>Réglage</th><th>0–10 km/h</th><th>Moy. en g¹</th><th>Premiers 10 m</th><th>Vitesse max.²</th></tr></thead><tbody></tbody></table>
<small id="explain"></small>
<details><summary>Méthode d’essai et estimations</summary>
<p>Au départ, les roues sont immobiles, la batterie est pleine, les fourches sont à 0,17 m du sol et la direction est au point milieu. Le chariot accélère sur du béton sec simulé, levier en butée. Le graphique affiche un point toutes les 0,05 s. Les temps du tableau correspondent au premier pas de simulation où la condition est remplie. Chaque enregistrement prend fin dès que le chariot a parcouru 10 m et atteint sa vitesse maximale à 0,025 km/h près.</p>
<p>L’accélération est mesurée dans le sens du déplacement. Le graphique reprend le lissage sur 85 ms de l’instrument de bord et exclut la composante verticale de la gravité. Pour le tableau, on divise la variation de vitesse au sol par le temps écoulé, puis par 9,80665 m/s².</p>
<p>Les <a href="https://www.autoelevadorescentromotor.com/wp-content/uploads/2017/06/Raymond-7000-Series.pdf#page=7">données comparatives de Raymond (diapositive 7)</a> présentent la courbe du 7500 en vert. Les six repères sont des lectures approximatives de la phase d’accélération d’un essai de 15,24 m avec départ et arrivée à l’arrêt. Le réglage du contrôleur n’est pas précisé. On a extrapolé les courbes du 7500 à vide et à charge nominale à partir de cette seule charge.</p>
<p>Les <a href="https://www.hcforkliftcanada.com/wp-content/uploads/2020/12/3-Wheel-Stand-up-Lift-Truck-3000-5000lbs-1.pdf#page=6">caractéristiques du chariot à conduite debout de Hangcha (ligne 5.9)</a> indiquent les temps nécessaires pour parcourir 10 m. Ces temps servent de référence pour la distance parcourue. La forme de la courbe de vitesse du 4250 reste une estimation.</p>
<p>Les <a href="https://iparts.raymondcorp.net/iparts/docs/matrix/7500-7520_31001-Up_MM_1112860E.pdf#page=40">7500</a> et <a href="https://www.scribd.com/document/686732489/4150-4250-42000-Up-MM-1193671B">4250</a> offrent trois niveaux d’accélération programmables selon leurs manuels. ReachLab utilise ses propres réglages. Avec l’accélération « Douce », la consigne de vitesse augmente à 80 % du rythme du réglage « Moyenne ». Les commandes du 5500 restent inchangées.</p>
</details>
</main>`

const tractionBody = `<main>
<header><strong><i>R</i> &nbsp;REACHLAB &nbsp; 3.0.3</strong><span>7500 &nbsp; / &nbsp; Essai de traction</span></header>
<div id="controls" class="top">
<div class="sets" aria-label="Type d’essai" role="group">
<button data-test="accelerate" aria-pressed="true">Accélération</button>
<button data-test="plug" aria-pressed="false">Freinage par inversion</button>
</div>
<div class="sets" id="directions" aria-label="Sens de marche initial" role="group" hidden>
<button data-dir="forks" aria-pressed="true">Fourches en avant</button>
<button data-dir="power" aria-pressed="false">Groupe moteur en avant</button>
</div>
</div>
<div id="plugIntro" hidden>
<h1>De la vitesse maximale à l’arrêt</h1>
<p>À 0 s, le cariste pousse le levier jusqu’en butée dans le sens opposé à la marche. L’essai se termine au premier arrêt du chariot. Une vitesse négative de la bande de roulement indique que la roue motrice tourne à l’inverse du déplacement.</p>
</div>
<div id="accelIntro">
<h1>Comment repérer le patinage ?</h1>
<p>La vitesse périphérique de la roue motrice augmente plus vite que la vitesse du chariot. Le moteur peut encore absorber un courant élevé quand la roue commence à patiner.</p>
</div>
<section>
<div class="top"><div class="sets" aria-label="État de la surface" role="group">
<button data-run="wet" aria-pressed="true">Pneu mouillé</button>
<button data-run="slick" aria-pressed="false">Faible adhérence</button>
<button data-run="dry" aria-pressed="false">Sol sec</button>
</div><small id="setup"></small></div>
<p id="explain"></p>
<p id="stopLine" hidden></p>
<div id="plots"></div>
<label class="time" for="scrub"><span id="time"></span><b id="mode"></b><small id="limit"></small></label>
<input id="scrub" style="margin-left:31px;width:calc(100% - 31px)" type="range" min="0" value="0" step="1" aria-label="Temps dans l’enregistrement de l’essai">
<div class="time"><small>−0,40 s</small><small>Déplacez le curseur pour examiner l’essai</small><small id="end">5,00 s</small></div>
</section>
<div id="plugNotes" hidden>
<h2 id="stopTitle"></h2>
<div class="scroll"><table aria-labelledby="stopTitle">
<thead><tr><th>Surface</th><th>Temps d’arrêt</th><th>Distance</th><th>Patinage inverse</th></tr></thead>
<tbody id="stops"></tbody>
</table></div>
<p id="observation"></p>
<p>Un courant négatif à la batterie indique qu’elle reçoit de l’énergie. La courbe du moteur représente l’intensité du courant en valeur absolue. Elle reste donc positive même pendant la récupération d’énergie. Si le couple inverse fait tourner la roue à contresens, le moteur peut à nouveau consommer de l’énergie alors que le chariot se déplace encore dans son sens initial.</p>
<h2>Mesure du freinage</h2>
<p>Dans chaque sens de marche, le chariot roule d’abord cinq secondes en ligne droite sur du béton sec, levier en butée. Une fois la vitesse maximale atteinte, le simulateur reproduit le même état initial pour trois essais. Dans les essais sur pneu mouillé et à faible adhérence, les conditions changent à l’instant où le cariste inverse le levier. Pour les trois essais, seul le levier sert à freiner. Le cariste le maintient en butée jusqu’à l’arrêt. La fonction de la pédale qui enchaîne freinage par inversion et blocage est désactivée.</p>
<p>Le chronométrage et la mesure de distance commencent à l’inversion du levier. On détermine par interpolation entre deux pas de simulation le premier passage à zéro de la vitesse longitudinale du chariot. On mesure ensuite le déplacement horizontal jusqu’à cet instant. Le temps de patinage inverse ne compte que les périodes où la roue motrice touche le sol et tourne à contresens du déplacement. Les deux vitesses doivent dépasser 0,09 km/h en valeur absolue.</p>
</div>
<div id="accelNotes">
<h2>Même régime de roue, courants différents</h2>
<p>La mesure sur pneu mouillé est prise 0,25 s après l’entrée dans la zone humide. Lors d’un essai distinct sur sol sec, on a ajusté la consigne de vitesse pour obtenir le même régime de roue.</p>
<div class="scroll"><table>
<thead><tr><th>Essai</th><th>Roue (tr/min)</th><th>Chariot (km/h)</th><th>Moteur (A)</th><th>Batterie (A)</th><th>Batterie (V)</th></tr></thead>
<tbody id="compare"></tbody></table></div>
<p><b>Essayez le sol sec.</b> Quand le chariot atteint sa vitesse de croisière, le courant chute et la tension remonte alors que le pneu adhère toujours au sol. Sur pneu mouillé, le patinage commence alors que le courant est encore élevé. Un détecteur fondé sur la seule baisse du courant donnerait une fausse alerte sur sol sec et réagirait trop tard sur pneu mouillé.</p>
<h2>Évolution des signaux</h2>
<p id="timing"></p>
<p>La puissance fournie par la batterie peut brièvement augmenter lorsque le couple moteur accélère la roue qui patine. Elle diminue quand le couple baisse. Un courant plus faible réduit la chute de tension due à la résistance interne de la batterie. La tension peut donc remonter alors que le glissement persiste.</p>
</div>
<h2>Comment le contrôleur réagit-il ?</h2>
<p>Le contrôleur compare l’accélération de la roue motrice à celle qu’il prévoit d’après le couple moteur et la masse estimée du chariot. Il compare aussi la vitesse de la roue motrice à celle des deux galets porteurs avant en tenant compte de l’angle de braquage. À partir de la variation du régime moteur, il estime quelle part du couple accélère la roue et quelle part sert à vaincre la résistance au mouvement.</p>
<p>Si le patinage persiste, le contrôleur abaisse progressivement la limite de courant. Une fois les vitesses des roues de nouveau concordantes, il évalue à quel rythme il peut rétablir le couple. La vitesse au sol du graphique sert uniquement à vérifier le résultat.</p>
<details open><summary>Étalonnage et limites</summary>
<p id="cal"></p>
<p>Ces points donnent l’ordre de grandeur des mesures. Ils ne permettent pas de valider le logiciel de commande propriétaire du chariot. Le modèle suppose une force de 30 N à la bande de roulement par ampère de courant produisant du couple, ainsi qu’un courant d’excitation de 78 A en marche. La courbe du courant moteur combine ces deux composantes. Le courant de la batterie tient compte des autres consommateurs électriques et dépend de la tension de la batterie et de la vitesse de la roue.</p>
<p>Toutes les courbes proviennent du simulateur. Chaque essai commence avec une charge de batterie de 80 %, les fourches à vide à 0,17 m du sol et sans neige. Le chariot roule pendant 0,90 s avant l’essai d’accélération et pendant 5,00 s avant le freinage par inversion. Les graphiques affichent un pas de simulation sur deux ainsi que le point d’arrêt interpolé. Les mesures d’arrêt utilisent les 240 pas par seconde. Le choix de placer des codeurs à l’avant relève de la modélisation. Le soulèvement d’une roue, le ripage latéral et l’usure inégale des pneus peuvent fausser l’estimation. Pour comparer ces résultats à ceux d’un chariot réel, il faudrait synchroniser les relevés du moteur et des codeurs avec une mesure indépendante de la vitesse au sol.</p>
</details>
<details><summary>Sources et reproduction des essais</summary>
<ul>
<li><a href="https://iparts.raymondcorp.net/iparts/docs/matrix/7500-7520_31001-Up_MM_1112860E.pdf">Manuel d’entretien Raymond 7500/7520, 1112860E</a>, sections 6-44 et 6-88. Valeurs de référence du courant moteur et diagnostic des codeurs.</li>
<li><a href="https://doi.org/10.1541/ieejias.120.281">Sakai, Sado et Hori (2000)</a> ont testé la détection du glissement des roues d’un véhicule électrique expérimental à partir du courant et du régime moteur.</li>
<li><a href="https://patents.justia.com/patent/8131422">Brevet US8131422B2 de Crown sur les chariots à mât rétractable</a>, figures 5 à 7. Accélérations prévue et mesurée, réduction et rétablissement du couple. Ce brevet décrit une conception sans établir quelle solution Raymond a retenue.</li>
<li><a href="https://www.monash.edu/__data/assets/pdf_file/0017/218123/guidebook-forklifts-03.pdf#page=39">Le guide de l’Université Monash sur les chariots élévateurs</a> explique comment Toyota compare les vitesses des roues avant et arrière d’un chariot à mât rétractable à conduite debout. Le brevet <a href="https://patents.google.com/patent/EP1225078A2/en">EP1225078A2</a> explique comment tenir compte de la géométrie de direction.</li>
</ul>
<p>L’archive du code source contient <code>qa/traction-trace.mjs</code> pour produire un fichier CSV à la fréquence de simulation et <code>qa/traction-report.mjs</code> pour recréer le rapport en anglais. Après avoir installé les dépendances, exécutez l’un ou l’autre de ces scripts avec Node à la racine du dépôt. Pour un freinage par inversion à vitesse maximale, exécutez <code>MODE=plug DIR=1 node qa/traction-trace.mjs</code> pour rouler fourches en avant. Pour rouler groupe moteur en avant, réglez <code>DIR</code> sur <code>-1</code>.</p>
</details>
</main>`

const tractionLabels = {
  "Dry floor": "Sol sec",
  "Wet tread": "Pneu mouillé",
  "Low grip": "Faible adhérence",
  "At 0 s the drive tire hits water. The tread stays saturated for 0.60 s, then it dries through rolling.": "À 0 s, le pneu de la roue motrice entre dans l’eau. La bande de roulement reste gorgée d’eau pendant 0,60 s, puis sèche en roulant.",
  "At 0 s grip drops from 0.68 to 0.18. The truck reaches dry concrete again at 2.50 s.": "À 0 s, le coefficient d’adhérence passe de 0,68 à 0,18. Le chariot retrouve le béton sec à 2,50 s.",
  "Grip stays at 0.68. The dashed vertical line marks 0 s.": "Le coefficient d’adhérence reste à 0,68. Le trait vertical discontinu marque l’instant 0 s.",
  "Monitoring": "Surveillance",
  "Wheelspin": "Patinage",
  "Reducing torque": "Réduction du couple",
  "Restoring torque": "Rétablissement du couple",
  "Speed": "Vitesse",
  "Ground": "Au sol",
  "Tread": "Bande de roulement",
  "Current": "Courant",
  "Motor est.": "Moteur (est.)",
  "Pack": "Batterie",
  "Pack voltage": "Tension de la batterie",
  "Terminal": "Aux bornes",
  "Traction limit ": "Limite de traction ",
  " km/h to zero · ": " km/h à l’arrêt · ",
  "Stopping results · ": "Résultats du freinage · ",
  "Forks first": "Fourches en avant",
  "Power unit first": "Groupe moteur en avant",
  "On this run, reverse spin registered at ": "Pour cet essai, le patinage inverse a commencé à ",
  " s with the truck still travelling at ": " s, alors que le chariot roulait encore à ",
  " km/h. The tread reached ": " km/h. La vitesse de la bande de roulement a atteint ",
  " km/h. Pack draw peaked at ": " km/h. Le courant maximal fourni par la batterie a atteint ",
  "The wheel slowed with the truck. Its tiny reversal just before the stop stayed below the reverse-spin threshold. The controller kept the traction limit at 100%.": "La roue a ralenti en même temps que le chariot. Sa brève rotation en sens inverse juste avant l’arrêt est restée sous le seuil de détection du patinage inverse. Le contrôleur a maintenu la limite de traction à 100 %.",
  "Empty forks · ": "Fourches à vide · ",
  "Full plug": "Inversion à fond",
  "Full throttle": "Pleine accélération",
  "Wet spin": "Patinage sur pneu mouillé",
  "Dry cruise": "Croisière sur sol sec",
  "In the wet run, the controller flags spin after about ": "Sur pneu mouillé, le contrôleur détecte le patinage après environ ",
  " ms. After 0.10 s the tire is turning at ": " ms. Au bout de 0,10 s, la vitesse de la bande de roulement atteint ",
  " km/h and the truck is travelling at ": " km/h et le chariot roule à ",
  " km/h. Motor current still reads ": " km/h. Le courant moteur est encore de ",
  " A. The current limit starts falling at about ": " A. La limite de courant commence à baisser vers ",
  " s. By ": " s. À ",
  " s the speeds agree again and the controller begins restoring torque.": " s, les vitesses concordent de nouveau et le contrôleur commence à rétablir le couple.",
  "Raymond’s A11 service test gives 80 A cruising at 4.8 km/h and a 275 A maximum while plugging from that speed. At the same travel speed, set by the simulated lever, the model gives ": "L’essai d’entretien A11 de Raymond donne 80 A à la vitesse de croisière de 4,8 km/h et un maximum de 275 A lors d’un freinage par inversion à partir de cette vitesse. À la même vitesse, réglée au levier dans le simulateur, le modèle donne ",
  " A cruising and peak plug readings of ": " A en régime de croisière. Les pointes de courant au freinage par inversion atteignent ",
  " A forks first and ": " A fourches en avant et ",
  " A power unit first.": " A groupe moteur en avant."
}

const accelerationLabels = {
  "Medium": "Moyenne",
  "Hard": "Forte",
  "Soft": "Douce",
  "Empty": "À vide",
  "1,134 kg": "1 134 kg",
  "2,041 kg": "2 041 kg",
  "1,814 kg": "1 814 kg",
  "Raymond’s green 7500 curve reads about 8.0 km/h at 3 s and 11.1 km/h at 6 s. Medium reaches ": "La courbe verte du 7500 publiée par Raymond indique environ 8,0 km/h à 3 s et 11,1 km/h à 6 s. Avec le réglage « Moyenne », le chariot atteint respectivement ",
  " and ": " et ",
  " White circles mark the published curve.": " Les cercles blancs indiquent les points de la courbe publiée.",
  " Select Speed for the reference points.": " Sélectionnez « Vitesse » pour voir les points de référence.",
  "This load is an estimate. Select 1,134 kg and Speed to see the published Raymond comparison.": "Pour cette charge, la courbe est une estimation. Sélectionnez « 1 134 kg » et « Vitesse » pour voir les données comparatives publiées par Raymond.",
  "The 4250 estimate uses a comparable 36 V Hangcha stand-up truck. It covers 10 m in ": "L’estimation pour le 4250 se fonde sur un chariot Hangcha de 36 V à conduite debout comparable. Ce dernier parcourt 10 m en ",
  "6.1": "6,1",
  "6.0": "6,0",
  " s. Medium takes ": " s. Avec le réglage « Moyenne », le 4250 met ",
  " The white circle marks the comparison truck.": " Le cercle blanc indique la mesure du chariot de référence.",
  " Select Distance for the reference point.": " Sélectionnez « Distance » pour voir le point de référence.",
  "¹ Average longitudinal acceleration from 0 to 10 km/h, excluding gravity.  ² Within 0.025 km/h of ": "¹ Accélération longitudinale moyenne de 0 à 10 km/h, hors gravité.  ² À 0,025 km/h près de la vitesse maximale de ",
  "Complete": "Terminé",
  "Speed": "Vitesse",
  "Longitudinal acceleration": "Accélération longitudinale",
  " by time for three travel settings": " en fonction du temps pour les trois réglages d’accélération"
}

const styles = `
.report-links{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px;font-size:13px;margin-bottom:17px}
.report-links span{opacity:.78}
.report-links a{text-underline-offset:3px}
.report-links a:hover{text-decoration-thickness:2px}
label,select{min-width:0;max-width:100%}
nav div,.values{flex-wrap:wrap}
#controls .sets{max-width:100%}
.values span{white-space:nowrap}
@media(max-width:640px){
  .report-links{font-size:12px}
  #controls .sets{gap:3px}
  #controls button{padding:8px 6px}
  nav div{gap:4px}
  nav button{padding:8px 6px}
  .time{gap:4px}
  .time small{font-size:12px}
}
@media print{
  :root{color-scheme:light;--text:#162632;--muted:#304557;--line:#b7c5ce;--mint:#045c56}
  body,main,section,#controls .sets{background:white;color:#162632}
  main{padding:0}
  body,select,button,table,td,th,small,details,summary,.labels,.report-links{font-size:9pt}
  h1{font-size:18pt}h2{font-size:13pt}
  a,b,strong,span,small,p,li,th,td,label,.time small,.top small,#mode,#stopLine{color:#203241!important}
  button,select,#controls button{color:#203241;background:white;border:1px solid #8197a6;padding:4px 7px}
  button[aria-pressed=true],#controls button[aria-pressed=true]{color:#152c3a;background:white;border:2px solid #203241;font-weight:bold}
  .report-links a,input[type=range],.time:last-child{display:none}
  .plot,table,section,header,.controls{break-inside:avoid}
  h1,h2,summary{break-after:avoid}
  tr.selected{background:white;font-weight:bold}
  svg text{fill:#203241}
  svg circle{fill:white}
  svg circle[stroke="#f7fafc"],svg .cursor{stroke:#162632}
  svg path[stroke="#29404d"],svg path[stroke="#354454"]{stroke:#ced6dc}
  svg [stroke="#8be5d8"],svg [stroke="#84ecde"]{stroke:#00645f}
  svg [stroke="#ffbf60"],svg [stroke="#ffbc6e"],svg [stroke="#ffd08c"]{stroke:#994500}
  svg [stroke="#a9b8ee"],svg [stroke="#a6b9ff"]{stroke:#3745a3}
  [style*="#8be5d8"],[style*="#84ecde"]{color:#00645f!important}
  [style*="#ffbf60"],[style*="#ffbc6e"],[style*="#ffd08c"]{color:#994500!important}
  [style*="#a9b8ee"],[style*="#a6b9ff"]{color:#3745a3!important}
  .values b{color:inherit!important}
}
`

// Use the existing plot function at the print width. Reveal methodology
// on paper and restore the reader's open/closed sections afterwards.
function printEvents(render) {
  return `
let collapsedSections=[]
window.addEventListener('beforeprint',()=>{
  collapsedSections=[...document.querySelectorAll('details:not([open])')]
  collapsedSections.forEach(section=>section.open=true)
  ${render}()
})
window.addEventListener('afterprint',()=>{
  collapsedSections.forEach(section=>section.open=false)
  ${render}()
})
`
}

function translateScript(input, labels, traction) {
  let script=input
  for(const [en,fr] of Object.entries(labels)){
    const quoted="'"+en+"'"
    const source=script.includes(quoted)?quoted:'>'+en+'<'
    const target=source===quoted?"'"+fr+"'":'>'+fr+'<'
    if(!script.includes(source))throw new Error('Report label missing: '+en)
    script=script.replaceAll(source,target)
  }
  // Localize displayed decimals only. SVG point lists require a dot,
  // and every numeric input and selector keeps its original value.
  script=script.split('\n').map(line=>line.includes('<polyline')?line:
    line.replace(/\.toFixed\([^()]*\)/g,"$&.replace('.',',')")).join('\n')
  if(traction){
    script=script.replace("+'%'\n el('mode')","+' %'\n el('mode')")
  }else{
    script=script.replace("$('#read').textContent=t.toFixed",`cursor.setAttribute('aria-valuetext',t.toFixed(2).replace('.',',')+' s')
 $('#read').textContent=t.toFixed`)
  }
  return script
}

const reports={
  acceleration:{title:'Essais d’accélération',version:'3.0.9',body:accelerationBody,labels:accelerationLabels,data:'const runs='},
  traction:{title:'Rapport sur l’adhérence',version:'3.0.3',body:tractionBody,labels:tractionLabels,data:'const data='}
}

function report(slug, html, french) {
  if(!Object.hasOwn(reports,slug))throw new Error('Unknown report: '+slug)
  const {title,version,body,labels,data}=reports[slug]
  const start=html.indexOf(data), scriptStart=html.indexOf('\n',start),end=html.indexOf('</script>',scriptStart)
  if(start<0||scriptStart<0||end<0||!html.includes('<title>ReachLab '+version+' · '))
    throw new Error('Expected English '+version+' report: '+slug)
  const home=french?'/fr/':'/'
  const back=french?'← Retour à l’accueil':'← Back to home'
  const language=french?'English':'Français'
  const lang=french?'en':'fr'
  const linkId=french?'english':'french'
  const target=(french?'/':'/fr/')+'reachlab/'+slug+'/'
  const links=`<div class="report-links"><a href="${home}">${back}</a><span>Documentation 3.1.1</span><a data-lang-switch id="${linkId}" href="${target}" lang="${lang}" hreflang="${lang}">${language}</a></div>`
  let prefix=html.slice(0,start)
  const record=html.slice(start,scriptStart)
  let script=html.slice(scriptStart,end)
  const traction=slug==='traction'
  if(french) {
    prefix=prefix.replace(/<html lang="en(?:-CA)?">/,'<html lang="fr-CA">')
      .replace(/<title>.*?<\/title>/,'<title>ReachLab '+version+' · '+title+'</title>')
      .replace(/<main>[\s\S]*?<\/main>/,()=>body)
    script=translateScript(script,labels,traction)
  }
  prefix=prefix.replace('</style>',styles+'</style>').replace('<main>','<main>\n'+links)
  if(traction)script=script.replace('function testFromURL(){',`function testFromURL(){
 el('${linkId}').setAttribute('href','${target}'+location.hash)`)
  script+=printEvents(traction?'draw':'render')
  return prefix+record+script+html.slice(end)
}

export function frenchReport(slug, html) {
  return report(slug,html,true)
}

export function englishReport(slug, html) {
  return report(slug,html,false)
}

