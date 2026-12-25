import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { CabMonitor, integratedMode, homeEye, neutralGuideY } from '../src/cab.js'
import { createDockDisplay, createReachDisplay, previewWindow } from '../src/reachDisplay.js'
import { Sim } from '../src/physics.js'
import { face } from '../src/inertia.js'
import { truck, TPS, setPhysicsRate } from '../src/spec.js'
import { mastExtension } from '../src/mast.js'

function screenTest(run) {
  const old = globalThis.document, noop = () => {}
  const button = { classList: { toggle: noop }, setAttribute(k,v){ this[k] = v } }
  const paint = new Proxy({}, {get: () => noop})
  globalThis.document = {
    createElement: () => ({getContext: () => paint}),
    getElementById: () => button,
  }
  try {
    const parent = new Group()
    const display = createReachDisplay(parent)
    const dockDisplay = createDockDisplay(parent)
    dockDisplay.root.position.set(-.223,1.792,-.562)
    dockDisplay.root.rotation.set(-.024,.664,0,'YXZ')
    const cam = new PerspectiveCamera(77, 16/9, .026, 95)
    cam.position.copy(homeEye())
    cam.lookAt(display.screen.getWorldPosition(new Vector3()))
    cam.updateMatrixWorld()
    const ren = {
      shadowMap: { autoUpdate: true }, target: null, passes: 0,
      setRenderTarget(target) { this.target = target },
      getRenderTarget() { return this.target },
      render() {
        this.passes++
        assert.equal(this.target, monitor.target)
        assert.ok(!monitor.rig.visible && !monitor.inset.visible, 'receiver hidden during its own camera pass')
      },
    }
    const view = { cam, mode: 'Cab', detail: -1, w: 1600, h: 900, ren, truck: {g:parent,deck:{display,dockDisplay}} }
    const monitor = new CabMonitor(view)
    run({view, monitor, button, ren, display})
  } finally {
    if (old) globalThis.document = old
    else delete globalThis.document
  }
}

test('5500 • boarding removes both receivers and skips video without changing other trucks’ settings', () => screenTest(
  ({view, monitor:m, button, ren}) => {
    const picker = new Sim({truck:'5500',mass:0})
    for (const truck of ['7500','4250']) {
      const s = new Sim({truck,mass:0,height:.17})
      const screen = (s.dock ? view.truck.deck.dockDisplay : view.truck.deck.display).screen
      for (const separate of [false,true]) for (const size of [0,1,2]) {
        view.current = s
        view.separateForkMonitor = separate
        m.size = size
        m.place(s)
        if (!separate) {
          m.cycle()
          m.place(s)
          assert.equal(m.mode,'full')
        }
        view.current = picker
        for (const mode of ['Cab','Orbit','Overhead','Blades']) {
          view.mode = mode
          m.draw(picker)
          m.cycle()
          assert.equal(button['aria-disabled'],'true')
          assert.equal(button['aria-pressed'],'false')
          assert.equal(m.canOperate(),false)
          assert.equal(m.hit(0,0),false)
          assert.equal(m.size,0)
          assert.equal(m.separateSize,size)
          for (const receiver of [m.rig,m.inset]) {
            assert.equal(receiver.visible,false)
            assert.equal(receiver.parent,null)
          }
          assert.equal(view.truck.deck.videoFillsScreen,false)
          assert.equal(view.truck.deck.preview,false)
          assert.equal(ren.passes,0)
        }
        view.current = s
        view.mode = 'Cab'
        m.place(s)
        assert.equal(m.mode,separate ? 'separate' : 'preview')
        assert.equal(m.separateSize,size)
        assert.equal(m.rig.parent,view.truck.g)
        assert.equal(m.rig.visible,separate && !!size)
        assert.equal(m.inset.visible,!separate)
        if (!separate) assert.equal(m.inset.parent,screen)
      }
    }
  },
))

test('7500 • the speed limit acts on actual travel in either direction, before rounding', () => {
  const s = new Sim({truck:'7500', mass:0, height:.2})
  for (const limit of [1, 1.5, 2, 3, 4.5, 6]) for (const dir of [-1,1]) {
    s.speed = dir * 4
    s.groundSpeed = (limit - .001) / 3.6
    assert.equal(integratedMode(s,limit), 'preview')
    assert.equal(integratedMode(s,limit,true), 'full')
    s.groundSpeed = limit / 3.6
    assert.equal(integratedMode(s,limit,true), 'data')
    s.groundSpeed = 12.9 / 3.6
    assert.equal(integratedMode(s,limit), 'data')
  }
})

