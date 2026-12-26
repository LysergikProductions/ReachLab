// A shared, mipmapped data tile instead of a set of full-length pictures.
// R = patchy residue, G = longitudinal bands, B = gouges, A = fine scoring.
// Use a private sequence, independent of the simulation and warehouse stock.
import * as T from 'three'

let brush
function brushMap() {
  if (brush) return brush
  const n=512, mask=n-1, pixels=new Uint8ClampedArray(n*n*4).fill(128)
  let seed=7500
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  // Periodic, multi-scale value noise. Stretched cells follow pallet travel.
  function noise(channel,w,h,amount){
    const grid=Float32Array.from({length:w*h},()=>amount*(random()-.5))
    for(let y=0;y<n;y++){
      const v=y*h/n, j=Math.floor(v), f=v-j
      const a=j*w, b=(j+1)%h*w
      for(let x=0;x<n;x++){
        const u=x*w/n, i=Math.floor(u), k=(i+1)%w, r=u-i
        pixels[4*(y*n+x)+channel]+=(1-f)*((1-r)*grid[a+i]+r*grid[a+k])+f*((1-r)*grid[b+i]+r*grid[b+k])
      }
    }
  }
  for(let size=8,level=123;size<=n;size*=2,level*=.78)noise(0,size,size,level)
  for(let size=16,level=134;size<=n;size*=2,level*=.84)noise(1,size,size/8,level)
  for(let i=0;i<5600;++i){
    const x=random()*n, y=random()*n, gouge=i<440, cross=i%19===0
    const length=4+Math.floor((cross?44:gouge?194:92)*random()**2)
    const drift=(random()-.5)*(cross?25:gouge?11:4)
    const amount=gouge?145+random()*85:(random()-.5)*250
    for(let k=0;k<length;k++){
      const t=k/length, a=x+(cross?k:t*drift), b=y+(cross?t*drift:k)
      const f=a-Math.floor(a), strength=amount*4*t*(1-t)
      const row=(Math.floor(b)&mask)*n
      const at=j=>4*(row+((Math.floor(a)+j)&mask))+(gouge?2:3)
      pixels[at(0)]+=strength*(1-f)
      pixels[at(1)]+=strength*f
      if(gouge)pixels[at(-1)]-=strength*.42
    }
  }
  brush=new T.DataTexture(new Uint8Array(pixels.buffer),n,n,T.RGBAFormat)
  brush.wrapS=brush.wrapT=T.RepeatWrapping
  brush.minFilter=T.LinearMipmapLinearFilter
  brush.magFilter=T.LinearFilter
  brush.generateMipmaps=brush.needsUpdate=true
  brush.anisotropy=4
  return brush
}

