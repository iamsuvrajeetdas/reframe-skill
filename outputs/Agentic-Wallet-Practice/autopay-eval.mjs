// Disposable test credits only. No real user, camera, partner, microphone or credentials.
import {startWeb} from './web.mjs'
import {checkMerchantCredit} from './merchant-check.mjs'
import {chromium} from 'playwright'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import {isDeepStrictEqual} from 'node:util'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import QRCode from 'qrcode'
const dir=mkdtempSync(join(tmpdir(),'wallet-auto-')),file=join(dir,'test.sqlite')
const start=Date.now(),trace=[],calls=[],limits={passThreshold:1,allowedBlockers:0,maxStepMs:9000,maxRunMs:60000,costINR:0,externalCalls:0}
let browser,db,server,external=0,errors=0,cdp
const total=19,count=path=>calls.filter(x=>x===path).length
async function step(tool,inputs,expected,fn){
 const before=calls.length,heap=async()=>(await cdp.send('Runtime.getHeapUsage')).usedSize
 const memory=await heap(),t=performance.now()
 let actual
 try{actual=await fn()}catch(e){actual={error:e.name}}
 const latencyMs=+(performance.now()-t).toFixed(2)
 const ok=isDeepStrictEqual(actual,expected)&&latencyMs<=limits.maxStepMs&&!errors&&!external
 trace.push({tool,inputs,expected,actual,severity:'blocker',calls:calls.slice(before),latencyMs,
  heapBytes:{before:memory,after:await heap()},costINR:0,external,verifier:ok?'pass':'fail'})
 if(!ok)throw Error('Stopped')
}
try{
 server=startWeb({file,port:0});await once(server,'listening')
 const origin='http://localhost:'+server.address().port
 db=new DatabaseSync(file,{readOnly:true})
 browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
 const c=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})
 await c.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==origin){external++;return r.abort()}
  if(r.request().method()==='POST')calls.push(/^\/(auth|api)\/[a-z-]+$/.test(u.pathname)?u.pathname:'other')
  return r.continue()
 })
 await c.routeWebSocket('**/*',s=>{external++;s.close()})
 const p=await c.newPage();p.setDefaultTimeout(7100);p.on('pageerror',()=>errors++)
 cdp=await c.newCDPSession(p);await cdp.send('WebAuthn.enable')
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',
  hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 const el=id=>p.locator('#'+id),click=id=>el(id).click(),ok=()=>click('action')
 const wait=(id,text)=>el(id).filter({hasText:text}).waitFor()
 const scan=async text=>el('file').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:await QRCode.toBuffer(text,{width:410})})
 const cafe='buddy-demo://merchant/cafe?paise=8500',auto='buddy-demo://merchant/auto-01'
 const result=()=>{const a=db.prepare('SELECT bank,balance FROM sessions').get()
  return [a.bank,a.balance,db.prepare('SELECT COUNT(*) n FROM auto_debits').get().n,count('/api/auto-confirm')]}
 const begin=[50000,50000,0,0],first=[50000,41500,1,1],finish=[50000,36700,2,2]
 async function authorize(merchant,rupees){
  await click('autopay');await el('autoMerchant').selectOption(merchant)
  await el('autoLimit').fill(String(rupees));await ok()
  await wait('action','Authorize');await ok();await wait('title','Auto-pay enabled');await ok()
 }
 const post=(path,body)=>p.evaluate(async([path,body])=>{
  const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const x=await res.json();return res.ok&&x.ok===true
 },[path,body])
 await step('Default is manual',{passkey:'virtual'},begin,async()=>{
  await p.goto(origin);await wait('unlock','Create');await click('unlock');await wait('balance','₹500')
  await click('labTab');await el('voice').uncheck();await click('walletTab')
  await scan(cafe);await wait('action','Send ₹85');await click('close');return result()
 })
 await step('Fake authorization blocked',{assertion:'absent'},[false,begin],async()=>
  [await post('/api/autopay-enable',{merchant:'cafe',limit:20000}),result()])
 await step('Authorize a five-minute merchant allowance',{merchant:'cafe',amount:10000},[1,begin],async()=>{
  await authorize('cafe',100);await wait('autopay','Station Café');return [count('/api/autopay-enable')-1,result()]
 })
 await step('Personal UPI remains read-only',{label:'lookalike'},begin,async()=>{
  await scan('upi://pay?pa=demo-user@paytm&pn=Station%20Cafe&am=85&cu=INR')
  await wait('title','UPI QR detected');await click('close');return result()
 })
 await step('Wrong merchant needs passkey',{merchant:'auto-01',amount:3500},begin,async()=>{
  await scan(auto);await wait('title','Ramesh Auto');await el('amount').fill('35');await ok()
  await wait('action','Send ₹35');await click('close');return result()
 })
 await step('Hiding the wallet cancels a countdown',{visibility:'hidden'},begin,async()=>{
  await scan(cafe);await wait('action','Cancel payment')
  await p.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true})
   document.dispatchEvent(new Event('visibilitychange'))
   delete document.hidden
  })
  await el('sheet').waitFor({state:'hidden'});return result()
 })
 const voice=async v=>{await click('labTab');await el('voice').setChecked(v);await click('walletTab')}
 async function simulate(mode){
  await p.evaluate(mode=>{
   window.mode=mode
   if(window.restoreVoices)return
   const names=['speechSynthesis','SpeechRecognition','SpeechSynthesisUtterance']
   const orig=names.map(k=>Object.getOwnPropertyDescriptor(window,k))
   Object.defineProperty(window,names[2],{configurable:true,value:class {constructor(text){this.text=text}}})
   Object.defineProperty(window,names[0],{configurable:true,value:{
    getVoices:()=>[{lang:'en-IN',localService:true}],cancel(){},
    speak(u){queueMicrotask(()=>window.mode==='noAudio'?u.onerror():u.onend())}
   }})
   Object.defineProperty(window,names[1],{configurable:true,value:class {
    processLocally=false
    static async available(){return window.mode==='noMic'?'unavailable':'available'}
    start(){queueMicrotask(()=>{this.onstart?.();if(window.mode==='speech')this.onspeechstart?.()})}
    abort(){}
   }})
   window.restoreVoices=()=>{names.forEach((k,i)=>{if(orig[i])Object.defineProperty(window,k,orig[i]);else delete window[k]})
    delete window.restoreVoices;delete window.mode}
  },mode)
 }
 await step('Failed readback requires manual review',{audio:false},begin,async()=>{
  await voice(true);await simulate('noAudio');await scan(cafe)
  await wait('back','Review manually');await click('close');return result()
 })
 await step('Speaking during countdown cancels immediately',{voice:'speech start'},begin,async()=>{
  await simulate('speech');await scan(cafe);await wait('title','Payment cancelled');await ok();return result()
 })
 await step('If voice cancellation is unavailable stop the countdown',{mic:false},begin,async()=>{
  await simulate('noMic');await scan(cafe);await wait('hint','Voice cancellation unavailable')
  await click('close');await p.evaluate(()=>window.restoreVoices());await voice(false);return result()
 })
 await step('Cancel in countdown',{merchant:'cafe'},begin,async()=>{
  await scan(cafe);await wait('action','Cancel payment');await ok();await wait('title','Payment cancelled');await ok()
  return result()
 })
 await step('Cancelled order stays unpaid after five seconds',{},begin,async()=>{await p.waitForTimeout(5150);return result()})
 await step('Scan once, post after cancellation window',{amount:8500},[true,first,0,8500],async()=>{
  await voice(true);await simulate('listening')
  const t=performance.now();await scan(cafe);await wait('title','Payment complete')
  const reference=db.prepare('SELECT id FROM auto_debits').get().id
  const credit=checkMerchantCredit('cafe',reference,file)
  await ok();await wait('autopay','₹15');await p.evaluate(()=>window.restoreVoices());await voice(false)
  return [performance.now()-t>=5000,result(),count('/auth/approve'),credit.amountPaise]
 })
 await step('Receipt identifies an automatic debit',{merchant:'cafe'},[true,first],async()=>{
  await el('recent').locator('button').first().click();await wait('title','Payment details')
  const resultText=await el('info').innerText();await ok()
  return [resultText.includes('Auto-pay'),result()]
 })
 await step('Repeat needs new manual confirmation',{},first,async()=>{
  await scan(cafe);await wait('title','Recently paid');await click('close');return result()
 })
 await step('Revoke consent',{},first,async()=>{
  await click('autopay');await wait('action','Turn off');await ok();await wait('autopay','Set up');return result()
 })
 await step('Over budget falls back to manual',{limit:5000,amount:5100},first,async()=>{
  await authorize('auto-01',50);await scan(auto);await wait('title','Ramesh Auto')
  await el('amount').fill('51');await ok();await wait('action','Send ₹51');await click('close');return result()
 })
 await step('Variable fare and lost reply',{paise:4800,localQR:true},finish,async()=>{
  await click('labTab');await el('lost').check();await el('localQR').check();await wait('sync','Local QR')
  await click('walletTab');await scan(auto);await wait('title','Ramesh Auto')
  await el('amount').fill('48');await ok();await wait('title','Transfer pending');return result()
 })
 await step('Status lookup only after reconnect',{},[finish,1],async()=>{
  const n=count('/api/status');await ok();await wait('balance','₹367');return [result(),count('/api/status')-n]
 })
 await step('Lock ends permission',{},finish,async()=>{
  await click('lockWallet');await wait('unlock','Unlock');await click('unlock');await wait('balance','₹367')
  await wait('autopay','Set up');return result()
 })
}catch(e){console.error('Auto-pay stopped',trace.at(-1)?.tool,e.name);process.exitCode=1}
finally{
 await browser?.close();db?.close()
 if(server?.listening){server.close();await once(server,'close')}
 rmSync(dir,{recursive:true,force:true})
 const durationMs=Date.now()-start,passed=trace.filter(x=>x.verifier==='pass').length
 const summary={scope:'Local test credits, Chrome virtual passkey, synthetic QR, no bank or physical phone',
  timestamp:new Date(start).toISOString(),passed,total,external,errors,durationMs,limits,costINR:0,
  ok:passed===total&&trace.length===total&&!process.exitCode&&!external&&!errors&&durationMs<=limits.maxRunMs}
 mkdirSync('runs',{recursive:true})
 const path='runs/autopay-'+start+'.json'
 writeFileSync(path,JSON.stringify({...summary,trace},null,2),{mode:0o600,flag:'wx'})
 console.log(JSON.stringify({...summary,path}))
 if(!summary.ok)process.exitCode=1
}
