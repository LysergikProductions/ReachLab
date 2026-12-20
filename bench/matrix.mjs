import {Sim} from '../src/physics.js'
import {setPhysicsRate,physicsRates} from '../src/spec.js'
import {inputsAt} from '../src/testdrive.js'
import {runSample} from '../src/telemetry.js'
const matrix={
  trailer:[{spawn:'trailer',trailerHeight:100,lane:'left',snow:true},t=>t<6?{drive:.35}:{brake:true}],
  dock:[{spawn:'dock',truck:'4250',snow:true,mass:0},t=>t<3?{drive:.65}:{brake:true}],
  water:[{spawn:'open',kind:'ibc',fill:80,mass:860},t=>t<1?{lift:1}:t<3?{drive:.4,steer:.3}:{brake:true}],
  push:[{spawn:'push',height:.22},t=>t<5?{drive:1,fine:true}:{brake:true}],
  turn:[{spawn:'turn',height:5,mass:1900,limits:false},inputsAt],
  rack:[{spawn:'rack',height:1.96,extension:.577},t=>t<1.4?{lift:-1,fine:true}:t<4.5?{extend:-1}:{}],
  oneTip:[{spawn:'pick',testSide:'left',mass:2041,testInsertion:.12},t=>t<1?{lift:1,fine:true}:t<1.8?{}:{lift:-1,fine:true}],
  sideshift:[{spawn:'open',height:.41,shift:.102,mass:1100},t=>t<2?{lift:-1}:t<4?{}:t<6?{lift:1}:{}],
  clamp:[{spawn:'drum',kind:'drum',attachment:'clamp',mass:0},t=>t<1?{drive:.2}:t===1?{grip:true}:t<4?{lift:1}:{}],
}
const rows=[]
for(const hz of physicsRates){
 setPhysicsRate(hz)
 for(const [name,[cfg,input]] of Object.entries(matrix)){
   const s=new Sim(cfg)
   for(let i=0;i<hz*10;i++){
     const u=input(i/hz)
     s.step(u)
     if(!Number.isFinite(s.o.x+s.o.y+s.o.z+s.h+s.speed+s.netKg+s.q.w+s.peak))throw Error('State '+name+' '+hz+' '+i)
     if(i%(hz/20)===0 && runSample(s,u).some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Non-finite telemetry '+name+' '+hz+' '+i)
   }
   rows.push({name,hz,x:s.o.x,z:s.o.z,peak:s.peak,tilt:s.tilt,tip:s.tip,firstLift:s.firstLift,
    h:s.h,netKg:s.netKg,legHits:s.legHitCount,support:s.pickup?.state??null})
 }
}
console.log(JSON.stringify(rows,null,2))