// One uniform for both tines. Changing cabs or wear stage reuses the same
// shader, buffers and texture. Analysis colours use a different material.
export class ForkSteel extends T.MeshStandardMaterial {
  constructor(){
    super({vertexColors:true,metalness:.32,roughness:.48})
    this.finish=new T.Vector4(1,0,0,0)
  }
  setFinish(f){
    this.finish.set(f.forkFinish==='heavy'?2:f.forkFinish==='light'?0:1,
      f.picker?2:f.dock?1:0, f.forkSerial||0, f.extended?1:0)
    return this
  }
  onBeforeCompile(shader){
    shader.uniforms.forkBrush={value:brushMap()}
    shader.uniforms.forkFinish={value:this.finish}
    shader.vertexShader='attribute vec4 forkWear; varying vec4 vForkWear;\n'+
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvForkWear = forkWear;')
    shader.fragmentShader='uniform sampler2D forkBrush; uniform vec4 forkFinish; varying vec4 vForkWear;\n'+
      shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        float age=forkFinish.x;
        float picker=step(1.5,forkFinish.y);
        float reach=1.0-step(0.5,forkFinish.y);
        float hand=vForkWear.z;
        float polish=vForkWear.w;
        float crown=step(0.7,polish);
        float bevel=step(0.9,polish);
        float x=vForkWear.x;
        float u=vForkWear.y;
        vec2 phase=vec2(0.171,0.382)*hand+vec2(0.29,0.61)*forkFinish.y+vec2(0.531,0.278)*forkFinish.z;
        vec4 marks=texture2D(forkBrush,vForkWear.xy*vec2(3.8,2.17)+phase);
        vec4 soil=texture2D(forkBrush,vForkWear.xy*vec2(1.46,0.76)-phase.yx);
        vec4 flecks=texture2D(forkBrush,vForkWear.xy*vec2(13.24,9.14)+phase.yx);
        float grain=marks.a-0.5;
        float stain=soil.r-0.5;
        float cloud=marks.r-0.5;
        float ridge=soil.g-0.5;
        float gouge=marks.b-0.5;
        float grit=flecks.r-0.5;
        float leg=1.0-smoothstep(-0.16,0.02,u);
        float toe=smoothstep(0.78,1.06,u);
        float centre=1.0-smoothstep(0.025,0.05,abs(x));
        float shoulder=smoothstep(0.043,0.05,abs(x))*crown;
        float heel=1.0-smoothstep(0.02,0.25,abs(u));
        // Long sliding contact breaks through the coating. Outside faces
        // retain more paint, even where the top has polished completely.
        float contact=crown*(0.11+0.16*centre+0.10*shoulder)+0.18*bevel;
        float loss=0.28*age+contact+0.34*u+0.15*toe+0.08*heel
          +0.09*reach-0.115*picker-0.13*leg-0.07*(1.0-crown)
          +0.045*hand+0.07*stain
          +leg*age*(0.052+0.052*hand)-0.07*picker*leg;
        float chips=0.40*cloud+0.47*ridge+0.21*grit+0.20*(marks.g-0.5)
          +0.36*stain+0.14*grain;
        float rubbed=smoothstep(0.69,0.75,loss+chips);
        float score=smoothstep(0.21,0.40,gouge+0.12*grain)*min(1.0,0.55+0.34*age);
        float tip=smoothstep(0.985-0.085*age,1.055-0.08*age,u+0.052*cloud);
        float bare=max(max(rubbed,score),tip*mix(0.45+0.27*age,1.0,crown));
        bare=clamp(bare,0.0,1.0);
        float dust=smoothstep(-0.07,0.36,stain+0.35*cloud+0.24*grit)*(.46+.24*age);
        float scuff=0.45*grain+0.36*gouge+0.18*cloud+0.26*grit;
        vec3 paint=mix(diffuseColor.rgb,vec3(0.31,0.26,0.205),0.32*dust);
        paint*=1.0+scuff+0.31*ridge-0.09*age;
        paint+=vec3(0.04,0.038,0.033)*(dust+max(0.0,grain)*0.6);
        float clean=clamp(tip*crown+0.65*bevel,0.0,1.0);
        float film=clamp((dust+0.24*age-0.13)*(1.0-clean),0.0,1.0);
        vec3 steel=mix(vec3(0.355,0.374,0.393),vec3(0.295,0.226,0.165),film)
          *(0.39+0.61*polish)*(1.0+scuff+0.36*ridge+0.18*(marks.g-0.5));
        if(forkFinish.w>0.5){
          // The sleeve is a separate painted attachment with hazard bands.
          bare=vForkWear.z;
          paint=diffuseColor.rgb;
          film=0.0;
        }
        diffuseColor.rgb=mix(paint,steel,bare);
        roughnessFactor=mix(0.54+0.20*dust-0.18*grain,
          0.59-0.20*polish+0.16*film-0.12*clean-0.16*grain,bare);
        metalnessFactor=mix(0.13,0.65+0.15*polish-0.30*film,bare);
      `).replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        #ifndef USE_ENVMAP
          vec3 eye=normalize(vViewPosition);
          vec3 ray=inverseTransformDirection(reflect(-eye, normal),viewMatrix);
          float sky=smoothstep(-0.08,0.42,ray.y);
          float light=smoothstep(0.54-roughnessFactor,1.0,cos(13.0*ray.x+9.0*ray.z+0.22*grain));
          float rim=pow(1.0-clamp(dot(eye,normal),0.0,1.0),4.0);
          vec3 spec=mix(steel,vec3(1.0),rim);
          reflectedLight.indirectSpecular+=bare*spec*(1.0+0.57*grain-0.45*film)
            *(0.06+0.47*bevel+sky*(0.11+0.27*light));
        #endif
      `)
  }
}
