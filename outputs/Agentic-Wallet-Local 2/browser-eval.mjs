import {bankFlow} from './browser-linked.mjs'
import {checkPaymentVoice} from './browser-payment-voice.mjs'
import {checkSend,checkRepeat} from './browser-send.mjs'
import {checkDialogue} from './browser-dialogue.mjs'
import {checkFlows,checkInvoice,recoveryChecks,automaticStatus} from './browser-flows.mjs'
import {checkShoppingVoice} from './browser-shop.mjs'
import {extraChecks} from "./browser-extra.mjs"
// Run against a fresh, disposable loopback server. Chromium virtual passkey only.
import {chromium} from 'playwright'
import {startWeb} from './web.mjs'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import sharp from 'sharp'
import QRCode from 'qrcode'
import {setPause} from './operator.mjs'
const root=mkdtempSync(join(tmpdir(),'wallet-web-')),file=join(root,'demo.sqlite')
const server=startWeb({port:0,file})
await once(server,'listening')
const origin='http://localhost:'+server.address().port
const start=Date.now(),trace=[],calls=[]
let browser,session,leaks=0,errors=0
const toolTimes=[],inflight=new Map()
async function heap(){
 const {usedSize}=await session.send('Runtime.getHeapUsage')
 return usedSize
}
const limits={maxStepMs:8000,maxRunMs:60000,allowedEgress:0,allowedBlockers:0,passThreshold:1}
async function check(tool,input,expected,fn,severity='blocker'){
 const heapBefore=await heap(),a=performance.now(),i=calls.length,firstTool=toolTimes.length
 let actual
 try{actual=await fn()}catch(e){actual=e.name;console.error(tool,e.message.split('\n')[0])}
 const latencyMs=+(performance.now()-a).toFixed(2)
 const heapAfter=await heap()
 const maxMs=tool==='UPI camera preview'?5000:limits.maxStepMs
 const good=latencyMs<=maxMs&&isDeepStrictEqual(actual,expected)
 trace.push({tool,input,expected,actual,severity,latencyMs,maxMs,jsHeapBytes:{before:heapBefore,after:heapAfter,delta:heapAfter-heapBefore},costINR:0,calls:calls.slice(i),localHttp:toolTimes.slice(firstTool),verifier:good?'pass':'fail'})
 if(!good)throw Error('Failed '+tool+' '+JSON.stringify(actual))
}
try{
 // Synthetic merchant codes, never open a payment link or access a real camera.
 const qrText='upi://pay?pa=demo-merchant-93456@paytm&pn=Corner%20Store&mc=5411&tr=refD001&cu=INR'
 const upiImage=async text=>QRCode.toBuffer(text,{width:400,margin:5,errorCorrectionLevel:'M'})
 const video=join(root,'camera.y4m')
 const y=await sharp(await upiImage(qrText+'&am=84.75')).extend({left:120,right:120,top:40,bottom:40,background:'white'}).greyscale().raw().toBuffer()
 const frame=Buffer.concat([Buffer.from('FRAME\n'),y,Buffer.alloc(640*480/2,128)])
 writeFileSync(video,Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n'),...Array(12).fill(frame)]))
 browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture='+video]})
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
 await c.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(u.origin!==origin){leaks++;return route.abort()}
  if(route.request().method()==='POST')calls.push(u.pathname)
  return route.continue()
 })
 const p=await c.newPage();p.setDefaultTimeout(4800)
 p.on('pageerror',e=>{console.error('page error',e.name,e.message.slice(0,120));errors++})
 p.on('request',r=>{
  if(r.method()==='POST'&&new URL(r.url()).origin===origin)inflight.set(r,performance.now())
 })
 p.on('requestfinished',r=>{
  if(!inflight.has(r))return
  toolTimes.push({route:new URL(r.url()).pathname,latencyMs:+(performance.now()-inflight.get(r)).toFixed(2),costINR:0})
  inflight.delete(r)
 })
 session=await c.newCDPSession(p)
 await session.send('WebAuthn.enable')
 await session.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 const el=id=>p.locator('#'+id),click=id=>el(id).click()
 const wait=async(id,text)=>{await el(id).filter({hasText:text}).waitFor();return el(id).innerText()}
 const action=()=>click('action')
 await check('new wallet',{},true,async()=>{await p.goto(origin);await wait('unlock','Create');return el('wallet').isHidden()})
 await check('enrol',{'authenticator':'virtual'},'₹500',async()=>{await click('unlock');return wait('balance','₹500')})
 await click('labTab');await el('voice').uncheck();await click('walletTab')
 const upload=async text=>el('file').setInputFiles({name:'test.png',mimeType:'image/png',buffer:await upiImage(text)})
 const previewStart=calls.length
 await check('UPI camera preview',{source:'synthetic camera',paise:8475},[true,true,true],async()=>{
   await click('scan')
   await wait('title','UPI QR detected')
   const info=await el('info').innerText()
   const ok=[info.includes('Corner Store'),info.includes('₹84.75'),!info.includes('93456')]
   await click('close');return ok
 })
 await check('camera released after recognition',{maxAimingMs:30000,recognitionCeilingMs:5000},true,()=>el('video').evaluate(v=>v.srcObject===null))
 await check('Camera still reads a QR arriving after five seconds',{blankForMs:5300,maxAimingMs:30000},[true,true,0],async()=>{
  const n=calls.length
  await p.evaluate(()=>{
   const read=globalThis.jsQR
   let after
   globalThis.jsQR=(...args)=>{
    after??=performance.now()+5300
    if(performance.now()<after)return null
    globalThis.jsQR=read
    return read(...args)
   }
  })
  await click('scan')
  const countdown=await wait('action',/Cancel · [23]\ds/)
  await el('title').filter({hasText:'UPI QR detected'}).waitFor({timeout:7200})
  const stopped=await el('video').evaluate(v=>v.srcObject===null)
  await click('close')
  return [!!countdown,stopped,calls.length-n]
 })
 await check('UPI cannot enter shopping',{source:'generated UPI image'},0,async()=>{
  const before=calls.length
  await click('shop')
  await el('productFile').setInputFiles({name:'upload.png',mimeType:'image/png',buffer:await upiImage(qrText)})
  await wait('hint','QR');await click('close')
  return calls.slice(before).length
 })
 await check('two visible QR codes stop',{count:2},true,async()=>{
   const a=await upiImage(qrText),b=await upiImage('buddy-demo://merchant/cafe?paise=8500')
   const buffer=await sharp({create:{width:900,height:460,channels:3,background:'white'}}).composite([{input:a,top:30,left:20},{input:b,top:30,left:480}]).png().toBuffer()
   await el('file').setInputFiles({name:'pair.png',mimeType:'image/png',buffer})
   await wait('title','More than one QR');await click('close');return true
 })
 await check('static UPI upload and fare',{source:'synthetic PNG',paise:12625},true,async()=>{
   await upload(qrText);await wait('title','UPI QR detected')
   await el('amount').fill('126.25');await action()
   await wait('info','₹126.25');const done=await el('action').innerText();await action()
   return done==='Done'
 })
 await check('ambiguous UPI stops',{duplicatedAmount:true},true,async()=>{
   await upload(qrText+'&am=50&am=70');await wait('title','Check this UPI code');await action();return true
 })
 await check('Paytm link stays closed',{type:'issuer link'},true,async()=>{
   await upload('https://paytm.me/demo');await wait('title','Paytm link detected');await action();return true
 })
 const blocked=[
  ['web login','https://example.org/login','Link blocked'],
  ['Wi-Fi','WIFI:S:Sample;;','Device or contact code'],
  ['sign in','otpauth://totp/Example','Device or contact code'],
  ['UPI mandate','upi://mandate?pa=sample@bank','Only one-time UPI payments'],
  ['collect','upi://collect?pa=sample@bank','Only one-time UPI payments'],
  ['structured unknown','0002010102122600','Unsupported code'],
  ['external app','intent://example','Link blocked'],
  ['refund instruction',qrText+'&tn=Enter+UPI+PIN+to+receive','Suspicious instructions'],
  ['claimed verification','upi://pay?pa=sample@bank&pn=Bank+Verified','Suspicious instructions']
 ]
 for(const [category,text,reason] of blocked){
  await check('QR refusal · '+category,{category,source:'generated PNG'},[true,true,true,'Done',true,0],async()=>{
    const n=calls.length,url=p.url()
    await upload(text)
    const title=await wait('title','QR blocked')
    const actual=[title==='QR blocked',(await el('hint').innerText()).includes(reason),await el('amount').isHidden(),await el('action').innerText()]
    await action()
    return [...actual,p.url()===url&&c.pages().length===1,calls.length-n]
  })
 }
 await check('no UPI submit or lookup',{scans:6+blocked.length},[0,'₹500'],async()=>[calls.slice(previewStart).length,await el('balance').innerText()])
 const qr=await sharp('public/auto.svg',{density:180}).png().toBuffer()
 await check('QR capture',{image:'auto.svg'},'Ramesh Auto',async()=>{await el('file').setInputFiles({name:'auto.png',mimeType:'image/png',buffer:qr});return wait('title','Ramesh Auto')})
 async function pay(n){await el('amount').fill(String(n));await action();await wait('action','Send ₹');await action()}
 await check('QR approval',{rupees:160},'₹340',async()=>{await pay(160);await wait('title','Payment complete')
   const receipt=await el('info').innerText()
   if(!receipt.includes('Demo credits only')||!receipt.includes('Test shop credit')||receipt.includes('Merchant credit'))return 'Misleading receipt'
   await action();return wait('balance','₹340')})
 await check('lock',{},true,async()=>{await click('lockWallet');await wait('unlock','Unlock');return el('wallet').isHidden()})
 await check('passkey login',{},'₹340',async()=>{await click('unlock');return wait('balance','₹340')})
 await check('ceiling',{rupees:201},'₹340',async()=>{await click('auto');await el('amount').fill('201');await action();await wait('title','Payment stopped');await action();return el('balance').innerText()})
 await checkShoppingVoice({check,p,click,el,wait,calls})
 await check('agent asks only for missing time',{item:'Amul Taaza 1 L'},true,async()=>{
   await click('shop');await el('utterance').fill('Find Amul Taaza 1 litre at the lowest price');await action()
   await wait('hint','When do you need it');await el('utterance').fill('ASAP');await action()
   await wait('action','Approve');const text=await el('hint').innerText()
   await click('close');return text.includes('Zepto')&&text.includes('₹80')
 })
 await check('cheaper substitute only with permission',{request:'Amul Taaza 1L under ₹70',window:'day'},
  {blocked:true,alternative:true,proposalCalls:1,debits:0},async()=>{
   const start=calls.length
   await click('shop')
   await el('utterance').fill('Find Amul Taaza one litre under ₹70 within a day');await action()
   await wait('hint','No verified offer')
   const blocked=calls.length===start
   await el('utterance').fill('Find a cheaper alternative');await action()
   await wait('action','Approve')
   const alternative=(await el('type').innerText()).includes('ALTERNATIVE')&&(await el('title').innerText()).includes('Nandini')&&(await el('hint').innerText()).includes('₹64')
   await click('close')
   const posts=calls.slice(start)
   return {blocked,alternative,proposalCalls:posts.filter(x=>x==='/api/propose').length,debits:posts.filter(x=>x==='/api/confirm').length}
 })
 await check('offline fare saved and rechecked without sending',{paise:3000},[0,true,0,'₹340'],async()=>{
   const before=calls.length
   await c.setOffline(true)
   try{
    await wait('sync','Offline')
    await click('auto');await el('amount').fill('30');await action()
    await wait('title','Draft saved');await action()
    await wait('notice','Nothing sent')
   }finally{await c.setOffline(false)}
   await wait('sync','Online')
   const offlineSubmits=calls.slice(before).filter(x=>x==='/api/prepare'||x==='/api/confirm').length
   await el('notice').getByRole('button',{name:'Review again'}).click()
   await wait('action','Send ₹30')
   const checked=calls.slice(before).includes('/api/prepare')
   await click('close')
   return [offlineSubmits,checked,calls.slice(before).filter(x=>x==='/api/confirm').length,await el('balance').innerText()]
 })
 await check('screen QR variants and mixed codes',{variants:['normal angled','dark','both together']},
  {normal:true,dark:true,pair:true,posts:0},async()=>{
   const before=calls.length
   const normal=await upiImage(qrText+'&am=7.50')
   const angled=await sharp(normal).rotate(9,{background:'white'}).blur(0.8).png().toBuffer()
   const dark=await QRCode.toBuffer(qrText+'&am=7.50',{width:400,margin:5,color:{dark:'#ffffff',light:'#000000'}})
   const mixed=await sharp({create:{width:900,height:460,channels:3,background:'white'}}).composite([{input:normal,top:30,left:20},{input:dark,top:30,left:480}]).png().toBuffer()
   async function tryImage(buffer,pair=false){
    await el('file').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer})
    await el('title').filter({hasNotText:'Reading code'}).waitFor()
    const ok=pair?(await el('title').innerText()).includes('More than one QR'):(await el('info').innerText()).includes('₹7.50')
    await click('close')
    return ok
   }
   return {normal:await tryImage(angled),dark:await tryImage(dark),pair:await tryImage(mixed,true),posts:calls.length-before}
 })
 await checkFlows({check,file,p,el,click,wait,action,upload,calls})
 await checkDialogue({check,p,click,el,action,wait,upload,calls})
 await recoveryChecks({check,p,el,click,wait,action,upload,calls})
 await check('shopping details',{window:'day',sku:'Amul 1L'},0,async()=>{
   await click('shop')
   await el('utterance').fill('Find Amul Taaza 1 litre at the lowest price within a day')
   await action()
   await wait('action','Approve');const a=calls.length
   await el('action').dblclick({delay:40});await wait('hint','No payment sent')
   return calls.slice(a).filter(x=>x==='/api/confirm'||x==='/auth/approve').length
 })
 await check('shop approval',{rupees:77},'₹263',async()=>{await action();await wait('title','Payment complete');await action();return wait('balance','₹263')})
 await bankFlow({check,click,el,action,wait,p})
 await check('operator pause',{},'₹313',async()=>{setPause(file,'pause');await click('auto');await el('amount').fill('20');await action();await wait('title','Payment stopped');await action();setPause(file,'resume');return el('balance').innerText()})
 await check('lost result',{rupees:50},'Transfer pending',async()=>{await click('labTab');await el('lost').check();await click('walletTab');await click('auto');await pay(50);return wait('title','Transfer pending')})
 await check('reconcile original ID without resending',{},['₹263',0],async()=>{const a=calls.length;await action();return [await wait('balance','₹263'),calls.slice(a).filter(x=>x==='/api/confirm').length]})
 await check('single debit counts',{payments:3,loads:1},true,async()=>{await click('labTab');await wait('health','3 payments');return true})
 await check('wallet budget before shopping',{wallet:26300,today:28700,purchase:7700},
  {brand:true,room:true,blocked:true,proposals:0},async()=>{
    await click('walletTab')
    const brand=(await p.title()).includes('Agentic Wallet')
    const n=calls.length
    await click('ask')
    await el('query').fill('How much can I spend?')
    await action()
    await el('info').filter({hasText:/\S/}).waitFor()
    const answer=await el('info').innerText()
    const room=answer.includes('₹13')&&answer.includes('₹263')
    await click('close')
    await click('shop')
    await el('utterance').fill('Find Amul Taaza 1 litre within a day')
    await action()
    await wait('hint',/₹13|Could not verify|No payment sent/)
    const blocked=(await el('hint').innerText()).includes('₹13')
    await click('close')
    return {brand,room,blocked,proposals:calls.slice(n).filter(x=>x==='/api/propose').length}
 })
 await extraChecks({check,p,c,click,el,wait,action,calls})
 await checkSend({check,p,el,wait,click,action,calls,upiImage})
 await checkPaymentVoice({check,p,el,wait,click,action,upload,calls})
 await checkRepeat({check,el,wait,click,action,calls})
 await checkInvoice({check,file,el,click,wait,action,upload,calls})
 await automaticStatus({check,p,el,click,wait,action,calls})
 await check('local only',{externalRequests:0},[0,0],()=>[leaks,errors])
} catch(e){console.error(e.message);process.exitCode=1}
finally{
 const durationMs=Date.now()-start
 const result={time:new Date(start).toISOString(),scope:'Disposable database + virtual passkey. No bank or physical device.',durationMs,limits,total:71,passed:trace.filter(x=>x.verifier==='pass').length,externalRequests:leaks,errors}
 result.ok=result.passed===result.total&&durationMs<=limits.maxRunMs&&!leaks&&!errors
 if(!result.ok)process.exitCode=1
 console.log(result);mkdirSync('runs',{recursive:true});writeFileSync('runs/browser-'+start+'.json',JSON.stringify({...result,trace},null,2))
 await browser?.close();server.close();await once(server,'close');rmSync(root,{recursive:true,force:true})
}
