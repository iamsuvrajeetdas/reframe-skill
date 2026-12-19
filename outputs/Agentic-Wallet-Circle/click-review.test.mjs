import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewClicks} from './public/click-review.js'

function setup(){
 const action=new EventTarget(),details=new EventTarget(),page=new EventTarget()
 let now=0,pending,done,active=true
 const log=[]
 const cancel=reviewClicks({page,action,details,clock:()=>now,valid:()=>active,
   schedule:(fn,delay)=>pending={fn,due:now+delay},clear:()=>{pending=null},
   explain:fn=>{log.push('details');done=fn},confirm:()=>log.push('confirm'),expired:()=>log.push('expired')})
 return {log,cancel,
   click(detail=1){action.dispatchEvent(Object.assign(new Event('click'),{detail}))},
   press(type='pointerdown'){
     const event=Object.assign(new Event(type),{key:'Enter'})
     Object.defineProperty(event,'target',{value:action})
     page.dispatchEvent(event)
   },
   details(){details.dispatchEvent(new Event('click'))},
   done(){done()},invalidate(){active=false},
   hide(){page.hidden=true;page.dispatchEvent(new Event('visibilitychange'));page.hidden=false},
   tick(ms){now+=ms;if(pending&&pending.due<=now)pending.fn()}
 }
}
test('single release waits 350 ms and submits at most once',()=>{
 const s=setup()
 s.click();s.tick(349);assert.deepEqual(s.log,[])
 s.tick(1);s.click();s.tick(350);assert.deepEqual(s.log,['confirm'])
})
test('second press suppresses first release even while held past the deadline',()=>{
 const s=setup()
 s.click();s.tick(340);s.press();s.tick(300);assert.deepEqual(s.log,[])
 s.click(2);s.click();s.tick(350);s.done();s.tick(350)
 assert.deepEqual(s.log,['details'])
 s.click();s.tick(350);assert.deepEqual(s.log,['details','confirm'])
})
test('keyboard activation and separate details control require a fresh confirmation',()=>{
 const s=setup()
 s.click(0);s.press('keydown');s.click(0);s.done();s.tick(350)
 s.details();s.done();s.tick(350)
 assert.deepEqual(s.log,['details','details'])
 s.click(0);s.tick(350);assert.deepEqual(s.log,['details','details','confirm'])
})
test('double activation without pointer events only reads details',()=>{
 const s=setup()
 s.click();s.tick(180);s.click(2);s.tick(350);s.done();s.tick(350)
 assert.deepEqual(s.log,['details'])
})
test('hide, stop, expired order and throttled timer suppress confirmation',()=>{
 for(const fn of ['hide','cancel','invalidate']){
  const s=setup()
  s.click();s[fn]();s.tick(350);s.click();s.tick(350)
  assert.ok(!s.log.includes('confirm'))
 }
 const s=setup();s.click();s.tick(900);assert.deepEqual(s.log,['expired'])
})
test('late audio completion cannot rearm a cancelled review',()=>{
 const s=setup()
 s.details();s.cancel();s.done();s.click();s.tick(350)
 assert.deepEqual(s.log,['details'])
})
