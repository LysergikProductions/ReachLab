import { MeshStandardMaterial } from 'three'

// Weight plates, barcodes and shipping tickets sit just millimetres off
// the freight. Keep them above the backing even on a 16-bit depth buffer.
// The paper is one shared material per atlas, with the mass or lot encoded
// in each instance's colour. Do not split that batch for the opacity fade.
export const maxLabelRange = 16
export class FreightLabel extends MeshStandardMaterial {
  constructor(options) {
    super({ ...options, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -2 })
    this.batchByColor = true
  }
  onBeforeCompile(shader) {
    // Use one camera-space centre for all four corners, including the
    // separate fork camera. At 90° the fade runs from 6 to 10 metres.
    // Zooming in extends the useful range. Clip before sampling any atlas.
    shader.vertexShader = `
      varying float vPaperAlpha;
      #ifdef USE_LABEL_RANGE_SCALE
        attribute float labelRangeScale;
      #endif
    ` + shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #ifdef USE_INSTANCING
        vec3 paperCentre = (modelViewMatrix * instanceMatrix[3]).xyz;
      #else
        vec3 paperCentre = modelViewMatrix[3].xyz;
      #endif
      float paperRange = clamp(10.0 * projectionMatrix[1][1], 8.0, ${maxLabelRange.toFixed(1)});
      #ifdef USE_LABEL_RANGE_SCALE
        paperRange *= labelRangeScale;
      #endif
      float paperDistance = length(paperCentre);
      if (paperDistance >= paperRange) {
        gl_Position = vec4(2., 0., 0., 1.);
        return;
      }
      vPaperAlpha = 1.0 - smoothstep(.6 * paperRange, paperRange, paperDistance);
      #include <uv_vertex>`,
    )
    shader.fragmentShader = 'varying float vPaperAlpha;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', 'diffuseColor.a *= vPaperAlpha;\n#include <opaque_fragment>',
    )
  }
}
