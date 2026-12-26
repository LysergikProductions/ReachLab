import {Frustum, Group, Matrix4, Vector4} from 'three'
import {monitorCamera} from './cab.js'

// Leave time for input and paint while Chrome is linking programs. Don't
// rely on the simulation's animation loop, which hasn't started yet.
const yieldToBrowser = () => new Promise(resolve=>setTimeout(resolve, 0))

// Poll without a blocking finish. This keeps the page responsive during
// the initial texture upload and while the first frame is on the GPU.
export async function waitForGPU(ren){
  const gl=ren.getContext()
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(fence){
    gl.flush()
    try {
      while(!gl.isContextLost() && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
        await new Promise(resolve=>setTimeout(resolve,16))
    } finally {gl.deleteSync(fence)}
  }
}

function visibleVariants(v, camera, receiver, textures, seen = new Set()) {
  const clip = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const frustum = new Frustum().setFromProjectionMatrix(clip)
  const meshes = []

  function collect(obj, mat) {
    if (!mat?.visible) return
    // A shared surface can appear on both an ordinary and an instanced
    // mesh. Colour, tangent and morph inputs also affect program selection.
    const g = obj.geometry
    const key = [mat.id, !!obj.isInstancedMesh, !!obj.instanceColor, !!obj.morphTexture,
      !!obj.isBatchedMesh, !!obj.isSkinnedMesh, !!g.attributes.tangent,
      g.attributes.color?.itemSize, g.morphAttributes.position?.length].join('/')
    if (seen.has(key)) return
    seen.add(key)
    // compileAsync doesn't call renderBufferDirect. Install exactly the
    // same program key and uniforms the regular HD draw would install.
    v.lighting.undo.prepare(mat)
    for (const map of [mat.map, mat.bumpMap, mat.normalMap, mat.alphaMap]) {
      if (map && !map.isRenderTargetTexture && map.image) textures.add(map)
    }
    // Keep the original object's geometry and instancing flags, without
    // traversing its descendants or reparenting anything in the live scene.
    const proxy = Object.create(obj)
    proxy.children = []
    proxy.material = mat
    meshes.push(proxy)
  }

  v.scene.traverseVisible(obj=>{
    if (!(obj.isMesh || obj.isSprite || obj.isLine || obj.isPoints)) return
    if (!camera.layers.test(obj.layers) || obj.count===0) return
    if (receiver) {
      for (let p=obj; p; p=p.parent) if (p===receiver) return
    }
    if (obj.frustumCulled && !(obj.isSprite ? frustum.intersectsSprite(obj) : frustum.intersectsObject(obj))) return
    if (Array.isArray(obj.material)) {
      for (const group of obj.geometry.groups) collect(obj, obj.material[group.materialIndex])
    } else collect(obj, obj.material)
  })
  return meshes
}

// Six overlapping square views cover the sphere, including the rafters
// and cab floor. The operator camera, head tracking and simulation never
// move. Use the actual window buffer behind the opaque loading screen so
// Three selects the same output colour space and programs as live play.
export function surroundingViews(cam){
  const base=cam.clone(false)
  base.clearViewOffset()
  base.fov=94
  base.aspect=base.zoom=1
  base.updateProjectionMatrix()
  return [[0,0],[1,0],[2,0],[3,0],[0,1],[0,-1]].map(([yaw,pitch])=>{
    const view=base.clone(false)
    view.rotateY(yaw*Math.PI/2)
    view.rotateX(pitch*Math.PI/2)
    view.updateMatrixWorld()
    return view
  })
}

const viewStages=[
  'Checking the view ahead', 'Shoulder check · left', 'Checking behind you',
  'Shoulder check · right', 'Checking the rafters', 'Looking down at the cab floor'
]
export async function drawSurroundings(v, views, message, drain=waitForGPU){
  const {ren,depot,cam,scene,current}=v
  if(!v.hd || !views.length)return 0
  let completed=0
  const target=ren.getRenderTarget(), auto=ren.shadowMap.autoUpdate
  const viewport=ren.getViewport(new Vector4())
  const scissor=ren.getScissor(new Vector4()), clipped=ren.getScissorTest()
  const ratio=ren.getPixelRatio(), width=v.w, height=v.h
  const size=Math.min(viewport.z,viewport.w,Math.ceil(96/ratio))
  try {
    ren.setRenderTarget(null)
    // Force actual buffer uploads without recalculating the same shadow
    // maps six times. The first normal view rebuilds them after the sweep.
    ren.shadowMap.autoUpdate=false
    ren.shadowMap.needsUpdate=false
    for(const [i,view] of views.entries()){
      if(!v.hd || v.current!==current || ren.getContext().isContextLost())break
      message(viewStages[i]+' · view '+(i+1)+' of '+views.length)
      await yieldToBrowser()
      if(!v.hd || v.current!==current || ren.getContext().isContextLost())break
      depot.visibility(view)
      ren.setViewport(0,0,size,size)
      ren.setScissor(0,0,size,size)
      ren.setScissorTest(true)
      ren.render(scene,view)
      // Yield between directions even when the browser uses software GL.
      await drain(ren)
      // A lost context releases the fence without finishing that draw.
      if(ren.getContext().isContextLost())break
      completed++
    }
  } finally {
    ren.setViewport(viewport)
    ren.setScissor(scissor)
    ren.setScissorTest(clipped)
    ren.setRenderTarget(target)
    ren.shadowMap.autoUpdate=auto
    ren.shadowMap.needsUpdate=true
    depot.visibility(cam)
    // Reapply an actual window resize that happened during startup.
    if(ren.getPixelRatio()!==ratio || v.w!==width || v.h!==height)
      ren.setViewport(0,0,v.w,v.h)
  }
  return completed
}

export async function warmShaders(v, message) {
  const {ren, scene, cam, monitor, current} = v
  v.hdSweep=null
  if (!v.hd || !ren.compileAsync) return
  message('Preparing visible surfaces…')
  await yieldToBrowser()
  // The prepare-only view draw has already updated world matrices.
  const textures = new Set()
  const passes = []
  // The LCD uses a linear output shader while the window outputs sRGB.
  // Prepare the LCD first, leaving the main view's programs selected.
  if (!current.picker && (monitor.inset?.visible || monitor.rig.visible)) {
    monitorCamera(current, monitor.cam, v.followForkTilt)
    const receiver = monitor.inset?.visible ? monitor.inset : monitor.rig
    v.depot.visibility(monitor.cam)
    try {
      passes.push({camera:monitor.cam, target:monitor.target,
        meshes:visibleVariants(v, monitor.cam, receiver, textures)})
    } finally {
      v.depot.visibility(cam)
    }
  }
  const views=surroundingViews(cam)
  const seen=new Set()
  const meshes=visibleVariants(v,cam,null,textures,seen)
  const forward=meshes.length
  try {
    for(const view of views){
      await yieldToBrowser()
      v.depot.visibility(view)
      meshes.push(...visibleVariants(v,view,null,textures,seen))
    }
  } finally {
    v.depot.visibility(cam)
  }
  passes.push({camera:cam,target:null,meshes})

  // In particular, avoid combining the 4096² floor upload and shader
  // linking into one long task. Shared textures only need one upload.
  await yieldToBrowser()
  const floorMap=v.depot.floor?.material?.map
  let loaded = 0, pixels = 0, since = performance.now()
  for (const map of textures) {
    if(map===floorMap){
      message('Loading up VRAM · Warehouse floor texture…')
      await yieldToBrowser()
    }
    ren.initTexture(map)
    loaded++
    pixels += map.image.width * map.image.height
    if (pixels >= 2**21 || performance.now()-since >= 10) {
      message('Loading up VRAM · '+loaded+' of '+textures.size+' textures')
      await yieldToBrowser()
      since = performance.now()
      pixels = 0
    }
  }

  if(loaded){
    message('Loading up VRAM · Finishing texture uploads…')
    // Avoid making a shader query wait synchronously for the large maps.
    await waitForGPU(ren)
  }
  const total = passes.reduce((sum,p)=>sum+p.meshes.length,0)
  const parallel = ren.extensions.has('KHR_parallel_shader_compile')
  const size = parallel ? 32 : 6
  const batch = new Group()
  // Multiple material variants can share one compiled GPU program.
  // Count only batches whose programs and uniforms have been prepared.
  let done=0
  const progress=()=>message('Preparing HD materials · '+done+' of '+total+' variants')
  if(total)progress()
  for (const {camera, target, meshes} of passes) {
    for (let i=0; i<meshes.length; i+=size) {
      await yieldToBrowser()
      if (!v.hd || v.current!==current || ren.getContext().isContextLost()) return
      batch.children = meshes.slice(i,i+size)
      // Collect the real lights, fog and shadow flags from the target
      // scene. Restore the current framebuffer before returning control.
      const prior = ren.getRenderTarget()
      let ready
      try {
        if (target!==prior) ren.setRenderTarget(target)
        if(parallel) ready=ren.compileAsync(batch, camera, scene)
        else {
          ren.compile(batch,camera,scene)
          ready=yieldToBrowser()
        }
      } finally {
        if (target!==prior) ren.setRenderTarget(prior)
      }
      await ready
      if (!v.hd || v.current!==current || ren.getContext().isContextLost()) return
      // Three defers uniform discovery until first use. On non-parallel
      // drivers that lookup can also be the first wait for linking.
      for (const mesh of batch.children) {
        ren.properties.get(mesh.material).currentProgram?.getUniforms()
      }
      done += batch.children.length
      progress()
    }
  }
  await yieldToBrowser()
  if(v.current!==current)return
  const begin=performance.now()
  const completed=await drawSurroundings(v,views,message)
  v.hdSweep={views:completed,additionalMaterials:meshes.length-forward,drawMs:Math.round(performance.now()-begin)}
}
