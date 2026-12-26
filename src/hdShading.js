// All calculations in linear light. The warehouse is stationary, so integrate
// the two luminous strips of every high bay into a shared irradiance volume.
// One filtered sample also works for forks, stock and the 5500 at any height.
import * as T from 'three'
import {forEachOverhead} from './overhead.js'
import {rackRows,rackRuns} from './spec.js'
import {vans} from './shipment.js'
import {cabinLamps} from './trailerArt.js'

export function warehouseField(){
  const W=201,H=203,D=14
  const result=new Uint8Array(W*H*D)
  const lamps=[]
  // Broad diffuse footprints stay underneath the actual fixtures. Bake
  // them here so camera motion only changes the faint specular sheen.
  const pools=new Float32Array(W*H)
  forEachOverhead(p=>{
    if(p.part==='lens')lamps.push(p)
    if(p.part!=='housing')return
    const a=2*(p.x+18),b=2*(p.z+18)
    for(let z=Math.max(0,b-10);z<=Math.min(H-1,b+10);z++){
      for(let x=Math.max(0,a-12);x<=Math.min(W-1,a+12);x++)
        pools[z*W+x]+=.064*Math.exp(-((x-a)**2/20+(z-b)**2/13))
    }
  })
  const field=new Float32Array(W*H)
  // Account for foreshortening at both the emitter and the receiver. The
  // broad, distant contribution is already present in the diffuse fill.
  for(let y=0;y<D;y++){
    field.fill(0)
    const dy=Math.max(.9,lamps[0].y-y), h2=dy*dy
    for(const p of lamps){
      const a=2*(p.x+18), b=2*(p.z+18)
      const z0=Math.max(0,Math.ceil(b-39)), z1=Math.min(H-1,Math.floor(b+39))
      for(let z=z0;z<=z1;z++){
        const dz=(z-b)*.5, r2=h2+dz*dz
        for(let x=Math.max(0,a-39),end=Math.min(W-1,a+39);x<=end;x++){
          const dx=(x-a)*.5, dist2=r2+dx*dx
          const taper=Math.max(0,1-(dist2-h2)/380)
          field[z*W+x]+=h2*taper/(dist2*dist2)
        }
      }
    }
    const normalizer=1/field[98*W+104]
    for(let z=0;z<H;z++) {
      const nearest=Math.min(...rackRows.map(a=>Math.abs(a-(z*.5-18))))
      for(let x=0;x<W;x++){
        const wx=x*.5-18,i=z*W+x
        const under=y<7.5 && ((wx>=rackRuns[0][0]&&wx<=rackRuns[0][1])||(wx>=rackRuns[1][0]&&wx<=rackRuns[1][1]))
        const occlusion=under ? 1-.68*Math.max(0,Math.min(1,1.8-nearest)) : 1
        const irradiance=field[i]*Math.min(15,normalizer)*(1+pools[i]*(y===0?1:y===1?.25:0))
        result[y*W*H+i]=Math.min(255,Math.round(133*(.34+.72*irradiance)*occlusion))
      }
    }
  }
  const tex=new T.Data3DTexture(result,W,H,D)
  tex.format=T.RedFormat
  tex.unpackAlignment=1
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

// Five fixed bay centres. Only sample the lights in the current box.
// Positions and colour are derived from the same list as the lens meshes.
function vanCode(){
  const f=x=>Number(x).toFixed(5)
  const select=vans.map(({door,centre},i)=>{
    const lamps=cabinLamps.filter(l=>l.door===door)
    const first=lamps[0]
    const light=first ? new T.Color(first.color).multiplyScalar(first.power).toArray().map(f).join(','):'0.'
    const offset=first?f(first.x):'0.',step=first?f(lamps[1].x-first.x):'0.'
    return `if(abs(P.z-${f(centre)})<1.395){
      bayId=${i}; midZ=${f(centre)}; tubeCount=${lamps.length}; 
      source=vec3(${light}); firstX=${offset}; spacing=${step};
    }`
  }).join('\n')
  return `
  int bayId=-1, tubeCount=0;
  float firstX=0.,spacing=0.,midZ=0.;
  vec3 source=vec3(0.);
  ${select}
  if(bayId>=0){
    vec2 bed=rlBed[bayId];
    vec3 localP=vec3(P.x,P.y-bed.x-(P.x+18.)*bed.y,P.z-midZ);
    if(localP.y<2.865 && localP.y>-.2 && P.x>-34.09){
      float entry=max(0.,-18.-P.x);
      float inside=smoothstep(-.48,1.1,-18.-P.x);
      float door=1./(1.+.48*entry*entry);
      warehouse=mix(warehouse,vec3(.012+.285*door),inside);
      float pool=0.;
      for(int j=0;j<tubeCount;j++){
        vec3 pos=vec3(firstX+float(j)*spacing,2.78,0.);
        pool+=rlFixture(pos-localP,N,V,gloss);
      }
      spill+=source*pool*inside;
      // Outside the nearest bay's shadow frustum retain each shroud's
      // own position and beam angle, without extra warehouse draws.
      vec3 axis=rlDockDir[bayId];
      vec3 away=P-rlDockSrc[bayId].xyz;
      float d2=max(.02,dot(away,away));
      vec3 toward=away*inversesqrt(d2);
      float beam=smoothstep(.925,.992,dot(axis,toward));
      spill+=vec3(1.,.805,.556)*rlDockSrc[bayId].w*beam*(.035+max(0.,-dot(toward,N)))*28./(2.+d2);
    }
  }`
}

const header=/* glsl */`
uniform highp sampler3D rlField;
uniform float rlExposure;
uniform float rlCeilingSheen;
uniform vec2 rlBed[5];
uniform vec3 rlDockDir[5];
uniform vec4 rlDockSrc[5];
uniform vec4 rlBeacon;
uniform mat3 rlBeaconLocal;
uniform vec3 rlPanel;
uniform vec3 rlCharger[5];
uniform int rlInspect;
float rlFixture(vec3 L,vec3 N,vec3 V,float gloss){
  float d2=max(.025,dot(L,L));
  vec3 dir=L*inversesqrt(d2);
  float side=max(0.,dot(N,dir));
  float lit=smoothstep(-.12,.62,dir.y);
  float highlight=pow(max(0.,dot(reflect(-V,N),dir)),24.)*gloss;
  return (.046+lit*(.24*side+.26*highlight))/(.48+d2);
}
float rlLocal(vec3 delta,float falloff){
  float k=max(0.,1.-dot(delta,delta)*falloff);
  return k*k;
}
// Local coordinates relative to the tube in the recessed 5500 hood.
// Analytic visibility avoids six shadow renders for a short double flash.
float rlAmber(vec3 P,vec3 N){
  vec3 ray=P-rlBeacon.xyz;
  float d2=dot(ray,ray);
  if(d2>=6.25)return 0.;
  float invD=inversesqrt(max(.0025,d2));
  float incidence=max(0.,-dot(ray,N)*invD);
  vec3 q=rlBeaconLocal*ray;
  // The mast and opaque carriage shield the cab on the forks side.
  // Project each ray onto the near face of the frame, leaving both
  // lateral windows and the open tractor side free to light the aisle.
  float across=abs(q.x)*.145/max(.145,-q.z);
  float mast=smoothstep(.11,.145,-q.z)*(1.-smoothstep(.445,.50,across));
  // Ray height where it leaves the rectangular hood, or at the
  // receiver for points directly on the cover. Top is 34 mm below
  // the tube. The rounded edge softens the cut-off over the lip.
  float reach=max(1.,max(abs(q.x)/.38,max(q.z/.65,-q.z/.114)));
  float hood=smoothstep(.034,.046,-q.y/reach);
  float lens=1.-smoothstep(.58,.98,abs(q.y)*invD);
  float range=1.-.16*d2;
  return (1.-mast)*(1.-hood)*incidence*lens*range*range/(1.+12.*d2);
}
`

// These additions run inside the standard material pass, before output
// conversion. Keep projected spotlights separate from the skylight term.
function decorate(){
  return /* glsl */`
  if(rlInspect==0){
    vec3 P=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 N=normal*mat3(viewMatrix);
    vec3 V=normalize(vViewPosition)*mat3(viewMatrix);
    float gloss=1.-material.roughness;
    float baked=texture(rlField,vec3((P.xz+vec2(18.25))/vec2(100.5,101.5),(P.y+.5)/14.)).r*1.917;
    vec3 warehouse=vec3(baked);
    vec3 spill=vec3(0.);
    if(P.x< -17.50){
      ${vanCode()}
    }
    // Red and green bay signals, the charger bank and the live displays
    // have a very small radius compared with the actual work beams.
    if(P.x< -16.58 && P.x> -17.95 && P.y>1.65 && P.y<3.18){
      float bay=round((P.z+2.)/7.);
      bool openBay=bay==1.||bay==4.||bay==6.||bay==8.||bay==10.;
      vec3 delta=vec3(P.x+17.06,P.y-(openBay?2.29:2.52),abs(P.z+2.-7.*bay)-1.74);
      if(bay>=0. && bay<11.)spill+=(openBay?vec3(.013,.34,.114):vec3(.55,.018,.008))*rlLocal(delta,6.5);
    }
    if(abs(P.x-7.6)<1.9 && abs(P.z-20.)<6.45){
      int idx=int(clamp(round((25.-P.z)*.4),0.,4.));
      float dz=P.z-25.+float(idx)*2.5;
      spill+=rlCharger[idx]*rlLocal(vec3(P.x-7.44,P.y-1.64,dz+.48),8.);
      spill+=vec3(.27,.267,.221)*rlLocal(vec3(P.x-7.6,P.y-4.74,dz*.66),.54);
    }
    if(rlBeacon.w>0.)spill+=vec3(1.5,.45,.018)*rlAmber(P,N)*rlBeacon.w;
    spill+=vec3(.048,.15,.165)*rlLocal(P-rlPanel,10.);
    vec3 reflected=vec3(0.);
    // Intersect the reflection vector with the actual 7 × 6 m ceiling grid.
    // Broaden the fixture image with distance and the surface's roughness.
    // This is a specular approximation, with no second full scene render.
    // One pixel on a curved grip can span metres of ceiling. Measure the
    // reflected pixel before branching (derivatives need the full quad).
    // Retain smooth highlights, fade out unresolved images of the strips.
    vec3 ray=reflect(-V,N);
    vec2 hit=P.xz+ray.xz*(10.743-P.y)/max(.018,ray.y);
    vec2 footprint=fwidth(hit);
    if(gloss>.27 && P.y<10.70 && P.x> -18.){
      if(ray.y>.018){
        vec2 cell=clamp(round((hit+vec2(15.,16.))/vec2(7.,6.)),vec2(0.),vec2(13.,16.));
        vec2 offset=abs(hit-(cell*vec2(7.,6.)-vec2(15.,16.)));
        float blur=material.roughness*material.roughness;
        vec2 dist=max(vec2(0.),offset-vec2(1.23,.125));
        vec2 blurXY=vec2(.2,.09)+blur*vec2(3.1,2.1)/max(.42,ray.y);
        vec2 span=footprint/(blurXY+vec2(1.23,.125));
        float visibility=1.-smoothstep(.35,1.25,max(span.x,span.y));
        vec2 d=dist*inversesqrt(blurXY*blurXY+.16*footprint*footprint);
        float lobe=visibility*exp(-dot(d,d));
        float scatter=mix(.72,1.,diffuseColor.r);
        float grazing=pow(1.-clamp(dot(N,V),0.,1.),3.);
        reflected=vec3(1.,.986,.934)*gloss*gloss*lobe*(.155+.56*grazing+.24*metalnessFactor)*scatter*min(1.,baked)*rlCeilingSheen;
      }
    }
    vec3 artificial=rlProjected;
    vec3 base=max(vec3(0.),totalDiffuse+totalSpecular-artificial);
    outgoingLight=base*warehouse+artificial+reflected+diffuseColor.rgb*spill+totalEmissiveRadiance;
    // Restrained adaptation and a smooth highlight shoulder. Preserve
    // coloured beam cores and differences between wood, paint and metal.
    outgoingLight*=rlExposure;
    // Compress very bright blue highlights together, before the display
    // clips the blue channel. Only the actual, shadowed light contributes.
    float bluePeak=max(0.,artificial.b-1.38*max(artificial.r,artificial.g));
    outgoingLight.rg/=1.+vec2(.85,.50)*bluePeak;
    vec3 over=max(vec3(0.),outgoingLight-.68);
    outgoingLight=min(outgoingLight,vec3(.68))+over/(1.+over*3.125);
  }`
}

export function applyShading(v,uniforms){
  const renderer=v.ren, original=renderer.renderBufferDirect
  const modified=new Map(), lighting=decorate()
  // Keep Three's full PCFSoft filter. A two-by-two lookup shows individual
  // depth texels on the console at normal operator viewing distance.
  const start=T.ShaderChunk.lights_fragment_begin
    .replace('#if ( NUM_DIR_LIGHTS > 0 )', 'vec3 rlProjected=reflectedLight.directDiffuse+reflectedLight.directSpecular;\n#if ( NUM_DIR_LIGHTS > 0 )')
  const spot='getSpotLightInfo( spotLight, geometryPosition, directLight );'
  const last=start.indexOf('vec3 rlProjected=')
  const end=start.lastIndexOf('\n\t}',last)
  if(end<start.indexOf(spot)||!start.includes(spot))throw Error('Unrecognized spotlight shader')
  // Skip the BRDF and shadow taps for fragments outside each cone.
  // Limit point-source glare against the inside of the mast, just a
  // few centimetres from the work LEDs. Far-field decay stays 1/r².
  const lights=(start.slice(0,end)+'\n }'+start.slice(end)).replace(spot,spot+`
    if(directLight.visible) {
      if(spotLight.color.b>spotLight.color.r && spotLight.color.r>.5*spotLight.color.b){
        float nearD=distance(spotLight.position,geometryPosition);
        float stop=1.5/(1.+nearD*nearD*.15);
        directLight.color=mix(min(directLight.color,vec3(stop)),directLight.color,smoothstep(.59,1.85,nearD));
      }
  `)
  // Hook material creation lazily. New spill boxes, fork fragments and
  // parked units can appear after the first frame. Avoid a scene walk.
  function patch(mat){
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey
    // Three reuses its last uniform table on a cache hit. Reattach the
    // live values even when returning to an already compiled HD variant.
    const table=renderer.properties.get(mat).uniforms
    const slab=v.depot?.floor
    const concrete=mat===(slab?.userData?.originalMaterial || slab?.material)
    const surface={rlCeilingSheen:{value:concrete?.34:1}}
    if(table)Object.assign(table,uniforms,surface)
    const signature=mat.customProgramCacheKey()
    const dispose=()=>restore(mat)
    modified.set(mat,{compile,key,dispose})
    mat.addEventListener('dispose',dispose)
    mat.customProgramCacheKey=()=>signature+'|reachlab-hd5'
    mat.onBeforeCompile=function(shader,ren){
      compile.call(this,shader,ren)
      Object.assign(shader.uniforms,uniforms,surface)
      shader.fragmentShader=header+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',lights)
        .replace('#include <opaque_fragment>',lighting+'\n#include <opaque_fragment>')
    }
    mat.needsUpdate=true
  }
  function restore(mat){
    const old=modified.get(mat)
    if(!old)return
    mat.onBeforeCompile=old.compile
    mat.customProgramCacheKey=old.key
    mat.removeEventListener('dispose',old.dispose)
    modified.delete(mat)
    mat.needsUpdate=true
  }
  // The LCD's tiny strokes are easily lost to repeated mip filtering.
  // Sample a slightly finer level only on the instrument glass, preserving
  // the original 3D perspective, bezel occlusion and live video cutout.
  function patchReadout(mat){
    const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey
    const signature=mat.customProgramCacheKey()
    const dispose=()=>restore(mat)
    modified.set(mat,{compile,key,dispose})
    mat.addEventListener('dispose',dispose)
    mat.customProgramCacheKey=()=>signature+'|reachlab-lcd'
    mat.onBeforeCompile=function(shader,ren){
      compile.call(this,shader,ren)
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
        '#ifdef USE_MAP\n diffuseColor *= texture2D(map,vMapUv,-.6);\n#endif')
    }
    mat.needsUpdate=true
  }
  const prepare=material=>{
    if(modified.has(material))return
    if(material.isMeshStandardMaterial)patch(material)
    else if(material.userData?.instrumentLCD)patchReadout(material)
  }
  renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
    prepare(material)
    return original.call(this,camera,scene,geometry,material,object,group)
  }
  const undo=()=>{
    renderer.renderBufferDirect=original
    for(const mat of modified.keys())restore(mat)
  }
  undo.prepare=prepare
  return undo
}
