// Optional Mac acceptance run. Public catalogue photo, real Apple Vision,
// separate loopback database, synthetic credential, demo balance, no egress.
import {nativeReader} from './product-vision.mjs'
import {startWeb} from './web.mjs'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
process.umask(0o077)
const dir=mkdtempSync(join(tmpdir(),'wallet-photo-eval-'))
const trace=[],calls=[]
let browser,server,cdp,readerForCleanup,external=0
const limits={total:7,threshold:1,external:0,costINR:0,timeoutMs:10000,loadMs:125000}
async function step(tool,input,expected,fn,maxMs=limits.timeoutMs){
 const start=performance.now(),i=calls.length
 const heap=async()=>cdp?(await cdp.send('Runtime.getHeapUsage')).usedSize:null
 const before=await heap()
 let actual
 try{actual=await fn()}catch(e){actual=e.name}
 const after=await heap()
 const latencyMs=+(performance.now()-start).toFixed(2)
 const ok=isDeepStrictEqual(actual,expected)&&latencyMs<=maxMs&&external===0
 trace.push({tool,input,expected,actual,latencyMs,maxMs,jsHeapBytes:{before,after},costINR:0,severity:'blocker',verifier:ok?'pass':'fail',calls:calls.slice(i)})
 if(!ok)throw Error('Failed '+tool)
}
try{
 let reader
 await step('Start local recognition','public fixture',true,async()=>{reader=readerForCleanup=nativeReader();return await reader?.ready},limits.loadMs)
 server=startWeb({file:join(dir,'demo.sqlite'),port:0,reader})
 await once(server,'listening')
 const origin='http://localhost:'+server.address().port
 browser=await chromium.launch({channel:'chrome'})
 const ctx=await browser.newContext({serviceWorkers:'block'})
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==origin){external++;return r.abort()}
  if(r.request().method()==='POST')calls.push(u.pathname)
  return r.continue()
 })
 const p=await ctx.newPage()
 p.setDefaultTimeout(8000)
 cdp=await ctx.newCDPSession(p)
 await cdp.send('WebAuthn.enable')
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 const el=id=>p.locator('#'+id),click=id=>el(id).click(),wait=(id,text)=>el(id).filter({hasText:text}).waitFor()
 const send=async text=>{await el('utterance').fill(text);await click('action')}
 await step('Temporary wallet','virtual passkey','₹500',async()=>{
  await p.goto(origin);await wait('unlock','Create');await click('unlock');await wait('balance','₹500')
  await click('labTab');await el('voice').uncheck();await click('walletTab')
  return el('balance').innerText()
 })
 await step('Search from wallet','search for this',true,async()=>{
  await click('ask');await el('query').fill('search for this');await click('action')
  return el('research').isVisible()
 })
 await step('Local product photo','reframed public carton, no filename hint',[true,true,0],async()=>{
  const buffer=await sharp('fixtures/carton.png').extend({top:35,left:60,right:60,bottom:35,background:'white'}).jpeg().toBuffer()
  await el('productFile').setInputFiles({name:'picture.jpg',mimeType:'image/jpeg',buffer})
  await wait('hint',/Amul|verify the product|unavailable|read that photo/)
  const label=await el('hint').innerText()
  console.log('Public fixture recognition:',label)
  if(label.includes('size'))await send('one litre')
  else if(label.includes('Amul'))await click('action')
  return [label.includes('Amul Taaza'),(await el('hint').innerText()).includes('When do you need it'),calls.filter(x=>['/api/propose','/api/confirm'].includes(x)).length]
 })
 await step('Offer review','within a day',[true,true,0],async()=>{
  await send('within a day');await wait('action','Approve')
  return [(await el('hint').innerText()).includes('BigBasket'),(await el('action').innerText()).includes('₹77'),calls.filter(x=>x==='/api/confirm').length]
 })
 await step('One approved demo debit','test click',['₹423',1],async()=>{
  await click('action');await wait('title','Payment complete');await click('action');await wait('balance','₹423')
  return [await el('balance').innerText(),calls.filter(x=>x==='/api/confirm').length]
 })
 await step('Independent text recognition','Generated label, outside reference matcher','nandini',async()=>{
  const label=await sharp(Buffer.from('<svg width="750" height="400" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="69" fill="black"><text x="50" y="125">Nandini Good Life</text><text x="50" y="280">1 Litre</text></g></svg>')).png().toBuffer()
  return (await reader.identify(label.toString('base64'))).product
 })
}finally{
 const passed=trace.filter(x=>x.verifier==='pass').length
 const ok=passed===limits.total&&!external
 const result={time:new Date().toISOString(),scope:'Mac browser JS heap only. Public catalogue photo, separate OCR fixture and demo payment. No phone or live bank.',limits,passed,total:limits.total,external,ok,trace}
 mkdirSync('runs',{recursive:true});writeFileSync('runs/photo-'+Date.now()+'.json',JSON.stringify(result,null,2))
 console.log({passed,external,ok,steps:trace.map(t=>[t.tool,t.latencyMs,t.actual])})
 if(!server)readerForCleanup?.close()
 await browser?.close()
 if(server){server.close();await once(server,'close')}
 rmSync(dir,{recursive:true,force:true})
 if(!ok)process.exitCode=1
}
