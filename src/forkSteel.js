// One tile shared by every truck. The long axis follows the direction of
// pallet entry. Mipmaps average out the fine scratches in distant views.
import * as T from 'three'

let brush
function brushMap() {
  if (brush) return brush
  const width = 256, height = 256
  const pixels = new Uint8ClampedArray(width * height).fill(128)
  // Use a private sequence so generating a finish can't affect the simulation.
  let seed = 7500
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 2000; i++) {
    const x = Math.floor(rand() * width), y = Math.floor(rand() * height)
    const length = 5 + Math.floor(105 * rand() ** 2)
    const fade = (rand() - .5) * (i % 12 ? 100 : 220)
    const drift = (rand() - .5) * 3
    for (let k = 0; k < length; k++) {
      const t = k / length, u = x + t * drift
      const row = ((y + k) % height) * width
      const a = Math.floor(u), f = u - a
      const value = fade * 4 * t * (1 - t)
      pixels[row + (a + width) % width] += value * (1 - f)
      pixels[row + (a + 1 + width) % width] += value * f
    }
  }
  brush = new T.DataTexture(new Uint8Array(pixels.buffer), width, height, T.RedFormat)
  brush.wrapS = brush.wrapT = T.RepeatWrapping
  brush.minFilter = T.LinearMipmapLinearFilter
  brush.magFilter = T.LinearFilter
  brush.generateMipmaps = brush.needsUpdate = true
  return brush
}

// Keep paint on the standard material path. Only exposed steel gets the
// brushed finish, with brighter polished chamfers and darker rolled sides.
export class ForkSteel extends T.MeshStandardMaterial {
  constructor() {
    super({ vertexColors: true, metalness: .32, roughness: .48 })
  }
  onBeforeCompile(shader) {
    shader.uniforms.forkBrush = { value: brushMap() }
    shader.vertexShader = 'attribute vec4 forkWear; varying vec4 vForkWear;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvForkWear = forkWear;')
    shader.fragmentShader = 'uniform sampler2D forkBrush; varying vec4 vForkWear;\n' +
      shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        float bare = vForkWear.z;
        float polish = vForkWear.w;
        float grain = texture2D(forkBrush, vForkWear.xy).r - 0.5;
        vec3 steel = vec3(0.29, 0.362, 0.44) * (0.35 + 0.65 * polish) * (1.0 + 0.7 * grain);
        diffuseColor.rgb = mix(diffuseColor.rgb, steel, bare);
        roughnessFactor = mix(roughnessFactor, 0.51 - 0.22 * polish - 0.14 * grain, bare);
        metalnessFactor = mix(metalnessFactor, 0.76 + 0.12 * polish, bare);
      `).replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        #ifndef USE_ENVMAP
          // A soft warehouse skylight and ceiling strips in reflection space.
          // This needs no scene capture and yields to an environment map.
          vec3 eye = normalize(vViewPosition);
          vec3 ray = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
          float sky = smoothstep(-0.08, 0.42, ray.y);
          float strip = cos(13.0 * ray.x + 9.0 * ray.z + 0.22 * grain);
          float light = smoothstep(0.54 - roughnessFactor, 1.0, strip);
          float rim = pow(1.0 - clamp(dot(eye, normal), 0.0, 1.0), 4.0);
          float edge = smoothstep(0.83, 1.0, polish);
          vec3 spec = mix(steel, vec3(1.0), rim);
          reflectedLight.indirectSpecular += bare * spec * (1.0 + 0.57 * grain)
            * (0.052 + 0.60 * edge + sky * (0.046 + 0.40 * light));
        #endif
      `)
  }
}
