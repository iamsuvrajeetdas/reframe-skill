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
