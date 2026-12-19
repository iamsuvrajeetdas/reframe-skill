import {nativeReader} from './product-vision.mjs'
import {execFile} from 'node:child_process'
// One disposable local-only Chrome window. This launcher cannot target an
// existing wallet, website, Chrome profile or a caller-supplied database.
import {chromium} from 'playwright'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {startWeb} from './web.mjs'
process.umask(0o077)
const dir=mkdtempSync(join(tmpdir(),'wallet-practice-'))
let server,browser
try{
 server=startWeb({reader:nativeReader(),port:0,file:join(dir,'fictional.sqlite')})
 await once(server,'listening')
 const origin='http://localhost:'+server.address().port
 browser=await chromium.launch({channel:'chrome',headless:false})
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:null})
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
 await ctx.routeWebSocket('**/*',socket=>socket.close())
 const page=await ctx.newPage()
 const cdp=await ctx.newCDPSession(page)
 await cdp.send('WebAuthn.enable')
 await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',
  hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})
 await page.addInitScript(expected=>{
  if(location.origin!==expected)return
  window.addEventListener('DOMContentLoaded',()=>{
   document.title='Practice · temporary test credits'
   const label=document.createElement('div')
   label.className='fine'
   label.textContent='PRACTICE · Temporary wallet · Simulated passkey · No real payments'
   document.getElementById('workspace')?.prepend(label)
  })
 },origin)
 // Only a deliberate click opens a fixed, empty Gemini page in the user's
 // normal Mac browser. No wallet data or photo crosses into that browser.
 if(process.platform==='darwin'){
  await page.exposeFunction('openResearch',()=>execFile('/usr/bin/open',['https://gemini.google.com/app'],()=>{})&&true)
  await page.addInitScript(()=>{
   document.addEventListener('click',event=>{
    if(event.isTrusted&&event.target.id==='research'){
     event.preventDefault()
     void window.openResearch()
    }
   })
  })
 }
 await page.goto(origin)
 await page.locator('#unlock').filter({hasText:'Create demo passkey'}).click()
 await page.locator('#balance').filter({hasText:'₹500'}).waitFor({timeout:10000})
 await page.bringToFront()
 console.log('Practice ready: new ₹500 demo balance. No owner wallet accessed.')
 await new Promise(resolve=>{page.once('close',resolve);browser.once('disconnected',resolve)})
}finally{
 await browser?.close()
 if(server?.listening){server.close();await once(server,'close')}
 rmSync(dir,{recursive:true,force:true})
}
