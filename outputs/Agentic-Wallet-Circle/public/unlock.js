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
 $('unlock').onclick=async()=>{
  $('unlock').disabled=true
  try{
   const optionsJSON=await post(fresh?'/auth/new':'/auth/login')
   const proof=fresh?await keys.startRegistration({optionsJSON}):await keys.startAuthentication({optionsJSON})
   const {expires}=await post(fresh?'/auth/enroll':'/auth/unlock',proof)
   open(expires)
  }catch{
   $('authHint').textContent='Verification did not finish. Retry with your local passkey.'
   $('unlock').disabled=false
  }
 }
}
boot()
