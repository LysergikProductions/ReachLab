// Run node qa/steering-preview.mjs in the ReachLab source tree.
// The old trace below is frozen so rebuilding does not need an older checkout.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {DEG,setPhysicsRate} from '../src/spec.js'
import {sweepGain} from '../src/reachSweep.js'
import {baseRate} from '../src/steeringRate.js'
const minimum = baseRate*sweepGain(0)/DEG
assert.ok(Math.abs(minimum-35)<1e-10)
const hz=240
setPhysicsRate(hz)
function measure(Truck,direction){
  const s=new Truck({truck:'7500',assist:false})
  const stop=s.spec.steerLimit
  s.groundSpeed=0
  s.steer=-direction*stop
  s.discAngle=s.steer*s.cfg.tillerRatio
  const input={steer:direction,keySteer:true}
  const out=[],back=[]
  let pause=0
  for(let tick=1;tick<=hz*5;tick++){
    const a=direction*s.steer
    s.steering(input)
    const b=direction*s.steer
    if(b>=stop-1e-12){
      back.reverse()
      assert(out.length&&back.length)
      return {profiles:[{rows:out},{rows:back}],seconds:tick/hz,pause}
    }
    if(a===0&&b===0)pause++
    const x=(a+b)*.5/DEG
    const rate=Math.abs(b-a)*hz/DEG
    if(a*b>=0)(x<0?back:out).push([+Math.abs(x).toFixed(5),+rate.toFixed(5)])
  }
  throw Error('Steering did not complete within five seconds')
}
function capture(Truck){
  const right=measure(Truck,1)
  assert.deepEqual(right,measure(Truck,-1))
  return right
}
const lock=new Sim({truck:'7500'}).spec.steerLimit/DEG
const baseline={"profiles":[{"rows":[[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0],[0.00002,0.00971],[0.00089,0.40962],[0.0052,1.65752],[0.01638,3.70957],[0.03762,6.48619],[0.07178,9.90779],[0.12137,13.89481],[0.18858,18.36767],[0.27528,23.24679],[0.38298,28.45258],[0.5129,33.90548],[0.66588,39.52591],[0.84246,45.23428],[1.04285,50.95102],[1.26691,56.59656],[1.51417,62.09132],[1.78385,67.35571],[2.07482,72.31016],[2.38563,76.8751],[2.71447,80.97094],[3.05924,84.51811],[3.41748,87.43704],[3.78641,89.64813],[4.16291,91.07183],[4.54355,91.63841],[4.92545,91.67325],[5.30743,91.67325],[5.6894,91.67325],[6.07137,91.67325],[6.45334,91.67325],[6.83531,91.67325],[7.21728,91.67325],[7.59926,91.67325],[7.98123,91.67325],[8.3632,91.67325],[8.74517,91.67325],[9.12714,91.67325],[9.50912,91.67325],[9.89109,91.67325],[10.27306,91.67325],[10.65503,91.67325],[11.037,91.67325],[11.41898,91.67325],[11.80095,91.67325],[12.18292,91.67325],[12.56489,91.67325],[12.94686,91.67325],[13.32883,91.67325],[13.71081,91.67325],[14.09278,91.67325],[14.47475,91.67325],[14.85672,91.67325],[15.23869,91.67325],[15.62067,91.67325],[16.00264,91.67325],[16.38461,91.67325],[16.76658,91.67325],[17.14855,91.67325],[17.53053,91.67325],[17.9125,91.67325],[18.29447,91.67325],[18.67644,91.67325],[19.05841,91.67325],[19.44038,91.67325],[19.82236,91.67325],[20.20433,91.67325],[20.5863,91.67325],[20.96827,91.67325],[21.35024,91.67325],[21.73222,91.67325],[22.11419,91.67325],[22.49616,91.67325],[22.87813,91.67325],[23.2601,91.67325],[23.64207,91.67325],[24.02405,91.67325],[24.40602,91.67325],[24.78799,91.67325],[25.16996,91.67325],[25.55193,91.67325],[25.93391,91.67325],[26.31588,91.67325],[26.69785,91.67325],[27.07982,91.67325],[27.46179,91.67325],[27.84377,91.67325],[28.22574,91.67325],[28.60771,91.67325],[28.98968,91.67325],[29.37165,91.67325],[29.75362,91.67325],[30.1356,91.67325],[30.51757,91.67325],[30.89954,91.67325],[31.28151,91.67325],[31.66348,91.67325],[32.04546,91.67325],[32.42743,91.67325],[32.8094,91.67325],[33.19137,91.67325],[33.57334,91.67325],[33.95532,91.67325],[34.33729,91.67325],[34.71926,91.67325],[35.10123,91.67325],[35.4832,91.67325],[35.86517,91.67325],[36.24715,91.67325],[36.62912,91.67325],[37.01109,91.67325],[37.39306,91.67325],[37.77503,91.67325],[38.15701,91.67325],[38.53898,91.67325],[38.92095,91.67325],[39.30292,91.67325],[39.68489,91.67325],[40.06687,91.67325],[40.44884,91.67325],[40.83081,91.67325],[41.21278,91.67325],[41.59475,91.67325],[41.97672,91.67325],[42.3587,91.67325],[42.74067,91.67325],[43.12264,91.67325],[43.50461,91.67325],[43.88658,91.67325],[44.26856,91.67325],[44.65053,91.67325],[45.0325,91.67325],[45.41447,91.67325],[45.79644,91.67325],[46.17841,91.67325],[46.56039,91.67325],[46.94236,91.67325],[47.32433,91.67325],[47.7063,91.67325],[48.08827,91.67325],[48.47025,91.67325],[48.85222,91.67325],[49.23419,91.67325],[49.61616,91.67325],[49.99813,91.67325],[50.38011,91.67325],[50.76208,91.67325],[51.14405,91.67325],[51.52602,91.67325],[51.90799,91.67325],[52.28996,91.67325],[52.67194,91.67325],[53.05391,91.67325],[53.43588,91.67325],[53.81785,91.67325],[54.19982,91.67325],[54.5818,91.67325],[54.96377,91.67325],[55.34574,91.67325],[55.72771,91.67325],[56.10968,91.67325],[56.49166,91.67325],[56.87363,91.67325],[57.2556,91.67325],[57.63757,91.67325],[58.01954,91.67325],[58.40151,91.67325],[58.78349,91.67325],[59.16546,91.67325],[59.54743,91.67325],[59.9294,91.67325],[60.31137,91.67325],[60.69335,91.67325],[61.07532,91.67325],[61.45729,91.67325],[61.83926,91.67325],[62.22123,91.67325],[62.60321,91.67325],[62.98518,91.67325],[63.36715,91.67325],[63.74912,91.67325],[64.13109,91.67325],[64.51306,91.67325],[64.89504,91.67325],[65.27701,91.67325],[65.65898,91.67325],[66.04095,91.67325],[66.42292,91.67325],[66.8049,91.67325],[67.18687,91.67325],[67.56884,91.67325],[67.95081,91.67325],[68.33278,91.67325],[68.71475,91.67325],[69.09673,91.67325],[69.4787,91.67325],[69.86067,91.67325],[70.24264,91.67325],[70.62461,91.67325],[71.00659,91.67325],[71.38856,91.67325],[71.77053,91.67325],[72.1525,91.67325],[72.53447,91.67325],[72.91645,91.67325],[73.29842,91.67325],[73.68039,91.67325],[74.06236,91.67325],[74.44433,91.67325],[74.8263,91.67325],[75.20828,91.67325],[75.59025,91.67325],[75.97222,91.67325],[76.35419,91.67325],[76.73616,91.67325],[77.11814,91.67325],[77.50011,91.67325],[77.88208,91.67325],[78.26405,91.67325],[78.64602,91.67325],[79.028,91.67325],[79.40997,91.67325],[79.79194,91.67325],[80.17391,91.67325],[80.55588,91.67325],[80.93785,91.67325],[81.31983,91.67325],[81.7018,91.67325],[82.08377,91.67325],[82.46574,91.67325],[82.84771,91.67325],[83.22969,91.67325],[83.61166,91.67325],[83.99363,91.67325],[84.3756,91.67325],[84.75757,91.67325],[85.13955,91.67325],[85.52152,91.67325],[85.90349,91.67325],[86.28546,91.67325],[86.66743,91.67325]]},{"rows":[[0.00008,0.03815],[0.02061,9.81578],[0.07174,14.72861],[0.14335,19.64144],[0.23542,24.55427],[0.34797,29.4671],[0.48098,34.37993],[0.63447,39.29276],[0.80842,44.20559],[1.00285,49.11842],[1.21774,54.03125],[1.45311,58.94408],[1.70894,63.8569],[1.98525,68.76973],[2.28202,73.68256],[2.59927,78.59539],[2.93698,83.50822],[3.29517,88.42105],[3.67383,93.33388],[4.07295,98.24671],[4.49255,103.15954],[4.93261,108.07237],[5.39315,112.9852],[5.87386,117.7565],[6.36747,119.17522],[6.86403,119.17522],[7.3606,119.17522],[7.85716,119.17522],[8.35372,119.17522],[8.85029,119.17522],[9.34685,119.17522],[9.84341,119.17522],[10.33998,119.17522],[10.83654,119.17522],[11.33311,119.17522],[11.82967,119.17522],[12.32623,119.17522],[12.8228,119.17522],[13.31936,119.17522],[13.81592,119.17522],[14.31249,119.17522],[14.80905,119.17522],[15.30561,119.17522],[15.80218,119.17522],[16.29874,119.17522],[16.7953,119.17522],[17.29187,119.17522],[17.78843,119.17522],[18.28499,119.17522],[18.78156,119.17522],[19.27812,119.17522],[19.77468,119.17522],[20.27125,119.17522],[20.76781,119.17522],[21.26437,119.17522],[21.76094,119.17522],[22.2575,119.17522],[22.75406,119.17522],[23.25063,119.17522],[23.74719,119.17522],[24.24375,119.17522],[24.74032,119.17522],[25.23688,119.17522],[25.73344,119.17522],[26.23001,119.17522],[26.72657,119.17522],[27.22313,119.17522],[27.7197,119.17522],[28.21626,119.17522],[28.71282,119.17522],[29.20939,119.17522],[29.70595,119.17522],[30.20252,119.17522],[30.69908,119.17522],[31.19564,119.17522],[31.69221,119.17522],[32.18877,119.17522],[32.68533,119.17522],[33.1819,119.17522],[33.67846,119.17522],[34.17502,119.17522],[34.67159,119.17522],[35.16815,119.17522],[35.66471,119.17522],[36.16128,119.17522],[36.65784,119.17522],[37.1544,119.17522],[37.65097,119.17522],[38.14753,119.17522],[38.64409,119.17522],[39.14066,119.17522],[39.63722,119.17522],[40.13378,119.17522],[40.63035,119.17522],[41.12691,119.17522],[41.62347,119.17522],[42.12004,119.17522],[42.6166,119.17522],[43.11316,119.17522],[43.60973,119.17522],[44.10629,119.17522],[44.60285,119.17522],[45.09942,119.17522],[45.59598,119.17522],[46.09254,119.17522],[46.58911,119.17522],[47.08567,119.17522],[47.58224,119.17522],[48.0788,119.17522],[48.57536,119.17522],[49.07193,119.17522],[49.56849,119.17522],[50.06505,119.17522],[50.56162,119.17522],[51.05818,119.17522],[51.55474,119.17522],[52.05131,119.17522],[52.54787,119.17522],[53.04443,119.17522],[53.541,119.17522],[54.03756,119.17522],[54.53412,119.17522],[55.03069,119.17522],[55.52725,119.17522],[56.02381,119.17522],[56.52038,119.17522],[57.01694,119.17522],[57.5135,119.17522],[58.01007,119.17522],[58.50663,119.17522],[59.00319,119.17522],[59.49976,119.17522],[59.99632,119.17522],[60.49288,119.17522],[60.98945,119.17522],[61.48601,119.17522],[61.98257,119.17522],[62.47914,119.17522],[62.9757,119.17522],[63.47226,119.17522],[63.96883,119.17522],[64.46536,119.15947],[64.96166,119.06568],[65.45738,118.88019],[65.95214,118.60526],[66.44558,118.24315],[66.93733,117.79613],[67.42704,117.26646],[67.91438,116.6564],[68.39901,115.96822],[68.88062,115.20419],[69.35889,114.36657],[69.83353,113.45761],[70.30423,112.4796],[70.77072,111.43478],[71.23272,110.32543],[71.68997,109.15382],[72.14221,107.92219],[72.5892,106.63283],[73.0307,105.28798],[73.46649,103.88993],[73.89634,102.44093],[74.32006,100.94324],[74.73744,99.39913],[75.1483,97.81087],[75.55244,96.18072],[75.94972,94.51094],[76.33996,92.8038],[76.72301,91.06156],[77.09874,89.28649],[77.467,87.48085],[77.82768,85.64691],[78.18067,83.78692],[78.52586,81.90316],[78.86315,79.99789],[79.19247,78.07337],[79.51373,76.13187],[79.82687,74.17565],[80.13183,72.20698],[80.42857,70.22811],[80.71705,68.24133],[80.99724,66.24888],[81.26912,64.25303],[81.53268,62.25605],[81.78792,60.26021],[82.03485,58.26776],[82.2735,56.28097],[82.50388,54.3021],[82.72604,52.33343],[82.94002,50.37721],[83.14588,48.43571],[83.34368,46.51119],[83.53351,44.60592],[83.71544,42.72216],[83.88958,40.86217],[84.05602,39.02823],[84.21487,37.22259],[84.36627,35.44752],[84.51034,33.70528],[84.64722,31.99814],[84.77707,30.32836],[84.90004,28.69821],[85.0163,27.10995],[85.12605,25.56584],[85.22945,24.06815],[85.32671,22.61915],[85.41805,21.2211],[85.50367,19.87625],[85.5838,18.58689],[85.65868,17.35526],[85.72855,16.18365],[85.79367,15.0743],[85.85431,14.02948],[85.91072,13.05147],[85.96321,12.14252],[86.01206,11.30489],[86.05757,10.54086],[86.10006,9.85268],[86.13984,9.24262],[86.17725,8.71295],[86.21262,8.26593],[86.24631,7.90382],[86.27867,7.62889],[86.31007,7.4434],[86.34089,7.34962],[86.37148,7.33386],[86.40204,7.33386],[86.43259,7.33386],[86.46315,7.33386],[86.49371,7.33386],[86.52427,7.33386],[86.55482,7.33386],[86.58538,7.33386],[86.61594,7.33386],[86.6465,7.33386],[86.67706,7.33386],[86.70761,7.33386],[86.73817,7.33386],[86.76873,7.33386],[86.79929,7.33386],[86.82984,7.33386],[86.8604,7.33386],[86.89096,7.33386],[86.92152,7.33386],[86.95207,7.33386],[86.98263,7.33386],[87.01319,7.33386],[87.04375,7.33386],[87.07431,7.33386]]}],"seconds":2.075,"pause":8}
const run=capture(Sim)
const current=run.profiles,legacy=baseline.profiles
// Centre is a single point, often inside a tick. Insert the calibrated
// instantaneous value there instead of treating it as a stopped axle.
assert.equal(run.pause,0,'The new 7500 steering must pass straight without stopping')
for (const profile of current){
  assert(profile.rows[0][1]>=34.99 && profile.rows[0][1]<45,'Unexpected centre rate')
  profile.rows=profile.rows.filter(([x])=>x>0)
  profile.rows.unshift([0,minimum])
}
for (const profile of legacy){
  profile.rows=profile.rows.filter(([x])=>x>0)
  profile.rows.unshift([0,0])
}
console.log('Sweep duration',run.seconds,'s. Full ticks at rest',run.pause)

