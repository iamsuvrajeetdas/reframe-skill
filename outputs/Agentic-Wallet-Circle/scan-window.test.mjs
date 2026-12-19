import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scan} from './public/senses.js'

function camera(t){
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1000})
 let release,stops=0,startCount=0
 const results=[],errors=[]
 const stream={getTracks:()=>[{stop(){stops++}}]}
 const video={readyState:0,play:async()=>{},srcObject:null}
 globalThis.document={createElement:()=>({getContext:()=>({})})}
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:()=>new Promise(r=>release=r)}})
 t.after(()=>{delete navigator.mediaDevices;delete globalThis.document})
 const stop=scan(video,x=>results.push(x),x=>errors.push(x),()=>startCount++)
 return {stop,video,results,errors,tick:ms=>t.mock.timers.tick(ms),
   ready:async()=>{release(stream);await Promise.resolve();await Promise.resolve()},
   get started(){return startCount},get stops(){return stops}}
}

test('major | permission delay does not reduce the 30 second aiming window',async t=>{
 const c=camera(t)
 c.tick(9000)
 assert.equal(c.errors.length,0)
 await c.ready()
 assert.equal(c.started,1)
 c.tick(29999)
 assert.equal(c.errors.length,0)
 assert.ok(c.video.srcObject)
 c.tick(1)
 assert.equal(c.stops,1)
 assert.equal(c.video.srcObject,null)
 assert.match(c.errors[0],/timed out/i)
 c.tick(60000)
 assert.equal(c.errors.length,1)
 assert.equal(c.results.length,0)
})
test('blocker | a closed scan releases the camera and ignores every delayed frame',async t=>{
 const c=camera(t)
 await c.ready()
 c.tick(22000)
 c.stop();c.stop()
 c.tick(30000)
 assert.equal(c.stops,1)
 assert.equal(c.video.srcObject,null)
 assert.deepEqual(c.errors,[])
 assert.deepEqual(c.results,[])
})
test('blocker | camera startup is bounded, permission arriving after timeout is discarded',async t=>{
 const c=camera(t)
 c.tick(14999)
 assert.deepEqual(c.errors,[])
 c.tick(1)
 assert.equal(c.errors.length,1)
 await c.ready()
 assert.equal(c.started,0)
 assert.equal(c.stops,1)
 assert.equal(c.video.srcObject,null)
 assert.deepEqual(c.results,[])
})
test('blocker | refuse oversized uploads before decoding and bound bitmap dimensions',async()=>{
 const {readFile}=await import('./public/senses.js')
 let count=0,released=0
 globalThis.createImageBitmap=async()=>{count++;return {width:12000,height:8000,close(){released++}}}
 try{
  assert.deepEqual(await readFile({size:8388609}),{kind:'oversized'})
  assert.equal(count,0)
  const header=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1])
  assert.deepEqual(await readFile(new Blob([header])),{kind:'oversized'})
  assert.equal(released,1)
 }finally{delete globalThis.createImageBitmap}
})
test('major | camera needs no audio, bounded resolution, and a low frame rate',async()=>{
 let config
 globalThis.document={createElement:()=>({getContext:()=>({})})}
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async opts=>{config=opts;throw Error('no device')}}})
 try{
  await new Promise(resolve=>scan({},assert.fail,resolve))
  assert.equal(config.audio,false)
  assert.ok(config.video.width.max<=960&&config.video.height.max<=960)
  assert.ok(config.video.frameRate.ideal<=5)
 }finally{delete globalThis.document;delete navigator.mediaDevices}
})
