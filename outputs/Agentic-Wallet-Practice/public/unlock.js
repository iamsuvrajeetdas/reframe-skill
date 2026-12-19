const $=id=>document.getElementById(id)
const keys=globalThis.SimpleWebAuthnBrowser
export async function post(path,payload={}){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)})
 if(res.status===401)lockScreen()
 if(!res.ok)throw Error('Unavailable')
 return res.json()
}
export async function getAssertion(p){
 const {options,expires}=await post('/auth/approve',{id:p.id,amount:p.amount,merchant:p.merchant,repeatOf:p.repeatOf})
 if(expires<=Date.now())throw Error('Expired')
 options.timeout=Math.min(options.timeout,expires-Date.now())
 const proof=await keys.startAuthentication({optionsJSON:options})
 if(Date.now()>=expires)throw Error('Expired')
 return proof
}
let deadline=0,locking=false
export function lockScreen(){
 if(locking)return
 locking=true
 document.body.replaceChildren()
 post('/auth/lock').catch(()=>{}).finally(()=>location.reload())
}
function open(expires){
 deadline=expires
 $('gate').hidden=true;$('workspace').hidden=false
 $('lockWallet').onclick=lockScreen
 setTimeout(lockScreen,Math.max(0,expires-Date.now()))
 document.addEventListener('visibilitychange',()=>{if(Date.now()>=deadline)lockScreen()})
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 import('./app.js').catch(()=>location.reload())
}
async function boot(){
 let state
 try{state=await post('/auth/state')}catch{
  $('welcome').textContent='Reconnect to unlock'
  $('authHint').textContent='The wallet service must be available to start a session.'
  $('unlock').disabled=false;$('unlock').textContent='Retry';$('unlock').onclick=()=>location.reload();return
 }
 if(state.lockedOut){$('welcome').textContent='This wallet has been revoked';$('unlock').textContent='Locked';return}
 if(state.expires>Date.now()){ $('localQR').checked=state.localQR===true;return open(state.expires) }
 const fresh=!state.enrolled
 $('welcome').textContent=fresh?'Create your local demo wallet':'Welcome back'
 if(!keys?.browserSupportsWebAuthn()){
  $('authHint').textContent='Use a passkey-capable browser on localhost.';$('unlock').textContent='Passkey required';return
 }
 $('unlock').disabled=false
 $('unlock').textContent=fresh?'Create demo passkey':'Unlock with passkey'
 const primary=$('unlock'),phone=$('unlockPhone'),stop=$('cancelUnlock'),hint=$('authHint')
 const label=primary.textContent
 phone.hidden=fresh
 if(!fresh)hint.textContent='Choose the saved localhost passkey for Local demo owner. If it lives on your phone, use the phone option.'
 let attempt=0
 function reset(message){
  hint.textContent=message
  primary.disabled=false;primary.textContent=label
  phone.hidden=fresh;stop.hidden=true
 }
 stop.onclick=()=>{
  attempt++
  keys.WebAuthnAbortService?.cancelCeremony()
  reset('Sign-in cancelled. Your wallet is locked. Retry with the saved passkey for Local demo owner.')
 }
 async function signIn(usePhone){
  if(primary.disabled)return
  const run=++attempt
  primary.disabled=true;phone.hidden=true;stop.hidden=false
  primary.textContent='Waiting for your passkey…'
  hint.textContent=usePhone?'Choose your phone in the system prompt. Keep both devices nearby with Bluetooth on. Scan the sign-in code and approve on your phone.':
   fresh?'Save the demo passkey on this device.':'Select Local demo owner for localhost in your password manager. You have three minutes.'
  let stage='request'
  try{
   const optionsJSON=await post(fresh?'/auth/new':'/auth/login')
   if(run!==attempt)return
   if(usePhone)optionsJSON.hints=['hybrid']
   stage='prompt'
   const proof=fresh?await keys.startRegistration({optionsJSON}):await keys.startAuthentication({optionsJSON})
   if(run!==attempt)return
   stage='verify';stop.hidden=true
   const {expires}=await post(fresh?'/auth/enroll':'/auth/unlock',proof)
   if(run===attempt)open(expires)
  }catch{
   if(run!==attempt)return
   if(stage==='request')return reset('The wallet service could not start sign-in. Check the connection and retry.')
   if(stage==='verify')return reset('The passkey response could not be verified. Close other wallet tabs and retry with a fresh request.')
   reset(fresh?'No passkey was created. Retry on the device you want to use for this demo.':
    'No passkey was returned. Choose Local demo owner in the original browser profile, or use your phone if you saved it there.')
  }
 }
 primary.onclick=()=>signIn(false)
 phone.onclick=()=>signIn(true)
}
boot()