test('7500 • real hydraulic changeover forces video from first rail motion until the rails settle', () => {
  const prev = TPS
  try {
    for (const hz of [60,120,240]) {
      setPhysicsRate(hz)
      const s = new Sim({truck:'7500', mass:0, height:truck.free - .04})
      const phases = []
      let up = false, down = false
      for (const lift of [1,-1]) for (let step=0; step<2*hz; step++) {
        s.step({lift})
        const mode = integratedMode(s)
        if (phases.at(-1) !== mode) phases.push(mode)
        assert.equal(mode,mastExtension(s)>0 ? 'forced':'preview')
        if (s.transferring && s.stageProgress>0 && s.stageProgress<1) {
          assert.ok(Math.abs(s.h-s.slack-truck.free) < 1e-8)
          assert.equal(mode,'forced')
          if (lift>0) up = true
          else down = true
        }
        if (lift>0 ? s.h>truck.free+.045 : s.h<truck.free-.045) break
      }
      assert.ok(up && down)
      assert.deepEqual(phases,['preview','forced','preview'])
    }
  } finally { setPhysicsRate(prev) }
})

test('7500 • live glass, reticle and tap area follow the camera, manual expansion clears after travel', () => screenTest(
  ({view, monitor:m, button, ren, display}) => {
    const s = new Sim({truck:'7500',mass:0,height:.17,tilt:0})
    const frame = (mode, n) => {
      m.draw(s)
      assert.equal(button['data-mode'],mode)
      assert.equal(view.truck.deck.preview,mode==='preview')
      assert.equal(ren.passes,n)
      assert.equal(ren.target,null)
      assert.equal(ren.shadowMap.autoUpdate,true)
      assert.equal(m.rig.visible,false)
    }
    const tap = (x,y) => {
      const p = display.screen.localToWorld(new Vector3(x,y,.00024)).project(view.cam)
      return m.hit((p.x+1)*view.w/2,(1-p.y)*view.h/2)
    }
    view.showForkZero = true
    frame('preview',1)
    assert.equal(m.inset.material.map, m.target.texture)
    assert.ok(previewWindow.w*previewWindow.h<display.lcd.image.width*display.lcd.image.height/4)
    assert.equal(tap(.25,.25),true)
    assert.equal(tap(-.25,.25),false)
    assert.equal(tap(.25,-.25),false)
    assert.equal(m.marks[2].visible,true)
    m.cycle(true)
    frame('full',2)
    assert.equal(tap(-.25,-.25),true)
    assert.equal(m.inset.scale.x,1)
    assert.equal(m.inset.scale.y,1)
    assert.equal(m.cam.aspect,display.screen.scale.x/display.screen.scale.y)
    assert.ok(Math.abs(m.marks[0].position.y * 2 - neutralGuideY(m.cam,s.flex.length))<1e-10)
    s.groundSpeed = 3/3.6
    frame('data',2)
    assert.equal(tap(.25,.25),false)
    m.cycle()
    frame('data',2)
    s.groundSpeed = .1
    frame('preview',3)
    view.mode='Orbit'
    view.detail=7
    assert.equal(tap(.25,.25),true)
    m.cycle()
    frame('full',4)
    m.cycle(true)
    frame('preview',5)
    assert.equal(m.cam.aspect,16/9)
  },
))

test('7500 • forced mode overrides speed, exits cleanly, respects power and coexists with separate hardware', () => screenTest(
  ({view,monitor:m,ren}) => {
    const s = new Sim({truck:'7500',mass:0,height:truck.free})
    s.h=truck.free
    s.slack=0
    s.stageProgress=0
    m.draw(s)
    m.cycle()
    m.draw(s)
    assert.equal(m.mode,'full')
    s.stageProgress=.1
    s.groundSpeed=3
    m.draw(s)
    assert.equal(m.mode,'forced')
    assert.equal(m.interactive(),false)
    m.cycle()
    m.draw(s)
    assert.equal(m.mode,'forced')
    s.operatorInput={powerLoss:true}
    m.draw(s)
    assert.equal(m.mode,'off')
    assert.equal(m.inset.visible,false)
    assert.equal(ren.passes,4)
    s.operatorInput={}
    m.draw(s)
    assert.equal(m.mode,'forced')
    s.stageProgress=0
    m.draw(s)
    assert.equal(m.mode,'data')
    s.groundSpeed=0
    m.draw(s)
    assert.equal(m.mode,'preview')
    view.separateForkMonitor=true
    m.preferencesChanged()
    s.h=5
    m.draw(s)
    assert.equal(m.mode,'separate')
    assert.equal(m.rig.visible,true)
    assert.equal(m.inset.visible,false)
    assert.equal(view.truck.deck.preview,false)
    for(const size of [2,0,1]) {
      m.cycle()
      m.place(s)
      assert.equal(m.size,size)
      assert.equal(m.rig.visible,!!size)
    }
    view.separateForkMonitor=false
    m.preferencesChanged()
    m.place(s)
    assert.equal(m.mode,'forced')
    m.place(new Sim({truck:'4250',height:1.65,mass:0}))
    assert.equal(m.mode,'forced')
    assert.equal(m.inset.parent,view.truck.deck.dockDisplay.screen)
    assert.equal(m.rig.visible,false)
    m.place(new Sim({truck:'7500',height:1.65,mass:0}))
    assert.equal(m.mode,'preview')
    assert.equal(m.inset.parent,view.truck.deck.display.screen)
  },
))