// Sparse visual readings from the two supplied sketches. The endpoint
// strokes around zero overlap, so omit that ambiguous part of the drawing.
const sketch=[
  [[1,57],[2,62],[3,67],[4,72],[5,76],[6,81],[7,85],[10,89],[14,91],[18,92]],
  [[1,68],[2,77],[3,89],[4,99],[5,107],[7,112],[10,117],[14,119]]
]
const html=String.raw`<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ReachLab 3.1 · Steering preview</title>
<style>
*{box-sizing:border-box}
:root{--ink:#183245;--light:#5a7081;--line:#cddae4;--blue:#3449bf;--orange:#bc4b12;--teal:#11756f}
body{margin:0;background:#ebf0f4;color:var(--ink);font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
header,.bar,.controls,.legend,.panel,.key,section,.measurements,label,aside{display:flex;align-items:center}
header{background:#122838;color:white;padding:15px clamp(18px,3vw,54px);gap:12px;font-weight:720}
.brand{letter-spacing:.02em;font-size:18px;line-height:1}
.brand span{color:#8bd8d1}
.edition{border-left:1px solid #637888;padding-left:15px;font-size:14px;font-weight:530;color:#d6e2e9}
header small{font-size:13px;margin-left:auto;color:#bfd2df;font-weight:550}
main{max-width:1820px;margin:auto;padding:clamp(12px,2vw,35px)}
.bar{justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px}
h1{font-size:clamp(24px,2.4vw,36px);margin:0;font-weight:690;letter-spacing:-.04em;line-height:1.13}
p{margin:6px 0 0;color:var(--light)}
.controls,.legend{gap:17px;flex-wrap:wrap}
label,.key{gap:8px;font-weight:600;font-size:14px}
label,button,input{cursor:pointer}
input{margin:0;accent-color:var(--teal);width:17px;height:17px}
.panel{padding:3px;border:1px solid #bfced9;background:#f7fafd;border-radius:10px}
button{font:inherit;font-size:14px;font-weight:620;border:none;border-radius:7px;background:transparent;color:#536879;padding:7px 13px}
button:hover{color:var(--ink);background:#e5ebef}
button[aria-pressed=true]{background:var(--ink);color:white}
article{background:#fff;box-shadow:0 5px 20px #1f385508;border:1px solid var(--line);border-radius:15px;overflow:hidden}
section{padding:14px 24px;justify-content:space-between;gap:10px 25px;flex-wrap:wrap;min-height:78px}
.key:before{content:"";height:4px;width:25px;border-radius:3px;background:currentColor}
.key.old:before{height:0;border-radius:0;border-top:2px dashed currentColor;background:none}
.key.sketch:before{height:8px;width:8px;border:2px solid currentColor;border-radius:50%;background:white}
[hidden]{display:none!important}
.blue{color:var(--blue)}.orange{color:var(--orange)}.old,.sketch{color:#607481}
.measurements{gap:20px;flex-wrap:wrap}
.measurements div{min-width:92px;padding-left:17px;border-left:1px solid #d8e2ea}
.measurements output{font-size:20px;letter-spacing:-.02em;font-weight:700;line-height:1.3}
.measurements small{font-size:12px;font-weight:580;display:block;color:var(--light)}
#plot{display:block;width:100%;height:clamp(340px,calc(100dvh - 334px),970px);cursor:crosshair;touch-action:pan-y;user-select:none}
#plot:focus-visible{outline:2px solid #1e8379;outline-offset:-4px}
aside{padding:13px 24px;border-top:1px solid #dce5ec;background:#f8fafc;color:#546a7a;gap:6px 28px;font-size:13px;flex-wrap:wrap;justify-content:space-between}
details{margin:13px 3px 0;color:var(--light);font-size:13px}
summary{cursor:pointer;font-weight:590}
details p{max-width:1050px}
@media(max-width:960px){
 #plot{height:clamp(340px,calc(100dvh - 390px),720px)}
 section{padding:16px 16px 10px;gap:12px}
 .measurements div:first-child{border:none;padding-left:0}
 .measurements{gap:10px}
 .measurements div{padding-left:11px;min-width:69px}
 .measurements output{font-size:18px}
 .controls,.legend{gap:11px 16px}
 .key,label,button{font-size:13px}
 aside{padding:12px 16px}
}
@media(max-width:560px){
 header{padding:12px;gap:8px}.edition{padding-left:8px;font-size:13px}header small{display:none}
 .bar{gap:12px;margin-bottom:10px}
 .bar p{font-size:13px}
 .panel{width:100%} button{flex:1}
 .controls{width:100%}
 .key:before{width:17px}
 section{padding:12px}
 .legend{gap:8px 12px}
 .measurements{width:100%;justify-content:space-between}
 .measurements output{font-size:16px}
}
</style></head>
<body>
<header><svg viewBox="0 0 36 36" aria-hidden="true" width="30" height="30"><rect width="36" height="36" rx="7" fill="#f34c45"/><path fill="white" d="M8 7h13a6 6 0 0 1 0 12h-1l9 10h-6L12 15h9a2 2 0 0 0 0-4H8zM8 22h4v7H8z"/></svg>
<div class="brand">REACH<span>LAB</span></div><div class="edition">3.1 · Steering preview</div><small>ReachWorks 7500</small></header>
<main>
<div class="bar">
<div><h1>Steering response</h1><p>Reach 7500 &nbsp;·&nbsp; 0 km/h &nbsp;·&nbsp; 240 TPS &nbsp;·&nbsp; One continuous sweep</p></div>
<div class="controls">
<button id="flip" style="border:1px solid #bbcad5;background:white;color:var(--ink)" title="Reverse the sweep">Left → right</button>
<label><input type="checkbox" id="old" checked>3.0.9</label>
<label><input type="checkbox" id="target" checked>Sketch</label>
<div class="panel" role="group" aria-label="Angle range"><button data-span="0">Full range</button><button data-span="18" aria-pressed="true">±18°</button><button data-span="5">±5°</button></div>
</div>
</div>
<article>
<section>
<div class="legend"><span class="key blue">Turning further</span><span class="key orange">Returning to centre</span><span id="oldKey" class="key old">3.0.9 sweep</span><span id="sketchKey" class="key sketch">Sketch</span></div>
<div class="measurements">
<div><small>Angle</small><output id="angle"></output></div>
<div><small>3.1 rate</small><output id="turn"></output></div>
<div id="prior"><small>3.0.9 rate</small><output id="back"></output></div>
</div>
</section>
<svg id="plot" tabindex="0" role="slider" aria-label="Steering angle in degrees. Use the arrow keys for precise readings."></svg>
<aside><span>Move over the graph or use ← and → to read the 3.1 rates.</span><span id="compare"></span></aside>
</article>
<details><summary>How the curves were measured</summary>
<p>Starting at full left lock, hold D through straight to full right lock. Use the direction button to see the same test with A. Both sweeps were measured separately with normal sensitivity. The dashed 3.0.9 trace includes the old pause at centre.</p>
<p>Moving rates are measured over 1/240 s and plotted at the midpoint of each tick. The 3.1 sample at 0° uses the instantaneous 35°/s minimum because a tick can straddle straight. Elsewhere the readout interpolates between samples. Lock endpoints show the nearest complete moving tick. Open circles approximate the hand-drawn sketch.</p>
</details>
</main>
<script>
const {current,legacy,lock,sketch}=${JSON.stringify({current,legacy,lock,sketch})};
const $=id=>document.getElementById(id)
const plot=$('plot'), colours=['#3449bf','#bc4b12']
let sign=1,span=18, value=0, X,Y,L,R,T,B
const abs=Math.abs
const signed=n=>(n<0?'−':n>0?'+':'')+abs(n).toFixed(1)+'°'
const rate=n=>n.toFixed(1)+'°/s'
const interpolate=(data,x)=>{
 const a=data.rows
 for(let i=1;i<a.length;i++){
   const [end,b]=a[i]
   if(x>end) continue
   const [start,c]=a[i-1]
   if(end===start) return b
   return c+(b-c)*Math.max(0,(x-start)/(end-start))
 }
 return a[a.length-1][1]
}
const line=(x,y,a,b,c,w=1,d='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+d+'"/>'
const dot=(x,y,r,c,f)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="'+c+'" stroke-width="2" fill="'+f+'"/>'
function select(n){
 value=Math.min(span,Math.max(-span,n))
 const i=sign*value<0?1:0,x=X(value)
 const a=interpolate(current[i],abs(value)), b=interpolate(legacy[i],abs(value))
 $('angle').textContent=signed(value)
 $('turn').textContent=rate(a)
 $('turn').className=i?'orange':'blue'
 $('back').textContent=rate(b)
 plot.setAttribute('aria-valuenow',value.toFixed(1))
 plot.setAttribute('aria-valuetext',signed(value)+', '+rate(a))
 $('cross').innerHTML=line(x,T,x,B,'#364e61',1.3,'4 4')+dot(x,Y(a),5,'white',colours[i])+($('old').checked?dot(x,Y(b),4,'white','#526b7c'):'')
}
function draw(){
 const w=plot.clientWidth,h=plot.clientHeight,small=w<620,full=span===lock
 L=small?45:78; R=w-(small?20:36); T=23; B=h-62
 X=u=>L+(u/span+1)*.5*(R-L)
 Y=u=>B-u/125*(B-T)
 const old=$('old').checked,target=$('target').checked
 $('oldKey').hidden=$('prior').hidden=!old
 $('sketchKey').hidden=!target
 $('flip').textContent=sign>0?'Left → right':'Right → left'
 $('compare').textContent=(sign>0?'Hold D':'Hold A')+'   ·   '+(full?'Full lock to full lock':'Centre detail')+'   ·   35°/s at straight'
 document.querySelectorAll('[data-span]').forEach(b=>b.setAttribute('aria-pressed',String(span===(Number(b.dataset.span)||lock))))
 plot.setAttribute('aria-valuemin',-span)
 plot.setAttribute('aria-valuemax',span)
 const text=(x,y,t,size=12,weight=500,fill='#506679',anchor='middle',attrs='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+fill+'" font-size="'+size+'" font-weight="'+weight+'" '+attrs+'>'+t+'</text>'
 let html='<defs><clipPath id="bounds"><rect x="'+L+'" y="'+T+'" width="'+(R-L)+'" height="'+(B-T)+'"/></clipPath></defs>'
 for(let j=0;j<=125;j+=h>600?1:2){
   const y=Y(j),major=j%10===0
   html+=line(L,y,R,y,major?'#bccdd9':'#e7edf2',major?1:.65)
   if(major)html+=text(L-10,y+4,j,12,510,'#486176','end')
 }
 const unit=full?1:span===5?.25:.5
 const step=full?(small?40:w<900?20:10):span===5?(small?2:1):(small?6:w<960?4:2)
 const count=Math.floor(span/unit)
 for(let i=-count;i<=count;i++){
   const n=i*unit,x=X(n),major=n%step===0
   html+=line(x,T,x,B,n===0?'#516c7d':major?'#bccdd9':'#e3ebf1',n===0?1.7:major?1:.65)
   if(major&&(!full||abs(n)<(small?65:79)))html+=text(x,B+21,n===0?'0':(n<0?'−':'+')+abs(n),12,n===0?750:500)
 }
 if(full)for(const i of [-1,1])html+=text(X(i*span),B+21,signed(i*lock),12,650)
 html+=line(L,B,R,B,'#536f83',1.3)+line(L,T,L,B,'#536f83',1.3)
 html+=text((L+R)/2,h-12,'Current steering angle (°)',small?13:15,620,'#233f51')
 if(small)html+=text(7,14,'°/s',12,700,'#233f51','start')
 else html+=text(0,0,'Steering rate (°/s)',15,620,'#233f51','middle','transform="translate(22 '+(T+B)/2+') rotate(-90)"')
 html+='<g clip-path="url(#bounds)">'
 function curve(d,i,prior){
   const side=sign*(i?-1:1),a=d[i].rows
   const path='M'+X(0)+' '+Y(a[0][1])+a.map(([u,v])=>' L'+X(u*side).toFixed(2)+' '+Y(v).toFixed(2)).join('')+' L'+X(lock*side)+' '+Y(a[a.length-1][1])
   return '<path d="'+path+'" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="'+(prior?'#6f8595':colours[i])+'" '+(prior?'stroke-width="2.2" stroke-dasharray="6 6"':'stroke-width="'+(small?2.6:3.5)+'"')+'/>'
 }
 if(old)for(let i=0;i<2;i++)html+=curve(legacy,i,true)
 for(let i=0;i<2;i++){
   html+=curve(current,i,false)
   if(target)for(const [u,v] of sketch[i])html+=dot(X(u*sign*(i?-1:1)),Y(v),small?3:4,colours[i],'white')
 }
 html+='</g><g id="cross"></g>'
 plot.innerHTML=html
 select(value)
}
plot.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'&&!e.buttons)return
 const u=2*(e.clientX-plot.getBoundingClientRect().left-L)/(R-L)-1
 select(Math.round(10*span*u)/10)
})
plot.addEventListener('pointerdown',e=>{
 plot.focus({preventScroll:true})
 const u=2*(e.clientX-plot.getBoundingClientRect().left-L)/(R-L)-1
 select(Math.round(10*span*u)/10)
})
plot.addEventListener('keydown',e=>{
 const step=e.shiftKey?1:.1
 const next={ArrowLeft:value-step,ArrowRight:value+step,Home:0,End:span}[e.key]
 if(next!==undefined){e.preventDefault();select(Math.round(next*10)/10)}
})
$('old').onchange=$('target').onchange=draw
$('flip').onclick=()=>{sign*=-1;value*=-1;draw()}
for(const b of document.querySelectorAll('[data-span]'))b.onclick=()=>{span=Number(b.dataset.span)||lock;draw()}
new ResizeObserver(draw).observe(plot)
draw()
</script>
</body></html>`
writeFileSync(new URL('../verification/steering-preview.html',import.meta.url),html)
