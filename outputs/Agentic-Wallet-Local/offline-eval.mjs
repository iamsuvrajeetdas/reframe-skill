import {checkMerchantCredit} from './merchant-check.mjs'
// Real browser connectivity transitions in a disposable, already unlocked wallet.
// Strictly synthetic credits. Never reads the owner's account, microphone or camera.
import {chromium} from 'playwright'
import {startWeb} from './web.mjs'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
import sharp from 'sharp'

const root=mkdtempSync(join(tmpdir(),'agentic-offline-'))
const file=join(root,'disposable.sqlite')
const limits={passThreshold:1,allowedBlockers:0,maxStepMs:8000,maxRunMs:60000,externalCalls:0,offlineRequests:0,costINR:0}
const started=Date.now(),calls=[],trace=[]
const expectedSteps=24
let browser,session,server,db,offline=false,offlineRequests=0,externalCalls=0,errors=0
const usage=async()=>session?(await session.send('Runtime.getHeapUsage')).usedSize:null
const count=path=>calls.filter(x=>x===path).length
// Use the ledger as an independent witness. Never log transaction IDs or credentials.
function ledger(){
 const wallets=db.prepare('SELECT balance FROM sessions').all()
 const settled=db.prepare('SELECT merchant,amount FROM events WHERE at IS NOT NULL').all()
 const legs=db.prepare('SELECT account,paise FROM demo_postings ORDER BY paise').all()
 return {
  balance:wallets.length===1?wallets[0].balance:null,receipts:settled.length,legs:legs.length,
  paired:settled.length===1&&settled[0].merchant==='auto-01'&&settled[0].amount===16000&&
   legs.length===2&&legs[0].account==='wallet'&&legs[0].paise===-16000&&
   legs[1].account==='merchant:auto-01'&&legs[1].paise===16000,
  approvals:count('/auth/approve'),submissions:count('/api/confirm')
 }
}
const before={balance:50000,receipts:0,legs:0,paired:false,approvals:0,submissions:0}
const after={balance:34000,receipts:1,legs:2,paired:true,approvals:1,submissions:1}
async function check(tool,input,expected,fn){
 const i=calls.length,h1=await usage(),a=performance.now()
 let actual
 try{actual=await fn()}catch(e){actual={error:e.name}}
 const latencyMs=+(performance.now()-a).toFixed(2),h2=await usage()
 const ok=equal(actual,expected)&&latencyMs<=limits.maxStepMs&&!externalCalls&&!offlineRequests&&!errors
 trace.push({tool,input,expected,actual,severity:'blocker',costINR:0,latencyMs,
  jsHeapBytes:{before:h1,after:h2,delta:h2-h1},localPosts:calls.slice(i),externalCalls,offlineRequests,verifier:ok?'pass':'fail'})
 if(!ok)throw Error('Verifier failed')
}
try{
 server=startWeb({port:0,file})
 await once(server,'listening')
 const origin='http://localhost:'+server.address().port
 db=new DatabaseSync(file,{readOnly:true})
 const png=await sharp(fileURLToPath(new URL('./public/auto.svg',import.meta.url)),{density:180}).png().toBuffer()
 browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 await c.route('**/*',r=>{
  const request=r.request(),url=new URL(request.url())
  if(url.origin!==origin){externalCalls++;return r.abort()}
  if(offline){offlineRequests++;return r.abort()}
  if(request.method()==='POST'){
   const path=url.pathname
   calls.push(/^\/(auth|api)\/[a-z-]+$/.test(path)?path:'[other]')
  }
  return r.continue()
 })
 await c.routeWebSocket('**/*',socket=>{externalCalls++;socket.close()})
 const p=await c.newPage()
 p.setDefaultTimeout(4500)
 p.on('pageerror',()=>errors++)
 session=await c.newCDPSession(p)
 await session.send('WebAuthn.enable')
 await session.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',
  hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 const el=id=>p.locator('#'+id),click=id=>el(id).click(),ok=()=>click('action')
 const wait=(id,text)=>el(id).filter({hasText:text}).waitFor()
 const isOffline=async()=>!(await p.evaluate(()=>navigator.onLine))&&!(await el('offline').isChecked())
 const disconnect=async()=>{
  offline=true
  await c.setOffline(true)
  await wait('sync','Offline')
  return isOffline()
 }
 const connect=async()=>{
  offline=false
  await c.setOffline(false)
  await wait('sync','Online')
 }
 async function ask(text){
   await click('ask')
   await el('query').fill(text)
   await ok()
   await wait('info',/\S/)
   const value=await el('info').innerText()
   await click('close')
   return value
 }
 // Import from the browser module cache and open a new read handle. This verifies
 // that the encrypted IndexedDB record can be read independently of the active UI.
 const journal=()=>p.evaluate(async()=>{
  const {openJournal}=await import('/journal.js')
  const x=await (await openJournal()).read()
  return {draft:x.draft?.merchant==='auto-01'&&x.draft?.amount===16000,
    pending:!!x.pending,balance:x.state.balance,receipts:x.state.receipts.length}
 })
 await check('Unlock fresh wallet',{passkey:'virtual'},before,async()=>{
  await p.goto(origin)
  await wait('unlock','Create')
  await click('unlock')
  await wait('balance','₹500')
  await click('labTab')
  await el('voice').uncheck()
  await click('walletTab')
  await p.waitForLoadState('networkidle')
  return ledger()
 })
 await check('Disconnect unlocked browser',{contextOffline:true,demoToggle:false},true,disconnect)
 await check('Decode known QR offline',{source:'generated PNG from demo auto QR'},[true,true,true],async()=>{
  await el('file').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png})
  await wait('title','Ramesh Auto')
  return [await isOffline(),await el('amount').isVisible(),await el('amount').inputValue()==='']
 })
 await check('Save offline fare',{paise:16000},{draft:true,pending:false,balance:50000,receipts:0},async()=>{
  await el('amount').fill('160')
  await ok()
  await wait('title','Draft saved')
  await ok()
  await wait('notice','Nothing sent')
  return journal()
 })
 await check('No offline prepare, approval or debit',{},[0,before],async()=>[count('/api/prepare'),ledger()])
 await check('Reconnect without approval',{contextOffline:false},[true,0,before],async()=>{
  await connect()
  const button=el('notice').getByRole('button',{name:'Review again'})
  await button.waitFor()
  return [await p.evaluate(()=>navigator.onLine),count('/api/prepare'),ledger()]
 })
 await check('Deliberate fresh review',{paise:16000},[true,true,1,before],async()=>{
  await el('notice').getByRole('button',{name:'Review again'}).click()
  await wait('action','Send ₹160')
  return [await el('title').innerText()==='Ramesh Auto',(await el('info').innerText()).includes('₹160'),count('/api/prepare'),ledger()]
 })
 await check('Send once with passkey',{manualClick:true,virtualPasskey:true},[true,after],async()=>{
  await ok()
  await wait('title','Payment complete')
  const receipt=await el('info').innerText()
  await ok()
  await wait('balance','₹340')
  return [receipt.includes('−₹160')&&receipt.includes('+₹160')&&receipt.includes('Demo credits only'),ledger()]
 })
 await check('Recipient can check own test credit only',{test:true},[true,16000,false,false],()=>{
  const id=db.prepare('SELECT id FROM events WHERE at IS NOT NULL').get().id
  const hit=checkMerchantCredit('auto-01',id,file)
  return [hit.ok,hit.amountPaise,hit.liveSettlement,checkMerchantCredit('cafe',id,file).ok]
 })
 await check('One confirmed merchant debit in health check',{repeatPolls:2},['ok',1,1,0],async()=>{
   const health=async()=>p.evaluate(async()=>(await (await fetch('/api/health',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json()).health)
   const first=await health(),second=await health()
   return [first?.level,first?.completedDebits,second?.completedDebits,first?.pendingLoads]
 })
 await check('Disconnect after payment',{contextOffline:true},[true,{draft:false,pending:false,balance:34000,receipts:1}],async()=>[await disconnect(),await journal()])
 await check('Read disputed receipt offline',{question:'receipt inquiry',paise:16000},[true,true,true],async()=>{
  const result=await ask('Did Ramesh get ₹160?')
  return [result.includes('Ramesh Auto'),result.includes('₹160'),/cannot verify/i.test(result)]
 })
 await check('Read last confirmed balance offline',{question:'balance inquiry'},[true,true,1,after],async()=>{
  const result=await ask('What is my wallet balance?')
  return [await isOffline(),/last confirmed.*₹340/i.test(result),count('/api/prepare'),ledger()]
 })
 // Internet absent, local transport available. Unlike the full disconnect
 // above, allow only the wallet origin, including the loopback passkey route.
 await check('Enable local QR only', {internet:false,loopback:true},[true,true,true],async()=>{
   await connect()
   await click('labTab')
   await p.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{configurable:true,value:false})
    window.dispatchEvent(new Event('offline'))
   })
   await el('localQR').check()
   await wait('sync','Local QR')
   await click('walletTab')
   return [await isOffline(),await el('add').isDisabled(),await el('shop').isDisabled()]
 })
 const reject=path=>p.evaluate(async path=>(await fetch(path,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({merchant:'link',amount:0,id:crypto.randomUUID()})})).status,path)
 await check('Server rejects local bank and shopping writes',{},[403,403,403,403],async()=>
   Promise.all(['/auth/approve','/api/propose','/api/fund','/api/link'].map(reject)))
 await check('Fixed QR with no internet', {paise:8500},[true,'Station Café',1,34000],async()=>{
   const buf=await sharp(fileURLToPath(new URL('./public/coffee.svg',import.meta.url)),{density:180}).png().toBuffer()
   await el('file').setInputFiles({name:'bill.png',mimeType:'image/png',buffer:buf})
   await wait('action','Send ₹85')
   return [await isOffline(),await el('title').innerText(),ledger().receipts,ledger().balance]
 })
 await check('Offline local debit requires passkey and matched credit',{paise:8500},[true,25500,2,3,2,8500],async()=>{
   await ok();await wait('title','Payment complete')
   await ok();await wait('balance','₹255')
   const x=ledger(),ref=db.prepare("SELECT id FROM events WHERE merchant='cafe' AND at IS NOT NULL").get()
   return [await isOffline(),x.balance,x.receipts,x.approvals,x.submissions,checkMerchantCredit('cafe',ref.id,file).amountPaise]
 })
 const fare=async n=>{
   await el('file').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png})
   await wait('title','Ramesh Auto')
   await el('amount').fill(String(n));await ok()
 }
 await check('Shared daily cap across transports',{paise:5600},[25500,2],async()=>{
   await fare(56);await wait('title','Payment stopped');await wait('hint','daily limit')
   await ok();return [ledger().balance,ledger().receipts]
 })
 await check('Variable QR with no internet', {paise:5000},[true,20500,3,4,3],async()=>{
   await fare(50);await wait('action','Send ₹50')
   await ok();await wait('title','Payment complete');await ok();await wait('balance','₹205')
   const x=ledger();return [await isOffline(),x.balance,x.receipts,x.approvals,x.submissions]
 })
 await check('Reconnect never resubmits local QR',{},[20500,3,3,true],async()=>{
   await p.evaluate(()=>{delete navigator.onLine; window.dispatchEvent(new Event('online'))})
   await click('labTab');await el('localQR').uncheck();await wait('sync','Online')
   await click('walletTab')
   const x=ledger();return [x.balance,x.receipts,x.submissions,await el('add').isEnabled()]
 })
 // Exclude the earlier deliberate 403 probe. Count every new submission,
 // successful or not, starting before the actual test bank link.
 const preLinkCalls=count('/api/fund')
 const books=()=>{
   const b=db.prepare('SELECT available FROM local_bank_accounts').get()
   const s=db.prepare('SELECT bank,balance FROM sessions').get()
   return [b.available,s.bank,s.balance,db.prepare('SELECT COUNT(*) n FROM local_bank_debits').get().n]
 }
 await check('Passkey link grants no funds',{testOnly:true},[50000,50000,20500,0],async()=>{
   await click('add');await wait('action','Link test bank');await ok();await wait('title','Add credits')
   return books()
 })
 await check('Funding has matching bank and wallet entries',{paise:6100},[43900,43900,26600,1],async()=>{
   await el('amount').fill('61');await ok();await wait('action','Confirm top-up')
   await ok();await wait('title','Credits added');await ok();await wait('balance','₹266')
   return books()
 })
 await check('Lose reply after local payment',{paise:500,remainingDaily:500},[true,26100,4,1],async()=>{
   await click('labTab');await el('lost').check();await el('localQR').check();await wait('sync','Local QR')
   await click('walletTab');await fare(5);await wait('action','Send ₹5');await ok()
   await wait('title','Transfer pending')
   return [(await journal()).pending,ledger().balance,ledger().submissions,count('/api/fund')-preLinkCalls]
 })
 await check('Recover same debit with original bank load intact',{resends:0},[false,43900,43900,26100,1,4,1],async()=>{
   await wait('action','Check status');await ok();await wait('balance','₹261')
   return [(await journal()).pending,...books(),ledger().submissions,count('/api/fund')-preLinkCalls]
 })
}catch(e){
 console.error('Offline check stopped',trace.at(-1)?.tool||'setup',e.name)
 process.exitCode=1
}finally{
 await browser?.close()
 db?.close()
 if(server?.listening){server.close();await once(server,'close')}
 rmSync(root,{recursive:true,force:true})
 const durationMs=Date.now()-started,passed=trace.filter(t=>t.verifier==='pass').length
 const result={scope:'Browser disconnected twice, then simulated internet loss with loopback permitted. Synthetic QR, typed amount, virtual passkey and fictional funds. No cold offline unlock or bank settlement.',
   timestamp:new Date(started).toISOString(),durationMs,limits,passed,total:expectedSteps,externalCalls,offlineRequests,errors,
   costINR:0,ok:!process.exitCode&&passed===expectedSteps&&trace.length===expectedSteps&&!externalCalls&&!offlineRequests&&!errors&&durationMs<limits.maxRunMs}
 mkdirSync('runs',{recursive:true})
 const path='runs/offline-'+started+'.json'
 writeFileSync(path,JSON.stringify({...result,trace},null,2),{mode:0o600,flag:'wx'})
 console.log(JSON.stringify({...result,path}))
 if(!result.ok)process.exitCode=1
}
