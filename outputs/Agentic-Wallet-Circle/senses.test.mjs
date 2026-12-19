import test from 'node:test'
import assert from 'node:assert/strict'
import {parseQR,parseFare,listen,speak,scan} from './public/senses.js'
test('strict QR merchant and amount allowlist',()=>{
  assert.deepEqual(parseQR('buddy-demo://merchant/auto-01'),{merchant:'auto-01',amount:null})
  assert.deepEqual(parseQR('buddy-demo://merchant/cafe?paise=16000'),{merchant:'cafe',amount:16000})
  for(const text of ['upi://pay?pa=someone','buddy-demo://merchant/fake','buddy-demo://merchant/cafe?paise=0','buddy-demo://merchant/cafe?paise=16000&paise=50']) assert.equal(parseQR(text),null)
})
test('English, Hindi and Hinglish corrections and exact decimal paise',()=>{
  for(const text of ['160','₹160','one hundred and sixty rupees','one sixty','एक सौ साठ रुपये','ek sau saath','150 nahi 160','१५० नहीं १६०','180, no, make it 160','one five zero sorry one six zero']) assert.equal(parseFare(text),16000,text)
  assert.equal(parseFare('₹ 120.05'),12005)
  for(const text of ['zero','160 or 150','-10','10.055','pay him','160 no','',null]) assert.equal(parseFare(text),null,text)
})
test('no microphone attempt on a remote-only recognizer',async()=>{
  globalThis.SpeechRecognition = class { start(){ assert.fail() } }
  try { await new Promise((resolve,reject)=>listen('en-IN',reject,resolve)) }
  finally { delete globalThis.SpeechRecognition }
})
test('remote voices are never used',async()=>{
  globalThis.speechSynthesis={getVoices:()=>[{lang:'en-IN',localService:false}],speak:()=>assert.fail()}
  try { assert.equal(await new Promise(resolve=>speak('test','en-IN',resolve)),false) }
  finally { delete globalThis.speechSynthesis }
})
test('camera released if permission resolves after cancellation',async()=>{
  let release, count=0
  globalThis.document={createElement:()=>({getContext:()=>({})})}
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:()=>new Promise(resolve=>{release=resolve})}})
  try {
    const stop=scan({},assert.fail,assert.fail)
    stop()
    release({getTracks:()=>[{stop(){ count++ }}]})
    await Promise.resolve()
    assert.equal(count,1)
  } finally { delete navigator.mediaDevices; delete globalThis.document }
})
test('local speech stops on cancellation and rejects conflicting fare alternatives',async()=>{
  const hear=transcripts=>new Promise(resolve=>{
    globalThis.SpeechRecognition=class{
      processLocally=false
      static async available(){return 'available'}
      start(){
        const alternatives=transcripts.map(transcript=>({transcript}))
        alternatives.isFinal=true
        this.onresult({results:[alternatives]})
      }
    }
    listen('hi-IN',resolve,()=>resolve('clarify'))
  })
  try{
    assert.equal(await hear(['रुक जाओ।']),'cancel')
    assert.equal(await hear(['cancel karo!']),'cancel')
    assert.equal(await hear(['fifteen','fifty']),'clarify')
    assert.equal(await hear(['one sixty','160']),'one sixty')
  }finally{delete globalThis.SpeechRecognition}
})
test('blocker | downloadable speech requires explicit setup and never starts a remote microphone',async()=>{
 const {voicePack}=await import('./public/senses.js')
 let attempts=0,ready=false
 globalThis.SpeechRecognition=class{
  processLocally=false
  static async available(opts){assert.equal(opts.processLocally,true);return ready?'available':'downloadable'}
  static async install(opts){attempts++;assert.deepEqual(opts.langs,['hi-IN']);ready=true;return true}
  start(){assert.fail('microphone must not start during setup')}
 }
 try{
  const msg=await new Promise(resolve=>listen('hi-IN',assert.fail,resolve))
  assert.match(msg,/download|install/i)
  assert.equal(attempts,0)
  assert.equal(await voicePack('hi-IN'),'downloadable')
  assert.equal(await voicePack('hi-IN',{install:'true'}),'downloadable')
  assert.equal(attempts,0)
  assert.equal(await voicePack('hi-IN',{install:true}),'available')
  assert.equal(await voicePack('hi-IN',{install:true}),'available')
  assert.equal(await voicePack('invalid',{install:true}),'unavailable')
  assert.equal(attempts,1)
 }finally{delete globalThis.SpeechRecognition}
})
test('blocker | unsupported on-device recognition never installs a pack',async()=>{
 const {voicePack}=await import('./public/senses.js')
 let attempts=0
 globalThis.SpeechRecognition=class{static async available(){return 'downloadable'} static async install(){attempts++}}
 try{assert.equal(await voicePack('en-IN',{install:true}),'unavailable');assert.equal(attempts,0)}
 finally{delete globalThis.SpeechRecognition}
})
test('major | accept local voices that arrive after a cold browser start',async()=>{
 let ready=false,callback,spoken=0
 globalThis.speechSynthesis={
  getVoices:()=>ready?[{lang:'hi-IN',localService:true}]:[],
  addEventListener(type,cb){if(type==='voiceschanged')callback=cb},
  removeEventListener(){},speak(u){spoken++;u.onend()},cancel(){}
 }
 globalThis.SpeechSynthesisUtterance=class{}
 try{
  const done=new Promise(resolve=>speak('टेस्ट','hi-IN',resolve))
  await new Promise(r=>setTimeout(r,925))
  ready=true;callback()
  assert.equal(await done,true);assert.equal(spoken,1)
 }finally{delete globalThis.SpeechSynthesisUtterance;delete globalThis.speechSynthesis}
})
