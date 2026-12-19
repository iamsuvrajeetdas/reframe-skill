// Disposable test credits only. No real user, camera, partner, microphone or credentials.
import {startWeb} from './web.mjs'
import {chromium} from 'playwright'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import {isDeepStrictEqual} from 'node:util'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import QRCode from 'qrcode'
const dir=mkdtempSync(join(tmpdir(),'wallet-circle-')),file=join(dir,'test.sqlite')
const start=Date.now(),trace=[],calls=[],limits={passThreshold:1,allowedBlockers:0,maxStepMs:9000,maxRunMs:60000,costINR:0,externalCalls:0}
let browser,db,server,external=0,errors=0,cdp
const total=10,count=path=>calls.filter(x=>x===path).length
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
 let offset=0
 server=startWeb({file,port:0,clock:()=>Date.now()+offset});await once(server,'listening')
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
 const unchanged=()=>[db.prepare('SELECT balance FROM sessions').get().balance,
  db.prepare('SELECT COUNT(*) n FROM events WHERE at IS NOT NULL').get().n,
  count('/api/confirm')+count('/api/fund')+count('/api/auto-confirm')]
 const expected=[50000,0,0]
 await step('Fresh local wallet',{passkey:'virtual'},expected,async()=>{
  await p.goto(origin);await wait('unlock','Create');await click('unlock');await wait('balance','₹500')
  await click('labTab');await el('voice').uncheck();await click('walletTab');return unchanged()
 })
 await step('Cancel password manager without a debit',{simulate:'user dismissal'},expected,async()=>{
  await click('lockWallet');await wait('unlock','Unlock')
  await p.evaluate(()=>{
   const api=navigator.credentials,original=api.get.bind(api)
   api.get=async options=>{api.get=original;throw new DOMException('Cancelled','NotAllowedError')}
  })
  await click('unlock');await wait('authHint','No passkey was returned')
  if(!await el('unlock').isEnabled()||!await el('workspace').isHidden())throw Error()
  return unchanged()
 })
 await step('Fresh unlock after cancellation',{method:'virtual passkey'},expected,async()=>{
  const slow=async route=>{const response=await route.fetch();offset=70000;await route.fulfill({response})}
  await p.route('**/auth/login',slow,{times:1})
  await click('unlock');await wait('balance','₹500');return unchanged()
 })
 await step('Unlock supports phone handoff',{method:'hybrid'},expected,async()=>{
  await click('lockWallet');await wait('unlockPhone','phone');await click('unlockPhone')
  await wait('balance','₹500');return unchanged()
 })
 await step('Delegation review cannot spend',{mode:'test glasses'},expected,async()=>{
  await click('circle');await wait('action','Link test glasses');return unchanged()
 })
 await step('Approve demo delegation',{passkey:'virtual'},expected,async()=>{
  await ok();await wait('title','Circle demo linked');await ok();return unchanged()
 })
 await step('External personal UPI QR stays read-only',{input:'synthetic UPI'},expected,async()=>{
  await scan('upi://pay?pa=demo-user@paytm&pn=Station%20Cafe&am=85&cu=INR')
  await wait('title','UPI QR detected');await click('close');return unchanged()
 })
 await step('Check delegated merchant before click',{merchant:'cafe',paise:8500},expected,async()=>{
  await click('cafe');await wait('action','Pay ₹85');return unchanged()
 })
 await step('Separate simulated bank debit leaves wallet intact',{amountPaise:8500},[true,'₹500',expected],async()=>{
  await ok();await wait('title','Circle demo paid')
  const paid=(await el('info').innerText()).includes('₹415')
  await ok();return [paid,await el('balance').innerText(),unchanged()]
 })
 await step('Revoke delegated access',{},expected,async()=>{
  await click('circle');await wait('action','Revoke delegation');await ok();await wait('title','Delegation revoked')
  return unchanged()
 })
}catch(e){console.error('Circle check stopped',trace.at(-1)?.tool,e.name);process.exitCode=1}
finally{
 await browser?.close();db?.close()
 if(server?.listening){server.close();await once(server,'close')}
 rmSync(dir,{recursive:true,force:true})
 const durationMs=Date.now()-start,passed=trace.filter(x=>x.verifier==='pass').length
 const summary={scope:'UPI Circle simulation with local test credits, Chrome virtual passkey, synthetic QR, no bank or physical phone',
  timestamp:new Date(start).toISOString(),passed,total,external,errors,durationMs,limits,costINR:0,
  ok:passed===total&&trace.length===total&&!process.exitCode&&!external&&!errors&&durationMs<=limits.maxRunMs}
 mkdirSync('runs',{recursive:true})
 const path='runs/circle-'+start+'.json'
 writeFileSync(path,JSON.stringify({...summary,trace},null,2),{mode:0o600,flag:'wx'})
 console.log(JSON.stringify({...summary,path}))
 if(!summary.ok)process.exitCode=1
}