test('4250 • the display uses actual rail motion at handoff, not the lower free clearance', () => screenTest(
  ({view,monitor:m,ren}) => {
    const s = new Sim({truck:'4250',mass:0,height:1.365})
    const screen = view.truck.deck.dockDisplay.screen
    view.cam.lookAt(screen.getWorldPosition(new Vector3()))
    view.cam.updateMatrixWorld()
    view.mode='Orbit'
    view.detail=9
    assert.ok(s.h > s.spec.free && s.h < s.spec.handoff)
    m.draw(s)
    assert.equal(m.mode,'preview')
    assert.equal(m.inset.parent,screen)
    const p=m.inset.getWorldPosition(new Vector3()).project(view.cam)
    assert.ok(m.hit((1+p.x)*view.w/2,(1-p.y)*view.h/2))
    m.cycle()
    m.draw(s)
    assert.equal(m.mode,'full')
    assert.equal(ren.passes,2)
    for(let i=0;i<TPS && !s.transferring;i++) s.step({lift:1})
    assert.ok(s.transferring && s.stageProgress>0 && s.stageProgress<1)
    assert.ok(Math.abs(s.h-s.slack-s.spec.handoff)<1e-9)
    s.groundSpeed=1.1
    m.draw(s)
    assert.equal(m.mode,'forced')
    assert.equal(m.interactive(),false)
    m.cycle()
    m.draw(s)
    assert.equal(m.mode,'forced')
    for(let i=0;i<TPS && s.stageProgress>0;i++) s.step({lift:-1})
    assert.equal(s.stageProgress,0)
    s.groundSpeed=1.1
    m.draw(s)
    assert.equal(m.mode,'data')
    assert.equal(ren.passes,4)
    view.forkPreviewLimit=4.1
    m.draw(s)
    assert.equal(m.mode,'preview')
    assert.equal(ren.passes,5)
  },
))

test('Mobile preview skips duplicate passes and refreshes immediately when enlarged', () => screenTest(
  ({view, monitor:m, ren}) => {
    const s = new Sim({truck:'7500', mass:0, height:.17})
    view.touch = view.low = true
    let culls = 0
    view.depot = {visibility(camera) {culls++; assert.equal(camera, m.cam)}}
    m.draw(s)
    assert.equal(m.mode,'preview')
    assert.equal(m.target.width,224)
    assert.equal(ren.passes,1)
    view.dirty = false
    m.lastFeed = Infinity
    m.draw(s)
    assert.equal(ren.passes,1)
    assert.ok(view.dirty)
    m.lastFeed = -Infinity
    m.draw(s)
    assert.equal(ren.passes,2)
    m.lastFeed = Infinity
    m.cycle(true)
    m.draw(s)
    assert.equal(m.mode,'full')
    assert.equal(m.target.width,352)
    assert.equal(ren.passes,3)
    assert.equal(culls,3)
  },
))

test('Reticle calibration follows reach and truck changes on both cab displays', () => screenTest(
  ({view, monitor:m}) => {
    for (const separate of [false,true]) for (const truck of ['7500','4250','7500']) {
      const s = new Sim({truck, mass:0, height:.8, tilt:0})
      view.current = s
      view.separateForkMonitor = separate
      view.cam.lookAt((s.dock ? view.truck.deck.dockDisplay : view.truck.deck.display).screen.getWorldPosition(new Vector3()))
      view.cam.updateMatrixWorld()
      m.size = 1
      for (const reach of [0, s.spec.reach]) {
        s.reach = reach
        m.draw(s)
        assert.equal(m.mode,separate ? 'separate' : 'preview')
        const expected = neutralGuideY(m.cam, s.flex.length, s)
        for (const line of [...m.guides, m.zero])
          assert.ok(Math.abs((line.position.y-m.screen.position.y)*2/m.screen.scale.y-expected)<1e-10)
        if (!separate) for (const mark of m.marks)
          assert.ok(Math.abs(mark.position.y*2-expected)<1e-10)
        if (!s.dock) for (const side of [-1,1]) {
          const tip = s.world(face(s).add(new Vector3(side*s.spec.forkOffset,0,-s.flex.length)))
          const line = (separate ? m.guides : m.marks)[side < 0 ? 0 : 1]
          const x = line.position.x - side * (.5-153/512) * line.scale.x
          const projectedX = 2*x / (separate ? m.screen.scale.x : 1)
          assert.ok(Math.abs(projectedX - tip.project(m.cam).x)<1e-10)
        }
      }
    }
  },
))
