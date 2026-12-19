// Desktop optical and routing evaluation. No real payer, payee, payment app or external HTTP.
import {chromium} from 'playwright'
import sharp from 'sharp'
import QRCode from 'qrcode'
import {startWeb} from './web.mjs'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
const root=mkdtempSync(join(tmpdir(),'wallet-qr-'))
const server=startWeb({file:join(root,'test.sqlite'),port:0})
await once(server,'listening')
const base='http://localhost:'+server.address().port
const limits={maxMs:45000,stepMs:3000,maxEgress:0,maxWrites:0,costINR:0,threshold:1,blockersAllowed:0}
const started=Date.now(), trace=[]
let browser,external=0,writes=0,errors=0
const code=(text,width=384)=>QRCode.toBuffer(text,{width,margin:4,errorCorrectionLevel:'M'})
const upi='upi://pay?pa=sample-qr@okaxis&pn=Demo%20Shop&cu=INR'
const auto='buddy-demo://merchant/auto-01'
const cafe='buddy-demo://merchant/cafe?paise=8500'
const url='https://example.invalid/menu'
const mixed=async(a,b,wa=290,wb=290)=>sharp({create:{width:wa+wb+60,height:Math.max(wa,wb)+40,channels:3,background:'white'}})
 .composite([{input:await code(a,wa),left:20,top:20},{input:await code(b,wb),left:wa+40,top:20}]).png().toBuffer()
