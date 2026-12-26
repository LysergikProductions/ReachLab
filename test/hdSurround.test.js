import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Texture, Vector3, Vector4 } from 'three'
import { surroundingViews, drawSurroundings, warmShaders } from '../src/hdWarmup.js'

test('Six hidden HD views cover the full sphere from the actual eye, even at a narrow FOV',()=>{
  const c=new PerspectiveCamera(34,2.1,.02,185)
  c.position.set(5,2,12)
  c.rotation.set(.45,-1,.14)
  c.setViewOffset(1800,900,30,20,1500,800)
  c.updateMatrixWorld()
  const projection=c.projectionMatrix.clone(),original=c.matrixWorld.clone()
  const faces=surroundingViews(c)
  assert.equal(faces.length,6)
  assert.ok(faces.every(f=>f.position.equals(c.position) && f.fov>90 && f.aspect===1))
  for(let i=0;i<2000;i++){
    const p=new Vector3().setFromSphericalCoords(5,Math.acos(2*(i+.5)/2000-1),2.39996*i).add(c.position)
    assert.ok(faces.some(f=>{
      const v=p.clone().project(f)
      return Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<=1
    }))
  }
  assert.ok(original.equals(c.matrixWorld))
  assert.ok(projection.equals(c.projectionMatrix))
})
for(const fail of [false,true]){
  test('Hidden HD draws yield, restore the main view and never move the truck'+(fail?' after an interrupted sweep':''),async()=>{
    const cam=new PerspectiveCamera(90,2,.025,180)
    const viewport=new Vector4(0,0,1500,750),rect=new Vector4(0,0,800,400)
    const target={}, views=surroundingViews(cam), statuses=[]
    let area=viewport,scissor=rect,on=false,buffer=target,visible=cam,n=0,drains=0
    const box=a=>a[0].isVector4?a[0]:new Vector4(...a)
    const ren={
      getRenderTarget:()=>buffer,setRenderTarget:t=>{buffer=t},
      getViewport:t=>t.copy(area),setViewport:(...a)=>{area=box(a)},
      getScissor:t=>t.copy(scissor),setScissor:(...a)=>{scissor=box(a)},
      getScissorTest:()=>on,setScissorTest:t=>{on=t},getPixelRatio:()=>1.5,
      getContext:()=>({isContextLost:()=>false}),
      shadowMap:{autoUpdate:true,needsUpdate:true},
      render(scene,view){
        assert.equal(view,views[n++])
        assert.equal(visible,view)
        assert.equal(buffer,null)
        assert.ok(on && area.z*1.5<=96 && area.equals(scissor))
        assert.ok(!ren.shadowMap.needsUpdate && !ren.shadowMap.autoUpdate)
        if(fail && n===3)throw Error('test interruption')
      },
    }
    const v={ren,hd:true,w:1500,h:750,current:{},cam,depot:{visibility:c=>{visible=c}}}
    const run=()=>drawSurroundings(v,views,s=>statuses.push(s),async()=>{drains++})
    if(fail)await assert.rejects(run,/test interruption/)
    else assert.equal(await run(),6)
    assert.equal(n,fail?3:6)
    assert.equal(statuses.length,n)
    assert.match(statuses[1],/Shoulder check · left/)
    assert.equal(drains,fail?2:6)
    assert.equal(visible,cam)
    assert.equal(buffer,target)
    assert.ok(!on && scissor.equals(rect) && area.equals(viewport))
    assert.ok(ren.shadowMap.autoUpdate && ren.shadowMap.needsUpdate)
  })
}

test('HD progress follows the actual floor, finished variants and completed GPU views',async()=>{
  const cam=new PerspectiveCamera(),scene=new Scene(),geometry=new BoxGeometry()
  // A different texture is much larger than the floor in this scene.
  const atlas=new Texture({width:4096,height:4096}),floorMap=new Texture({width:32,height:32})
  for(let i=0;i<7;i++){
    const mesh=new Mesh(geometry,new MeshBasicMaterial({map:[atlas,floorMap][i] || null}))
    mesh.frustumCulled=false
    scene.add(mesh)
  }
  const log=[],uploads=[],progress=[]
  let prepared=0,draws=0
  const noop=()=>{}
  const ren={
    initTexture:map=>uploads.push([map,log.at(-1)]),
    extensions:{has:()=>false},compileAsync:noop,compile:noop,
    properties:{get:()=>({currentProgram:{getUniforms:()=>prepared++}})},
    getRenderTarget:()=>null,setRenderTarget:noop,
    getViewport:r=>r.set(0,0,800,600),setViewport:noop,
    getScissor:r=>r.set(0,0,800,600),setScissor:noop,
    getScissorTest:()=>false,setScissorTest:noop,getPixelRatio:()=>1,
    getContext:()=>({fenceSync:()=>null,isContextLost:()=>draws===3}),
    render:()=>draws++,shadowMap:{}
  }
  const v={ren,hd:true,cam,scene,current:{picker:true},lighting:{undo:{prepare:noop}},
    depot:{floor:scene.children[1],visibility:noop}}
  await warmShaders(v,text=>{
    log.push(text)
    if(text.startsWith('Preparing HD materials'))progress.push([text,prepared])
  })
  assert.equal(uploads.length,2)
  assert.equal(uploads[0][0],atlas)
  assert.doesNotMatch(uploads[0][1],/floor texture/)
  assert.equal(uploads[1][0],floorMap)
  assert.match(uploads[1][1],/Warehouse floor texture/)
  assert.deepEqual(progress,[0,6,7].map(n=>['Preparing HD materials · '+n+' of 7 variants',n]))
  assert.equal(draws,3)
  assert.equal(v.hdSweep.views,2)
  assert.equal(log.filter(text=>text.includes(' · view ')).length,3)
})
