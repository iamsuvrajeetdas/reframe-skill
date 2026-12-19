// No real device, network, adb executable or persistent wallet is used here.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {fileURLToPath} from 'node:url'

const fixture=()=>{
 const host=new EventEmitter(),calls=[],output=[],starts=[]
 const state={list:'FAKE device usb:2-1 transport_id:7',serial:'FAKE',mappings:'',fail:false,bind:true}
 const server=Object.assign(new EventEmitter(),{
  listening:false,
  address:()=>({address:'127.0.0.1',port:4288}),
  close(){this.listening=false;this.emit('close')}
 })
 const startWeb=opts=>{
  starts.push(opts)
  queueMicrotask(()=>{
   if(!state.bind)return server.emit('error',Error('bind failed'))
   server.listening=true
   server.emit('listening')
  })
  return server
 }
 const adb=args=>{
  const command=args.join(' ')
  calls.push(command)
  if(command==='devices -l')return 'List of devices attached\n'+state.list+'\n'
  if(command==='-d get-serialno'||command==='-t 7 get-serialno')return state.serial+'\n'
  if(command==='-t 7 reverse --list')return state.mappings+'\n'
  if(command==='-t 7 reverse --no-rebind tcp:4288 tcp:4288'){
   assert.equal(server.listening,true)
   if(state.fail)throw Error('usb setup rejected')
   state.mappings='UsbFfs tcp:4288 tcp:4288'
   return ''
  }
  if(command==='-t 7 reverse --remove tcp:4288'){
   state.mappings=''
   return ''
  }
  throw Error('Unrecognised command '+command)
 }
 const launch=async args=>{
  const {launchPhoneDemo}=await import('./phone-demo.mjs')
  return launchPhoneDemo(args,{adb,host,startWeb,log:line=>output.push(line)})
 }
 return {launch,host,state,calls,server,starts,output,
  added:()=>calls.filter(c=>c.includes('--no-rebind')).length,
  removed:()=>calls.filter(c=>c.includes('--remove')).length}
}

test('blocker | the default phone instance requests its own database, never touches adb and gives a USB instruction',async()=>{
 const f=fixture()
 const stop=await f.launch([])
 assert.deepEqual(f.starts,[{file:fileURLToPath(new URL('./bpay-phone.sqlite',import.meta.url)),port:4288}])
 assert.match(f.output.join(' '),/localhost:4288/)
 assert.match(f.output.join(' '),/Chrome/i)
 assert.deepEqual(f.calls,[])
 stop()
 assert.equal(f.server.listening,false)
})

test('blocker | no options to expose a network host or substitute the desktop wallet',async()=>{
 const f=fixture()
 for(const args of [['--host'],['--port','4287'],['--usb','--usb'],['--db','other.sqlite']])
  await assert.rejects(f.launch(args),/Usage/)
 assert.equal(f.starts.length,0)
 assert.equal(f.calls.length,0)
})

test('blocker | a missing, unauthorized, ambiguous or non-USB device cannot acquire a mapping',async()=>{
 for(const list of ['','FAKE unauthorized transport_id:7','FAKE offline transport_id:7','FAKE device usb:1',
    'FAKE device transport_id:7\nOTHER device transport_id:8','NETWORK device transport_id:7']){
  const f=fixture()
  f.state.list=list
  await assert.rejects(f.launch(['--usb']),/authori.ed USB/)
  assert.equal(f.starts.length,0)
  assert.equal(f.added(),0)
  assert.equal(f.removed(),0)
 }
})

test('blocker | never replace or remove a pre-existing mapping, including the identical target',async()=>{
 for(const mappings of ['UsbFfs tcp:4288 tcp:4288','tcp:4288 tcp:9999','UsbFfs tcp:5000 tcp:4288']){
  const f=fixture()
  f.state.mappings=mappings
  await assert.rejects(f.launch(['--usb']),/4288.*in use/)
  assert.equal(f.added(),0)
  assert.equal(f.removed(),0)
 }
})
test('blocker | remove only our transport-specific mapping once on shutdown or process signals',async()=>{
 for(const signal of ['SIGINT','SIGTERM','SIGHUP','exit','close']){
  const f=fixture()
  f.state.mappings='UsbFfs tcp:5555 tcp:5555'
  const stop=await f.launch(['--usb'])
  assert.equal(f.added(),1)
  assert.doesNotMatch(f.output.join(' '),/FAKE/)
  if(signal==='close')f.server.close()
  else f.host.emit(signal)
  stop()
  assert.equal(f.removed(),1)
  assert.equal(f.server.listening,false)
  assert.equal(f.calls.includes('-t 7 reverse --remove tcp:4288'),true)
  assert.equal(f.host.listenerCount('exit'),0)
 }
})
test('blocker | leave a changed mapping or replacement device alone on shutdown',async()=>{
 for(const moved of [{mappings:'UsbFfs tcp:4288 tcp:9900'},{serial:'REPLACEMENT'}]){
  const f=fixture()
  const stop=await f.launch(['--usb'])
  Object.assign(f.state,moved)
  stop()
  assert.equal(f.removed(),0)
  assert.equal(f.server.listening,false)
 }
})
test('blocker | bind and adb failures close the phone session without deleting a mapping',async()=>{
 for(const scenario of [{bind:false},{fail:true}]){
  const f=fixture()
  Object.assign(f.state,scenario)
  await assert.rejects(f.launch(['--usb']),/bind failed|usb setup rejected/)
  assert.equal(f.added(),Number(f.state.bind))
  assert.equal(f.removed(),0)
  assert.equal(f.server.listening,false)
  assert.equal(f.host.listenerCount('exit'),0)
 }
})