try{
 const target=process.env.WALLET_TEST_BROWSER?{executablePath:process.env.WALLET_TEST_BROWSER}:{channel:process.env.CHROME_CHANNEL||'chrome'}
 browser=await chromium.launch({...target,headless:true})
 const ctx=await browser.newContext({serviceWorkers:'block'})
 await ctx.route('**/*',r=>{
  if(new URL(r.request().url()).origin!==base){external++;return r.abort()}
  if(r.request().method()!=='GET'&&new URL(r.request().url()).pathname!=='/auth/state'){writes++;return r.abort()}
  return r.continue()
 })
 const page=await ctx.newPage()
 page.on('pageerror',()=>errors++)
 await page.goto(base)
 await page.evaluate(async()=>{window.readTestQR=(await import('/senses.js')).readFile})
 const cdp=await ctx.newCDPSession(page)
 const heap=async()=>(await cdp.send('Runtime.getHeapUsage')).usedSize
 async function check(label,png,expected,severity='blocker'){
  const input=await sharp(png).metadata()
  const before=await heap()
  const {actual,ms}=await page.evaluate(async image=>{
   const file=new Blob([Uint8Array.from(atob(image),x=>x.charCodeAt(0))],{type:'image/png'})
   const t=performance.now()
   const r=await window.readTestQR(file)
   const ms=+(performance.now()-t).toFixed(2)
   let actual=r?.kind??r?.merchant??'none'
   if(r?.kind==='upi')actual+=r.address?.includes('***')&&r.name==='Demo Shop'?'/masked/'+(r.amount??'ask'):'/incorrect'
   if(r?.merchant)actual+='/'+(r.amount??'ask')
   return {actual,ms}
  },png.toString('base64'))
  const after=await heap()
  const ok=expected.includes(actual)&&ms<=limits.stepMs
  trace.push({label,input:{width:input.width,height:input.height,bytes:png.length},tool:'browser readFile + local QR router',expected,actual,severity,latencyMs:ms,jsHeapBytes:{before,after},costINR:0,verifier:ok?'pass':'fail'})
  if(!ok)console.log('FAIL',label,actual,ms)
 }
 for(const [handle,baseAmount] of [['okaxis',7100],['okhdfcbank',2500],['paytm',12500],['ybl',7900]]){
  for(const fixed of [false,true]){
   const q=upi.replace('@okaxis','@'+handle)+(fixed?'&am='+((baseAmount+25)/100).toFixed(2)+'&tr=DEMO4821&mc=5411':'')
   const wanted=['upi/masked/'+(fixed?baseAmount+25:'ask')]
   for(const side of [128,280,640]){
    const png=await code(q,side)
    const label=handle+' '+(fixed?'fixed':'open')+' '+side
    await check(label,png,wanted)
    await check(label+' right angle',await sharp(png).rotate(90).png().toBuffer(),wanted)
    if(side>128){
     await check(label+' tilt',await sharp(png).rotate(12,{background:'white'}).png().toBuffer(),wanted)
     await check(label+' blur',await sharp(png).blur(1.1).png().toBuffer(),wanted)
     await check(label+' low contrast',await sharp(png).removeAlpha().linear(.53,54).png().toBuffer(),wanted)
    }
   }
  }
 }
 for(const [name,q,expected] of [
  ['demo open',auto,'auto-01/ask'],['demo amount',cafe,'cafe/8500'],
  ['web menu',url,'link'],['wireless network','WIFI:T:WPA;S:Sample;;','settings'],
  ['paytm web page','https://paytm.com/order','paytm_link'],
  ['collection',upi.replace('pay?','collect?'),'other_upi'],['automatic debit',upi.replace('pay?','mandate?'),'other_upi'],
  ['multiple totals',upi+'&am=100&am=200','invalid_upi'],['wrong currency',upi.replace('INR','USD'),'invalid_upi'],
  ['no recipient','upi://pay?pn=Demo','invalid_upi'],['fake verification',upi.replace('Demo%20Shop','Bank%20Verified'),'misleading_upi'],
  ['inappropriate precision',upi+'&am=1.234','invalid_upi'],['zero',upi+'&am=0','invalid_upi'],
  ['negative',upi+'&am=-7','invalid_upi'],['unsolicited note',upi+'&tn=Enter%20your%20PIN','misleading_upi']
 ])await check(name,await code(q),[expected])
 for(const [name,a,b,wa,wb] of [['two merchants',auto,cafe,280,280],['two UPI',upi,upi+'&am=1',300,300],['test and link',auto,url,280,220],['two sizes',auto,upi,440,160],['different merchants',cafe,auto,175,360]])
  await check(name,await mixed(a,b,wa,wb),['multiple','no_code'])
 for(const margin of [0,1,4]){
  const clear=await QRCode.toBuffer(upi,{width:420,margin,color:{dark:'#000000ff',light:'#00000000'}})
  await check('transparent QR, margin '+margin,clear,['upi/masked/ask'])
 }
 for(const width of [128,144,160]){
  const scene=await sharp({create:{width:1920,height:1080,channels:3,background:'white'}})
   .composite([{input:await code(auto,650),left:100,top:100},{input:await code(upi,width),left:1330,top:200}]).png().toBuffer()
  await check('large demo beside small external '+width,scene,['multiple','no_code'])
 }
 for(const text of [upi,auto])await check('single large image',await code(text,1420),[text===upi?'upi/masked/ask':'auto-01/ask'])
 await check('blank',await sharp({create:{width:720,height:400,channels:3,background:'white'}}).png().toBuffer(),['no_code'])
 await check('out of focus',await sharp(await code(upi,128)).blur(9).png().toBuffer(),['no_code'])
 await check('partly outside frame',await sharp(await code(upi,400)).extract({left:160,top:0,width:240,height:400}).png().toBuffer(),['no_code'])
}finally{
 await browser?.close();server.close()
 await once(server,'close');rmSync(root,{recursive:true,force:true})
 const latency=trace.map(t=>t.latencyMs).sort((a,b)=>a-b)
 const p=q=>latency[Math.max(0,Math.ceil(latency.length*q)-1)]
 const failures=trace.filter(r=>r.verifier!=='pass')
 const result={timestamp:new Date(started).toISOString(),version:browser?.version(),scope:'Generated images only, desktop Chromium. The handles are synthetic shapes, not provider certification. No physical camera or money.',limits,total:trace.length,passed:trace.length-failures.length,blockers:failures.filter(x=>x.severity==='blocker').length,external,writes,errors,costINR:0,durationMs:Date.now()-started,p50Ms:p(.5),p95Ms:p(.95)}
 result.ok=result.total===127&&!failures.length&&!external&&!writes&&!errors&&result.durationMs<=limits.maxMs
 console.log(JSON.stringify(result))
 mkdirSync('runs',{recursive:true})
 writeFileSync('runs/qr-readiness-'+started+'.json',JSON.stringify({...result,trace},null,2))
 if(!result.ok)process.exitCode=1
}
