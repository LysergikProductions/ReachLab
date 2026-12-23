import test from 'node:test'
import assert from 'node:assert/strict'
import {touchDevice,TouchHolds} from '../src/touchInput.js'

const phone = {width:390,height:844}
const tablet = {width:1366,height:1024}
const touch = query => ({matches:query !== '(any-pointer: fine)'})
const mouse = query => ({matches:query === '(any-pointer: fine)'})
const nav = (userAgent,platform='',maxTouchPoints=5) => ({userAgent,platform,maxTouchPoints})

test('phones, tablets and desktop-mode iPadOS get touch controls',()=>{
  for(const ua of ['iPhone','iPad','Android 14; wv','Mozilla/5.0 (Linux; Android 11; tablet)'])
    assert.ok(touchDevice(nav(ua),touch,tablet))
  assert.ok(touchDevice(nav('Macintosh','MacIntel'),mouse,tablet))
  assert.ok(touchDevice({userAgentData:{mobile:true}},touch,phone))
  assert.ok(touchDevice(nav(''),touch,phone))
})

test('narrow windows, desktops and touch laptops retain the original UI',()=>{
  for(const ua of ['Windows NT 10.0','X11; CrOS x86_64','X11; Linux x86_64','Macintosh'])
    for (const size of [phone,tablet]) for(const media of [touch,mouse])
      assert.equal(touchDevice(nav(ua),media,size), false)
  assert.equal(touchDevice(nav('Macintosh','MacIntel',0),mouse,phone),false)
  assert.equal(touchDevice(nav(''),mouse,phone),false)
  assert.equal(touchDevice(nav('','',0),touch,phone),false)
  assert.equal(touchDevice(nav('iPhone'),touch,phone,'#desktop'),false)
  assert.ok(touchDevice(nav('Windows NT'),mouse,tablet,'#touch'))
})

function fixture() {
  const active=new Set(),log=[]
  const holds=new TouchHolds((code,on)=>{
    log.push((on?'+':'-')+code)
    if (on) active.add(code)
    else active.delete(code)
  })
  const button={classList:{add(){},remove(){}}}
  return {active,log,holds,press:(id,key)=>holds.press(id,key,button)}
}
test('independent thumbs hold drive, steer and lift until released or cancelled',()=>{
  const {active,log,holds,press}=fixture()
  press(2,'KeyS')
  press(3,'KeyA')
  press(4,'ArrowUp')
  press(5,'KeyS')
  holds.release(2)
  holds.release(2)
  assert.deepEqual([...active],['KeyS','KeyA','ArrowUp'])
  holds.release(3)
  assert.deepEqual([...active],['KeyS','ArrowUp'])
  holds.clear()
  holds.clear()
  assert.deepEqual(log,['+KeyS','+KeyA','+ArrowUp','-KeyA','-ArrowUp','-KeyS'])
})

test('braking cancels the travel contact and does not reapply it on release',()=>{
  for (const key of ['KeyW','KeyS']) {
    const {active,holds,press}=fixture()
    press(1,key)
    press(2,'Space')
    press(3,key)
    assert.deepEqual([...active],['Space'])
    holds.release(2)
    assert.equal(active.size,0)
    holds.release(1)
    press(4,key)
    assert.ok(active.has(key))
  }
})

test('5500 pedal is held independently of travel, braking and a second thumb',()=>{
  const {active,log,holds,press}=fixture()
  press(1,'KeyL')
  press(2,'KeyW')
  press(3,'KeyL')
  holds.release(1)
  assert.deepEqual([...active],['KeyL','KeyW'])
  press(4,'Space')
  assert.deepEqual([...active],['KeyL','Space'])
  holds.release(4)
  press(5,'KeyS')
  holds.release(3)
  assert.deepEqual([...active],['KeyS'])
  press(6,'KeyL')
  holds.clear()
  assert.equal(active.size,0)
  assert.deepEqual(log,['+KeyL','+KeyW','-KeyW','+Space','-Space','+KeyS','-KeyL','+KeyL','-KeyS','-KeyL'])
})
