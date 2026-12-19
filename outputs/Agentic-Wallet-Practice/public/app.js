import {autoControls} from './auto-pay.js'
import {weatherIntent,fetchWeather} from './live-weather.js'
import {paymentIntent,dialect,paymentWords} from './payment-voice.js'
import {spendingAnswer,spendRoom} from './spend.js'
import {wantsSearch,understand,meaning} from './shop-intent.js'
import {installShopping} from './shopping.js'
import {getAssertion,lockScreen,post} from './unlock.js'
let pendingDialog=-1
let stopShopping
import {localAsk} from './context.js'
import {answer} from './assistant.js'
import {openJournal} from './journal.js'
import {scan,scanWindowMs,cameraStartupMs,listen,speak,parseFare,readFile,voicePack} from './senses.js'
const $=id=>document.getElementById(id),sheet=$('sheet'),action=$('action')
const names={shop:'Demo shop','auto-01':'Ramesh Auto',cafe:'Station Café'}
const money=n=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0})
const date=t=>new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})
const localMode=()=>$('localQR').checked
const online=()=>!localMode()&&navigator.onLine&&!$('offline').checked
const walletReachable=()=>online()||(localMode()&&!$('offline').checked)
const spendingOpts=snapshot=>({pending:snapshot?.pending,online:walletReachable()&&connected,syncedAt:snapshot?.syncedAt??null})
const available=()=>spendRoom(data?.state,spendingOpts(data))
const lang=()=>$('lang').value
const id=()=>crypto.randomUUID()
const defaultStyle=()=>lang()==='hi-IN'?'hi':'en'
const speechLocale=style=>style==='hi'?'hi-IN':'en-IN'
function sayPayment(style,stage,name='',paise=0,done=()=>{}){
 stopAudio?.()
 stopAudio=speak(paymentWords(style,stage,name,paise),speechLocale(style),done)
}
function paymentListen(style,heard,failed,ms=9000,onEnd=()=>{},onBegin=()=>{}){
 // Compare full proposals, since parsing only bare amounts loses command conflicts.
 return listen(speechLocale(style),heard,failed,onBegin,ms,text=>JSON.stringify(paymentIntent(text)),onEnd)
}
function cancelPayment(style){
 close()
 if($('voice').checked)sayPayment(style,'cancel')
}
function conflict(style,message){
 problem(message)
 if($('voice').checked)sayPayment(style,'conflict')
}
let journal,data,locked=false,broken=false,connected=false,seq=0,timer,stopCamera,stopMic,stopAudio,begin,tries=0,recheck
let cancelAuto
const autoPay=autoControls({$,show,button,alt,close,lock,problem,money,available,
 canStart:()=>!!data?.state&&!locked&&!broken&&!data.pending&&walletReachable()&&connected})
function stamp(label){
 const row=document.createElement('div')
 row.className='row'
 row.textContent=label+' · '+Math.round(performance.now()-begin)+' ms'
 $('timings').append(row)
}
function start(){
 begin=performance.now();$('timings').replaceChildren();stamp('Started')
}
function notice(text,label,fn){
 const el=$('notice');el.hidden=!text;el.textContent=text
 if(label){let b=document.createElement('button');b.textContent=label;b.onclick=fn;el.append(b)}
}
function clear(){
 cancelAuto?.();cancelAuto=null
 seq++;action.onpointerdown=null;$('scanFile').onchange=null;stopShopping?.();clearInterval(timer);stopCamera?.();stopMic?.();stopAudio?.()
 stopCamera=stopMic=stopAudio=null
}
function close(){if(!locked){
 clear();sheet.close()
 $('title').textContent='';$('info').textContent='';$('amount').value=''
 $('amount').onkeydown=null;$('amount').oninput=null;$('mic').onclick=null;action.onclick=null
}}
$('close').onclick=close
sheet.oncancel=e=>{e.preventDefault();close()}
function button(text,fn){
 action.disabled=!fn;action.textContent=text;action.onclick=fn||null
}
function alt(text,fn){
 $('back').hidden=false;$('back').textContent=text;$('back').onclick=fn
}
function show(type,title,hint){
 clear()
 for(const key of ['autoSetup','entry','video','qr','back','question','scanUpload']) $(key).hidden=true
 $('type').textContent=type;$('title').textContent=title;$('hint').textContent=hint
 $('info').textContent='';button('Done',close)
 if(!sheet.open)sheet.showModal()
 return seq
}
function tab(key){
 for(const el of document.querySelectorAll('section'))el.hidden=el.id!==key
 for(const b of document.querySelectorAll('[data-tab]'))b.classList.toggle('selected',b.dataset.tab===key)
 if(key==='lab')post('/api/health').then(({audit,bank,paused,reconciled,health})=>{
    $('health').textContent=(paused?'Spending paused':'Passkey required')+' · '+(bank.liveTransfers?'Connected':'Bank disconnected')+'\nToday · '+audit.today.paid+' payments · '+audit.today.funded+' top-ups · '+audit.today.declined+' declines'+(reconciled?' · Ledger balanced':' · Check ledger')
    $('health').textContent+='\n'+(health.level==='ok'?health.completedDebits+' confirmed debits · All time':health.summary+' '+health.nextAction)
 }).catch(()=>{$('health').textContent='Check unavailable. No live transfers.'})
 window.scrollTo(0,0)
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab))
$('all').onclick=()=>tab('activity')
function receipt(r,fresh=false,style=defaultStyle()){
 show('DEMO RECEIPT',fresh?'Payment complete':'Payment details',names[r.merchant]+' · '+date(r.at))
 $('info').textContent=(r.autoPaid?'Auto-pay · Test wallet\n':'')+'Wallet debit   −'+money(r.amount)+(r.paired?'\nTest shop credit   +'+money(r.amount):'')+'\nDemo credits only. No money transferred.\nReference   '+r.id
 if(fresh&&$('voice').checked)sayPayment(style,'paid',names[r.merchant],r.amount)
}
function block(){
 broken=true;locked=false;close();render()
 notice('Wallet locked. Storage failed or another tab changed the journal. Reload to check your balance before trying again.','Reload',()=>location.reload())
}
function render(){
 const s=data?.state,p=data?.pending,d=data?.draft,live=walletReachable()&&connected
 $('sync').textContent=live?(localMode()?'Local QR':'Online'):'Offline';$('sync').classList.toggle('warn',!live)
 $('balanceLabel').textContent=p?'Last confirmed':live?'Wallet balance':'Last synced balance'
 $('balance').textContent=s&&!broken?money(s.balance):'—'
 $('available').textContent=s&&!broken&&live&&!p?'Up to '+money(available())+' per payment now':''
 $('spent').textContent=s?money(s.spent)+' of ₹300 spent today':'₹300 daily limit'
 for(const k of ['shop','add','auto','cafe','scan','file'])$(k).disabled=broken||locked||!s||!!p
 $('ask').disabled=locked||!s||broken
 $('speakWallet').disabled=locked||!s||broken||!!p
 $('circle').disabled=locked||broken||!online()||!!p||!s
 $('add').disabled||=!online()
 $('shop').disabled||=localMode()
 $('localQR').disabled=broken||locked||!!p||$('offline').checked
 $('sync').disabled=broken||locked
 $('offline').disabled=locked
 $('close').disabled=locked
 autoPay.display()
 if(!s)return
 $('storage').textContent='Encrypted local journal · Last sync '+date(data.syncedAt)
 const items=[...s.receipts,...s.loads].sort((a,b)=>b.at-a.at)
 for(const key of ['recent','rows']){
  const target=$(key);target.replaceChildren()
  for(const r of items.slice(0,key==='recent'?3:items.length)){
   const el=document.createElement(r.merchant?'button':'div')
   el.className='row'
   const label=document.createElement('span'),detail=document.createElement('small'),value=document.createElement('b')
   label.textContent=r.merchant?names[r.merchant]:'Credits added'
   detail.textContent=(r.autoPaid?'Auto-pay · ':'')+date(r.at);label.append(detail)
   value.textContent=(r.merchant?'−':'+')+money(r.amount)
   el.append(label,value);if(r.merchant)el.onclick=()=>receipt(r)
   target.append(el)
  }
  if(!items.length)target.textContent='₹500 loaded from your demo bank.'
 }
 if(p){
  notice((p.merchant==='fund'?'Top-up':names[p.merchant])+' · '+money(p.amount)+' pending. Do not repeat.'+(p.merchant==='fund'?'':'\nEstimated remaining '+money(s.balance-p.amount))+'\nLast sync '+date(data.syncedAt),walletReachable()?'Check status':'Reconnect',reconnect)
 }else if(d)notice('Draft · '+names[d.merchant]+' · '+money(d.amount)+' · Nothing sent.',walletReachable()?'Review again':'Reconnect',()=>walletReachable()?review({...d,manual:true}):reconnect())
 else if(!live)notice('Offline · Last confirmed '+date(data.syncedAt)+'. You can save a draft.')
 else if(localMode())notice('Local QR only · Demo credits. Verify the merchant and amount before sending.')
 else notice('')
}
async function save(patch){
 const next={...data,...patch}
 try{await journal.save(next);data=next}catch(e){block();throw e}
}
async function api(op,payload={}){
 if(!walletReachable()||(localMode()&&!['prepare','confirm','auto-confirm','status','state'].includes(op)))throw Error('offline')
 const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(8000)})
 if(res.status===401)lockScreen()
 const out=await res.json()
 if(!res.ok||!out.state)throw Error('unavailable')
 connected=true;autoPay.update(out.allowance);return out
}
function lock(value){locked=value;render()}
async function settle(out,p){
 const entry=[...out.state.receipts,...out.state.loads].find(r=>r.id===p.id)
 if(entry&&(entry.amount!==p.amount||(entry.merchant||'fund')!==p.merchant))throw Error('Mismatch')
 if(entry){
  const pair=out.pair
  if(!pair||pair.id!==p.id||pair.amount!==p.amount||pair.debit?.paise!==-p.amount||pair.credit?.paise!==p.amount||
     pair.debit.account!==(p.merchant==='fund'?'bank':'wallet')||
     pair.credit.account!==(p.merchant==='fund'?'wallet':'merchant:'+(p.merchant==='shop'?p.quote?.seller:p.merchant)))throw Error('Unverified posting pair')
  entry.paired=pair.origin==='posted'
 }
 if(!entry&&out.status!=='declined')return false
 await save({state:out.state,syncedAt:Date.now(),pending:null,draft:null})
 return entry||null
}
async function sync(){
 const recovering=sheet.open&&seq===pendingDialog&&!!data?.pending
 if(locked||broken||!data||(sheet.open&&!recovering))return
 if(recovering)button('Checking status…')
 clearTimeout(recheck)
 const p=data.pending
 lock(true)
 let resolved
 try{
  const out=await api(p?'status':'state',p?{id:p.id}:{})
  if(p)resolved=await settle(out,p)
  else await save({state:out.state,syncedAt:Date.now()})
 }catch{connected=false}
 if(broken)return
 lock(false)
 if(recovering&&sheet.open&&seq===pendingDialog){
  if(resolved){
   if(resolved.merchant)receipt(resolved,true)
   else show('DEMO BANK','Credits added',money(resolved.amount)+' confirmed.')
  }else if(resolved===null)problem('The payment was declined. Reservation released.')
  else button('Check status',()=>{close();reconnect()})
 }
 if(!data.state)notice('Connect to the wallet server once to load your demo credits.','Retry',sync)
 if(resolved)notice('Confirmed once · '+money(p.amount)+' · '+(names[p.merchant]||'Top-up'),resolved.merchant?'Receipt':'Activity',()=>resolved.merchant?receipt(resolved):tab('activity'))
 if(resolved===null)notice('Transfer declined. Reservation released.')
 if(data.pending&&walletReachable()&&tries++<4)recheck=setTimeout(sync,1500*2**tries)
}
function reconnect(){
 $('offline').checked=false;localStorage.removeItem('demoOffline');tries=0;sync()
}
$('sync').onclick=reconnect
$('localQR').onchange=async e=>{
 const enabled=e.target.checked
 if(!e.isTrusted||locked||broken||data?.pending||$('offline').checked){e.target.checked=!enabled;return}
 lock(true)
 try{
  const reply=await post('/api/local-mode',{enabled})
  if(!reply.ok||reply.localQR!==enabled)throw Error('Unavailable')
  connected=false
 }catch{
  e.target.checked=!enabled
  lock(false)
  return notice('Cannot confirm the local connection. Reload before paying.','Reload',()=>location.reload())
 }
 lock(false);await sync()
}
$('offline').onchange=()=>{
 localStorage.setItem('demoOffline',$('offline').checked?'1':'0')
 if(walletReachable())reconnect();else render()
}
window.addEventListener('online',()=>{tries=0;sync()})
window.addEventListener('offline',()=>{if(!locked)close();render()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!locked)close()})
function problem(msg){
 show('REVIEW REQUIRED','Payment stopped',msg)
}
async function transfer(p,token,phone=false,style=defaultStyle(),automatic=false){
 const permitted=()=>walletReachable()&&(!localMode()||(['auto-01','cafe'].includes(p.merchant)&&!p.invoice))
 if(locked||broken||!permitted())return problem('Reconnect and review again.')
 const funding=p.merchant==='fund'
 if(automatic&&(funding||p.merchant==='shop'||document.hidden||!autoPay.active()))return problem('Auto-pay unavailable. Nothing sent.')
 let assertion
 if(!automatic){
 lock(true);show('VERIFY','Approve '+money(p.amount),funding?'Add test credits':p.merchant==='shop'?p.quote.store+' · '+p.quote.etaMinutes+' min · demo order':names[p.merchant])
 button('Waiting for passkey…')
 try{
  assertion=await getAssertion(p)
  if(!permitted()||document.hidden)throw Error('Stopped')
  stamp('Passkey returned')
 }catch{
  lock(false)
  return problem('Could not verify in time or approval was cancelled. Nothing was sent for payment.')
 }
 }else lock(true)
 show('PROCESSING','Checking…','Please wait for a confirmed result.')
 button('Checking…');stamp('Approval')
 const wait=setTimeout(()=>{$('hint').textContent='Still checking. Do not repeat this transfer.'},2000)
 try{
  await save({pending:p,draft:null});stamp('Reservation stored')
  if(automatic&&(!permitted()||document.hidden)){
   await save({pending:null})
   return problem('Auto-pay stopped before submission.')
  }
  const out=await api(automatic?'auto-confirm':funding?'fund':'confirm',{id:p.id,assertion})
  if(!funding&&$('lost').checked&&out.ok){
   $('lost').checked=false;$('offline').checked=true;localStorage.setItem('demoOffline','1')
   throw Error('Simulated lost reply')
  }
  stamp('Server result')
  const r=await settle(out,p)
  if(r===false)throw Error('Pending')
  if(!r)problem(out.error||'Transfer declined.')
  else if(funding)show('DEMO BANK','Credits added',money(r.amount)+' transferred to your wallet.')
  else receipt(r,true,style)
  stamp('Result displayed')
 }catch{
  if(!broken){
   connected=false
   pendingDialog=show('AWAITING CONFIRMATION','Transfer pending','Do not pay again. Check the original reference when you reconnect.')
   if($('voice').checked)sayPayment(style,'pending')
   $('info').textContent=p.id
   button('Check status',()=>{close();reconnect()})
  }
 }finally{clearTimeout(wait);if(!broken){lock(false);if(data.pending&&walletReachable()){tries=0;recheck=setTimeout(sync,2500)}}}
}
// Wait for a successful spoken readback if voice was enabled. Screen-only
// mode still shows the full cancellation window. No background scheduling.
function countdown(p,verified,rule,style,manual){
 const turn=show('AUTO-PAY · TEST CREDITS',verified.name,'Check the payee and amount.')
 $('info').textContent=money(p.amount)+' · Wallet after payment '+money(data.state.balance-p.amount)
 const current=()=>turn===seq&&!document.hidden&&walletReachable()&&!locked
 cancelAuto=()=>{if(walletReachable())post('/api/autopay-cancel',{id:p.id}).catch(()=>{})}
 function cancel(){
  if(turn!==seq)return
  show('AUTO-PAY','Payment cancelled','Nothing was sent. Your allowance is unchanged.')
  if($('voice').checked)sayPayment(style,'cancel')
 }
 button('Cancel payment',cancel)
 const beginCountdown=()=>{
  if(!current())return
  const until=performance.now()+rule.delayMs
  const end=Math.min(rule.expires,verified.expires)
  function tick(){
   if(!current()||Date.now()>=end||performance.now()>until+1200){
    if(turn===seq)cancel()
    return
   }
   const left=Math.ceil((until-performance.now())/1000)
   if(left>0){$('hint').textContent='Paying '+money(p.amount)+' automatically in '+left+'s.';return}
   cancelAuto=null
   clearInterval(timer)
   transfer(p,null,false,style,true)
  }
  tick()
  if(current())timer=setInterval(tick,175)
 }
 if(!$('voice').checked)return beginCountdown()
 const msg=style==='hi'?verified.name+' को '+money(p.amount)+'। पाँच सेकंड में ऑटो पे।':
  style==='mix'?verified.name+' ko '+money(p.amount)+'. Paanch second mein auto-pay.':
  verified.name+', '+money(p.amount)+'. Auto-pay in five seconds.'
 stopAudio=speak(msg,speechLocale(style),ok=>{
  if(!current())return
  const pause=message=>{
   if(!current())return
   clearInterval(timer);stopMic?.()
   $('hint').textContent=message+' Auto-pay stopped. Review manually or cancel.'
   alt('Review manually',()=>{if(current()){cancelAuto=null;manual()}})
  }
  if(!ok)return pause('Audio unavailable.')
  $('hint').textContent='Checking voice cancellation…'
  // The browser must confirm capture has started. A request to use the
  // microphone is insufficient, including while permissions are pending.
  let started=false
  stopMic=listen(speechLocale(style),cancel,()=>pause('Voice cancellation unavailable.'),
   cancel,9500,parseFare,()=>{},()=>{
    if(started||!current())return
    started=true;beginCountdown()
   })
 })
}
let circleActive=false
function circleState(result){
 if(!result?.ok||result.simulation!==true||result.live!==false||typeof result.linked!=='boolean')throw Error('Unknown status')
 circleActive=result.linked
 $('circle').textContent=circleActive?'Circle demo · '+money(result.remaining)+' left':'UPI Circle · Demo'
}
$('circle').onclick=async()=>{
 if(locked||broken||!online()||data?.pending)return
 lock(true)
 let state
 try{state=await post('/api/circle-state');circleState(state)}
 catch{return problem('Cannot verify Circle status. Reconnect to the local wallet.')}
 finally{lock(false)}
 const wasLinked=circleActive
 if(wasLinked){
  show('UPI CIRCLE · SIMULATION','Test glasses linked',money(state.remaining)+' left in the delegation. Demo bank balance '+money(state.balance)+'.')
 }else{
  show('UPI CIRCLE · SIMULATION','Link test glasses?','Allow up to ₹200 total for five minutes from a separate ₹500 test bank. Each QR payment needs a click. No real bank is connected.')
 }
 if(state.last)$('info').textContent='Last Circle payment · '+names[state.last.merchant]+' · '+money(state.last.amount)+'\nReference '+state.last.id
 button(wasLinked?'Revoke delegation':'Link test glasses',async e=>{
  if(!e.isTrusted||locked||!online()||document.hidden)return
  lock(true);button('Checking…')
  try{
   if(wasLinked){
    const result=await post('/api/circle-revoke')
    circleState(result)
    if(circleActive)throw Error()
    show('UPI CIRCLE · SIMULATION','Delegation revoked','Test glasses can no longer spend from the demo bank.')
   }else{
    const {options}=await post('/auth/circle')
    const assertion=await SimpleWebAuthnBrowser.startAuthentication({optionsJSON:options})
    if(!online()||document.hidden)throw Error()
    circleState(await post('/api/circle-link',{assertion}))
    if(!circleActive)throw Error()
    show('UPI CIRCLE · SIMULATION','Circle demo linked','Scan a test merchant QR or try Station Café. Wallet credits stay separate.')
   }
  }catch{problem('Circle change unconfirmed. Reopen Circle to check.')}
  finally{lock(false)}
 })
}
async function circleReview({merchant,amount,fixed,invoice},style){
 if(!online()||invoice||!['auto-01','cafe'].includes(merchant))return problem('Circle needs an online test merchant. No payment sent.')
 lock(true);show('UPI CIRCLE · SIMULATION','Checking merchant…','Using the separate test bank.')
 button('Checking…')
 let q
 try{
  q=await post('/api/circle-prepare',{merchant,amount,fixed:!!fixed})
  if(!q.ok||!q.id||q.name!==names[merchant]||q.amount!==amount||!online()||document.hidden)throw Error()
 }catch{return problem('Circle review unavailable. Check delegation, amount and recent payments. Nothing sent.')}
 finally{lock(false)}
 const turn=show('UPI CIRCLE · SIMULATION',q.name,'Pay '+money(amount)+' from the Circle demo bank? Wallet credits stay unchanged.')
 alt('Cancel',close)
 const arm=()=>button('Pay '+money(amount),async e=>{
  if(!e.isTrusted||locked||seq!==turn||document.hidden||!online())return
  lock(true);button('Checking…')
  try{
   const receipt=await post('/api/circle-pay',{id:q.id})
   if(!receipt.ok||!receipt.paid||receipt.id!==q.id||!Number.isSafeInteger(receipt.balance))throw Error()
   circleState(receipt)
   show('UPI CIRCLE · SIMULATION','Circle demo paid',q.name+' · '+money(amount)+' in test credits only.')
   $('info').textContent='Demo bank balance '+money(receipt.balance)+'\nReference '+q.id
  }catch{problem('Circle payment unconfirmed. Reopen Circle to check the last payment. Never resend while uncertain.')}
  finally{lock(false)}
 })
 if($('voice').checked){
  button('Reading details…')
  sayPayment(style,'review',q.name,amount,ok=>{
   if(turn!==seq)return
   if(ok)arm()
   else button('Review on this device',arm)
  })
 }else arm()
}
async function review(d,style=defaultStyle(),spoken=null){
 if(locked||broken||data.pending)return
 if(circleActive)return circleReview(d,style)
 let {merchant,amount}=d
 const invoice=d.invoice
 if(invoice&&!online())return problem('Reconnect to verify this one-use bill. Nothing sent.')
 if(!invoice&&(!['auto-01','cafe'].includes(merchant)||!(amount>0)))return problem('Check the merchant and amount.')
 const p=invoice?{id:id(),invoice}:{id:id(),merchant,amount,fixed:d.fixed===true}
 const ticket=show('PAYMENT','Checking details…',invoice?'Verifying merchant and bill.':names[merchant]+' · '+money(amount))
 button('Please wait');lock(true)
 let out
 try{
  // An interrupted setup, a stale tab or a saved draft cannot silently opt in.
  out=await api('prepare',d.manual||!autoPay.active()?{...p,manual:true}:p)
  await save({state:out.state,syncedAt:Date.now(),draft:null})
 }catch{
  if(broken)return
  if(invoice||d.fixed){lock(false);return problem('Cannot verify this bill. Check the connection, expiry and payment status. Nothing sent.')}
  connected=false
  await save({draft:d})
  lock(false)
  show('OFFLINE','Draft saved','Nothing was sent for payment. Review again when connected.')
  return
 }
 lock(false)
 if(ticket!==seq||document.hidden||!walletReachable())return close()
 if(!out.ok||!out.prepared)return problem(out.error||'Start a new review.')
 const verified=out.recipient
 if(!verified||!['auto-01','cafe'].includes(verified.id)||verified.name!==names[verified.id]||
    !Number.isSafeInteger(verified.amount)||verified.amount<=0||!Number.isFinite(verified.expires)||verified.expires<=Date.now()||
    (!invoice&&(verified.id!==merchant||verified.amount!==amount)))return problem('Payee or amount could not be verified. No payment sent.')
 if(spoken!=null&&spoken!==verified.amount)return conflict(style,'Spoken amount differs from this bill. No payment sent.')
 if(invoice){
  merchant=p.merchant=verified.id
  amount=p.amount=verified.amount
 }
 stamp('Payee and limits checked')
 const phone=amount>20000
 if(phone){problem('Over ₹200 requires phone verification. Test wallet cannot approve.');return}
 if(out.recent){
  const previous=out.recent
  if(previous.amount!==amount||previous.merchant!==merchant||typeof previous.id!=='string')return problem('Check the original receipt.')
  const warning=style==='hi'?verified.name+' को '+money(amount)+' अभी भेजे थे। रसीद देखें?':
   style==='mix'?verified.name+' ko '+money(amount)+' abhi bheje. Receipt dekhein?':
   verified.name+', '+money(amount)+' just paid. Check receipt?'
  const choice=show('POSSIBLE REPEAT','Recently paid',warning)
  if($('voice').checked)stopAudio=speak(warning,speechLocale(style),()=>{})
  button('Check receipt',()=>receipt(previous))
  alt('New payment',e=>{
   if(!e.isTrusted||seq!==choice||locked||document.hidden)return
   if(!walletReachable()||Date.now()>=verified.expires)return problem('Review expired. Nothing sent.')
   p.repeatOf=previous.id
   present()
  })
  return
 }
 if(!d.manual&&out.auto&&autoPay.active()&&out.auto.merchant===merchant&&out.auto.payee===verified.name&&
    out.auto.remaining>=amount&&out.auto.delayMs===5000&&out.auto.expires>Date.now()+5000)
  return countdown(p,verified,out.auto,style,present)
 present()
 function present(){
 const turn=show('CONFIRM PAYMENT',verified.name,'Demo payee checked. Confirm the recipient and amount.')
 const amt=document.createElement('strong');amt.textContent=money(amount)
 $('info').append(amt,document.createTextNode('\nBalance after payment   '+money(data.state.balance-amount)))
 if(!d.fixed)alt('Change amount',()=>enter(merchant,amount,'',false,style))
 else alt('Cancel',close)
 let until=null,voiceRound=0
 const again=document.createElement('button')
 again.type='button';again.className='link';again.textContent='Repeat'
 again.onclick=()=>readback()
 if($('voice').checked)$('info').append(document.createElement('br'),again)
 button('Reading details…')
 function arm(ok){
  if(seq!==turn||document.hidden)return
  if(!ok)$('hint').textContent='Review on screen. Audio is off or unavailable.'
  stamp('Approval enabled')
  until??=performance.now()+Math.min(15000,verified.expires-Date.now())
  again.disabled=false
  let pressed=false,interrupting=false
  action.onpointerdown=()=>{pressed=true}
  function update(){
   const left=Math.ceil((until-performance.now())/1000)
   if(left<=0){problem('Approval expired. No payment sent.');return}
   if(interrupting){button('Listening…');return}
   button(('Send '+money(amount))+' · '+left+'s',e=>{
    if(!e.isTrusted||interrupting||turn!==seq||locked||document.hidden||performance.now()>=until||Date.now()>=verified.expires||(e.detail&&!pressed))return
    action.onpointerdown=null
    transfer(p,out.token,phone,style)
   })
  }
  update()
  if(seq!==turn)return
  timer=setInterval(update,250)
  if(ok){
   // One short on-device command window. Words can stop or replay review.
   // Only a new deliberate activation plus a passkey can approve it.
   const round=voiceRound
   $('hint').textContent=paymentWords(style,'click')+' · Repeat / Cancel'
   stopMic=paymentListen(style,heard=>{
    if(seq!==turn||round!==voiceRound||document.hidden)return
    const cmd=paymentIntent(heard)
    if(cmd.action==='cancel')return cancelPayment(style)
    if(cmd.action==='repeat')return readback()
    if(cmd.action==='unknown')return problem('Unclear request. Review again. Nothing sent.')
    if(cmd.amount!=null&&cmd.amount!==amount)
     return conflict(style,d.fixed?'Amount differs from the bill. No payment sent.':'Amount differs. Review the fare again. No payment sent.')
    // Saying “pay” or “send” is never proof of a click.
    interrupting=false;pressed=false;update()
    if(turn!==seq)return
    $('hint').textContent=paymentWords(style,'click')
    sayPayment(style,'click')
   },msg=>{
    if(seq===turn&&round===voiceRound){
     if(msg.startsWith('Ambiguous'))return problem('Two amounts heard. Start again.')
     if(interrupting)return problem('Could not hear the change. Nothing sent.')
     $('hint').textContent='Check the recipient and amount. Tap Repeat to hear them again.'
    }
   },4000,()=>{},()=>{
    if(seq!==turn||round!==voiceRound)return
    interrupting=true;pressed=false;update()
   })
  }
 }
 function readback(){
  if(seq!==turn||document.hidden)return
  if((until!==null&&performance.now()>=until)||Date.now()>=verified.expires)return problem('Approval expired. No payment sent.')
  const round=++voiceRound
  clearInterval(timer);stopMic?.();stopAudio?.()
  action.onpointerdown=null;again.disabled=true
  button('Reading details…')
  sayPayment(style,'review',verified.name,amount,ok=>{
   if(seq!==turn||document.hidden||round!==voiceRound)return
   if(ok)return arm(true)
   again.disabled=false
   $('hint').textContent='Audio failed. Check the payee and amount on this device, or cancel.'
   button('Review on this device',()=>{if(seq===turn)arm(false)})
  })
 }
 if($('voice').checked)readback()
 else arm(false)
 }
}
function enter(merchant,amount=null,msg='',promptVoice=false,style=defaultStyle()){
 const funding=merchant==='fund'
 const turn=show(funding?'DEMO BANK':'PAYMENT',funding?'Add credits':names[merchant],msg||(funding?'Available in demo bank · '+money(data.state.bank):paymentWords(style,'amount')))
 $('entry').hidden=false;$('mic').hidden=funding
 const field=$('amount')
 field.value=amount?String(amount/100):''
 let prompts=0
 const current=()=>seq===turn&&!locked&&!document.hidden
 function accept(text,voice=false){
  if(!current())return
  stopMic?.();stopAudio?.()
  if(!funding){
   const cmd=paymentIntent(text)
   style=dialect(text,style)
   if(cmd.action==='cancel')return cancelPayment(style)
   if(cmd.action==='repeat'||(cmd.action==='pay'&&cmd.amount===null)){
    field.value=''
    if(voice&&prompts++<2)return prompt()
    $('hint').textContent=paymentWords(style,'amount')
    return
   }
   if(!['pay','amount'].includes(cmd.action)||!cmd.amount||cmd.amount>100000){
    field.value=''
    $('hint').textContent=paymentWords(style,'again')
    if(voice&&prompts++<1)prompt('again')
    return
   }
   return review({merchant,amount:cmd.amount},style)
  }
  const n=parseFare(text)
  if(!n){$('hint').textContent='Enter a valid amount from ₹0.01 to ₹500.';return}
  if(n>50000)return problem('Top-ups are limited to ₹500 in test credits.')
  show('SIMULATED TOP-UP','Add '+money(n)+'?','Transfer test credits from Vision Test Bank •••• 4242 to Agentic Wallet.')
  button('Confirm top-up',()=>transfer({id:id(),merchant:'fund',amount:n}))
 }
 function hear(){
  if(!current()||funding)return
  stopAudio?.();stopMic?.();field.value=''
  $('hint').textContent='Listening on this device…'
  stopMic=paymentListen(style,text=>accept(text,true),msg=>{if(current())$('hint').textContent=msg})
 }
 function prompt(stage='amount'){
  $('hint').textContent=paymentWords(style,stage)
  sayPayment(style,stage,'',0,ok=>{
   if(!current())return
   if(ok)hear()
   else $('hint').textContent='Audio unavailable. Enter one amount or tap Speak amount.'
  })
 }
 button(funding?'Review top-up':'Review payment',()=>accept(field.value))
 field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();accept(field.value)}}
 field.oninput=()=>{stopMic?.();stopAudio?.()}
 $('mic').onclick=hear
 if(promptVoice&&!funding&&$('voice').checked)prompt()
 else field.focus()
}
// All external codes stay on-device. Neither their names nor addresses are
// passed to the ledger, stored as drafts, spoken as directives or sent to AI.
function externalCode(q,fare,style=defaultStyle()){
 const errors={
  link:['QR blocked','Link blocked. Ask for a UPI QR.'],
  settings:['QR blocked','Device or contact code. Nothing opened.'],
  other_upi:['QR blocked','Only one-time UPI payments can be previewed.'],
  misleading_upi:['QR blocked','Suspicious instructions or claims. Never share a PIN or OTP.'],
  paytm_link:['Paytm link detected','Link blocked. Ask for a standard UPI QR.'],
  invalid_upi:['Check this UPI code','The payment details are missing or ambiguous. Ask for a fresh UPI QR.'],
  multiple:['More than one QR','Cover the other codes and scan just one.'],
  image_format:['Choose another image','Use a clear PNG, JPEG or WebP with one complete QR.'],
  oversized:['Image too large','Crop to one QR. Use a picture under 8 MB and 16 megapixels.'],
  no_code:['No QR found','Move closer or crop the picture to one complete QR with a white border.'],
  unsupported:['QR blocked','Unsupported code. Nothing opened or paid.']
 }
 if(q.kind!=='upi'){
  const [title,msg]=errors[q.kind]||errors.unsupported
  show('SCAN RESULT',title,msg)
  if($('voice').checked)stopAudio=speak(title+'. '+msg,lang(),()=>{})
  return
 }
 const fixed=q.amount!==null,conflict=fixed&&fare!=null&&fare!==q.amount
 const amount=q.amount??fare
 const warning='Unverified payee. Agentic Wallet cannot transfer money to this QR.'
 const note=conflict?'Spoken amount differs from the QR. Check with the merchant.':amount?'Preview only. No payment sent.':'Say or type an amount to preview.'
 const turn=show('UPI · READ ONLY','UPI QR detected',note)
 const label=q.name?'Unverified QR label · '+q.name+'\n':''
 $('info').textContent=label+'UPI ID · '+q.address+'\n'+(amount?(fixed?'QR amount':'Entered amount')+' · '+money(amount)+'\n':'')+warning
 const prompt=conflict?paymentWords(style,'conflict'):
  style==='hi'?'यूपीआई कोड। नाम की पुष्टि नहीं हुई। '+(amount?money(amount)+'। पैसे नहीं भेजे।':'रकम बताइए। सिर्फ़ जाँच के लिए।'):
  style==='mix'?'UPI code. Payee verify nahi hua. '+(amount?money(amount)+'. Paise nahi bheje.':'Preview ke liye amount boliye.'):
  amount?'UPI code. '+money(amount)+'. Unverified. No payment sent.':'UPI code. Unverified. Say the amount for a preview.'
 if(!amount){
  $('entry').hidden=false;$('mic').hidden=false
  const field=$('amount')
  field.value=''
  let reprompted=false
  function next(raw,voice=false){
   if(seq!==turn)return
   const cmd=paymentIntent(raw)
   if(cmd.action==='cancel')return cancelPayment(style)
   style=dialect(raw,style)
   if(voice&&!reprompted&&(cmd.action==='repeat'||(cmd.action==='pay'&&!cmd.amount))){
    reprompted=true
    return sayPayment(style,'amount','',0,ok=>{if(ok)hear()})
   }
   const n=cmd.amount
   if(!n){$('hint').textContent='Say a single amount or type it below.';return}
   externalCode(q,n,style)
  }
  function hear(){
   if(seq!==turn)return
   stopMic?.();stopAudio?.()
   stopMic=paymentListen(style,raw=>next(raw,true),()=>{if(seq===turn)$('hint').textContent='Type an amount to preview. No payment will be sent.'})
  }
  field.oninput=()=>{stopMic?.();stopAudio?.()}
  field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();next(field.value)}}
  $('mic').onclick=hear
  button('Preview amount',()=>next(field.value))
  if($('voice').checked)stopAudio=speak(prompt,speechLocale(style),ok=>{if(ok)hear()})
 }else if($('voice').checked)stopAudio=speak(prompt,speechLocale(style),()=>{})
}
function picked(q,fare=null,style=defaultStyle()){
 if(!q)return externalCode({kind:'no_code'})
 if(q.kind){stamp('External QR checked locally');return externalCode(q,fare,style)}
 if(q.invoice){stamp('Bill code decoded');return review({...q,fixed:true},style,fare)}
 stamp('QR decoded')
 if(q.amount&&fare!=null&&fare!==q.amount)return conflict(style,'Spoken fare differs from the QR total. Check the code.')
 if(q.amount||fare)return review({...q,amount:q.amount||fare,fixed:!!q.amount},style,fare)
 enter(q.merchant,null,'',true,style)
}
async function importCode(input,fare=null,style=defaultStyle(),expires=Infinity){
 const file=input.files[0];if(!file)return
 input.value=''
 const turn=show('QR IMPORT','Reading code…','Processed on this device.')
 const q=await readFile(file)
 if(seq!==turn||document.hidden)return
 if(performance.now()>=expires)return problem('Scan or amount expired. Start again.')
 picked(q,fare,style)
}
function startScan(fare=null,style=defaultStyle(),command=false){
 if(locked||broken||!data?.state||data.pending)return problem('Check the current payment status before starting another.')
 start()
 const ticket=show('LOCAL SCAN','Scan a QR',paymentWords(style,'scan'))
 const started=performance.now()
 let expires=started+cameraStartupMs+scanWindowMs
 const valid=()=>seq===ticket&&!document.hidden
 function fresh(){
  if(!valid())return false
  if(performance.now()<expires&&(fare===null||performance.now()-started<30000))return true
  problem('Scan or amount expired. Start again.');return false
 }
 $('scanUpload').hidden=false
 $('scanFile').onchange=e=>{if(fresh())importCode(e.target,fare,style,fare===null?expires:Math.min(expires,started+30000))}
 $('video').hidden=false;button('Cancel',close)
 if(command&&$('voice').checked)sayPayment(style,'scan')
 stopCamera=scan($('video'),q=>{if(fresh())picked(q,fare,style)},msg=>{
  if(!valid())return
  clearInterval(timer)
  // Never carry an earlier spoken amount into a second capture.
  fare=null
  expires=performance.now()+scanWindowMs
  $('video').hidden=true
  $('hint').textContent=msg+' Retry or choose an image. Any previous amount has been cleared.'
  button('Scan again',()=>startScan(null,style))
 },end=>{
  if(!valid())return
  expires=end
  function countdown(){
   if(!valid())return
   // Drop stale spoken amounts without treating a mismatch as permission.
   if(fare!==null&&performance.now()-started>=30000){
    stopCamera?.()
    clearInterval(timer)
    $('video').hidden=true
    $('scanUpload').hidden=true
    $('hint').textContent='Spoken amount expired. Scan again and check the total.'
    button('Scan again',()=>startScan(null,style))
    return
   }
   const remaining=Math.min(end,fare===null?end:started+30000)-performance.now()
   action.textContent='Cancel · '+Math.max(0,Math.ceil(remaining/1000))+'s'
  }
  countdown()
  timer=setInterval(countdown,1000)
 })
}
$('scan').onclick=()=>startScan()
$('file').onchange=e=>{start();importCode(e.target)}
let questions=0,lookups=0
function questionTrace(ended){
 // Quotas include cancelled or failed lookups. Never retain utterances or destinations.
 const started=ended??performance.now(),row=document.createElement('li')
 const index=++questions
 let route='On device',time='',audio='',request=''
 $('turnLog').prepend(row)
 if($('turnLog').children.length>60)$('turnLog').lastChild.remove()
 function update(){
  row.textContent='#'+index+' · '+route+request+time+audio+' · ₹0'
  $('turnCost').textContent=questions+' questions · '+lookups+' external lookups · ₹0 API spend'
 }
 const elapsed=()=>Math.max(0,Math.round(performance.now()-started))
 update()
 return {
  route(name){route=name;update()},
  sent(){request=' · 1 GET';lookups++;update()},
  ready(){time=' · reply '+elapsed()+' ms';update()},
  playing(){audio=' · '+(ended!=null?'speech end':'text')+' to audio '+elapsed()+' ms';update()}
 }
}
function showWeather(intent,trace){
 const turn=show('PUBLIC LOOKUP','Weather in '+intent.city,'Only the city centre is shared with Open-Meteo. No location permission or chat history.')
 const current=()=>seq===turn&&!document.hidden
 const language=speechLocale(intent.style)
 const answer=text=>{
  if(!current())return
  $('info').textContent=text;button('Done',close)
  trace.ready()
  if($('voice').checked)stopAudio=speak(text,language,()=>{},trace.playing)
 }
 async function lookup(){
  if(!current())return
  button('Checking…')
  const live=online()
  if(live){
   if(lookups>=15)return answer('Session limit reached. No request sent.')
   trace.route('Open-Meteo');trace.sent()
  }else trace.route('Offline')
  const result=await fetchWeather(intent,{online:live})
  if(!current())return
  $('hint').textContent=result.ok?'Current conditions · public city centre':'No verified live result.'
  answer(result.answer)
  if(result.ok){
   const source=document.createElement('a')
   source.href='https://open-meteo.com/';source.target='_blank';source.rel='noopener noreferrer'
   source.textContent='Weather data by Open-Meteo'
   $('info').append(document.createElement('br'),source)
  }
 }
 if(!online())return void lookup()
 trace.route('Consent requested')
 button('Check weather',e=>{if(e.isTrusted)void lookup()})
 alt('Cancel',close)
}
function askWallet(immediate=false,initial=''){
 const turn=show('ON DEVICE','Ask my wallet','Say Pay, send money, or ask about a payment.')
 $('question').hidden=false
 const query=$('query');query.value=''
 let ended=null,request=0
 async function reply(text){
  if(seq!==turn||locked||!text?.trim())return
  stopMic?.();stopAudio?.();query.value=''
  const version=++request
  const trace=questionTrace(ended);ended=null
  const weather=weatherIntent(text)
  if(weather)return showWeather(weather,trace)
  const command=paymentIntent(text)
  const style=dialect(text,defaultStyle())
  if(command.action==='cancel'){trace.route('Cancel');trace.ready();return cancelPayment(style)}
  if(command.action==='pay'){trace.route('Scan');trace.ready();return startScan(command.amount,style,true)}
  if(command.action==='amount'){
   $('info').textContent='Say Pay with the amount or scan a QR first.'
   trace.ready();return
  }
  const route=understand({},text)
  if(route.next==='scan'){trace.route('Scan');trace.ready();return startScan(null,style,true)}
  if(wantsSearch(text)&&route.next!=='wallet'){
   trace.route('Product search');trace.ready()
   if($('shop').disabled||!online())return problem('Reconnect for shopping. Only local QR payments are available.')
   return beginSearch(text)
  }
  let snapshot
  try{snapshot=await journal.read()}catch{return block()}
  if(seq!==turn||version!==request)return
  const room=spendingAnswer(text,snapshot.state,spendingOpts(snapshot))
  const reply=room?{intent:'room',answer:room,context:snapshot.context}:localAsk(journal.wallet,text,snapshot)
  if(reply.context!==snapshot.context){
   lock(true)
   try{await save({context:reply.context})}catch{return}finally{lock(false)}
  }
  const result=reply.intent==='balance'?answer(text,data,lang()==='hi-IN'):reply.answer
  if(seq!==turn||version!==request)return
  trace.route(online()?'On device':'Offline')
  $('info').textContent=result;trace.ready()
  if($('voice').checked)stopAudio=speak(result,/[अ-ह]/.test(result)?'hi-IN':'en-IN',()=>{},trace.playing)
 }
 $('askMic').onclick=()=>{
  stopAudio?.();stopMic?.();$('info').textContent='Listening…'
  ended=null
  stopMic=listen(speechLocale(defaultStyle()),reply,msg=>{if(seq===turn)$('info').textContent=msg},()=>{},9000,
   text=>wantsSearch(text)?meaning({},text):JSON.stringify(paymentIntent(text)),()=>{ended=performance.now()})
 }
 query.oninput=()=>{ended=null;stopMic?.();stopAudio?.()}
 query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();reply(query.value)}}
 button('Ask my wallet',()=>reply(query.value))
 if(initial)void reply(initial)
 else if(immediate)$('askMic').onclick()
}
$('ask').onclick=()=>askWallet()
$('speakWallet').onclick=()=>askWallet(true)
$('auto').onclick=()=>{start();enter('auto-01')}
$('cafe').onclick=()=>{start();picked({merchant:'cafe',amount:8500})}
// Fixture selection is local. Do not collect any real bank details.
function fundingForm(account){
 if(!account.canLoad||account.bankAvailable!==data.state.bank){
  show('TEST ACCOUNT','Funding paused','Check wallet health. If this is an earlier bank link, unlink and link it again.')
 }else if(!account.bankAvailable){
  show('TEST ACCOUNT','No test credits left','No top-up is available. Your existing wallet balance is unchanged.')
 }else enter('fund',null,account.bank+' '+account.masked+' · '+money(account.bankAvailable)+' in test credits. Up to ₹500 per top-up.')
 alt('Unlink test bank',()=>{
  show('TEST ACCOUNT','Unlink test bank?',account.bank+' '+account.masked+'. Your wallet balance stays available.')
  button('Confirm unlink',()=>changeBank('unlink'))
 })
}
async function changeBank(kind){
 if(locked||broken||data?.pending||!online())return
 const proposal={merchant:kind,id:id(),amount:0}
 lock(true)
 show('TEST ACCOUNT','Check your passkey','No money will move.')
 button('Waiting for passkey…')
 try{
  const assertion=await getAssertion(proposal)
  if(!online()||document.hidden)throw Error('Stopped')
  const account=await post('/api/'+kind,{id:proposal.id,assertion})
  if(!account.testOnly||!account.ok||account.linked!==(kind==='link'))throw Error('Not confirmed')
  if(account.linked)fundingForm(account)
  else show('TEST ACCOUNT','Test bank unlinked','Your wallet balance is unchanged.')
 }catch{
  problem('Bank change unconfirmed. Reopen Add credits to check the test account.')
 }finally{lock(false)}
}
$('add').onclick=async()=>{
 if(locked||broken||data?.pending||!online())return
 start()
 const turn=show('TEST ACCOUNT','Checking account…','No real bank is connected.')
 button('Checking…')
 try{
  const account=await post('/api/account')
  if(turn!==seq)return
  if(!account.testOnly||account.pending||!online())return problem('Check the previous top-up before continuing.')
  if(account.linked)return fundingForm(account)
  show('TEST ACCOUNT','Link test bank?',account.bank+' '+account.masked+' · 24 hours. Linking moves no funds. Each top-up needs a separate passkey approval.')
  button('Link test bank',()=>changeBank('link'))
 }catch{if(turn===seq)problem('Connect to the wallet to check your test account.')}
}
for(const [key,src] of [['code1','auto'],['code2','coffee']])$(key).onclick=()=>{
 show('TEST QR',src==='auto'?'Ramesh Auto':'Station Café · ₹85','Scan from another screen.')
 $('qr').src='/'+src+'.svg';$('qr').hidden=false
}
const beginSearch=installShopping({show,button,alt,api,transfer,start,online,available,scanQR:()=>startScan(),walletQuestion:text=>askWallet(false,text),current:()=>seq,lang,money,voice:()=>$('voice').checked,stop:fn=>stopShopping=fn,stamp,close})
$('offline').checked=localStorage.getItem('demoOffline')==='1'
for(const k of ['voice','lang']){
 const prop=k==='lang'?'value':'checked'
 if(localStorage[k])$(k)[prop]=JSON.parse(localStorage[k])
 $(k).onchange=()=>localStorage[k]=JSON.stringify($(k)[prop])
}
function packHint(){
 $('packStatus').textContent='The browser can download the selected language for local recognition. No audio is uploaded.'
}
$('lang').addEventListener('change',packHint)
$('setupSpeech').onclick=async e=>{
 if(!e.isTrusted)return
 const locale=lang()
 $('setupSpeech').disabled=true
 $('packStatus').textContent='Checking local speech…'
 try{
  const state=await voicePack(locale,{install:true})
  if(lang()===locale)$('packStatus').textContent=state==='available'?'Local recognition ready. Tap Speak to pay.':
   state==='downloading'?'Downloading. Check again shortly.':'Local recognition unavailable. Type your payment request.'
 }finally{$('setupSpeech').disabled=false}
}
packHint()
// Cold Chrome voice enumeration may take longer than the user's first tap.
// Warm the local voice catalogue without starting speech or a microphone.
try{globalThis.speechSynthesis?.getVoices()}catch{}
try{
 lock(true);journal=await openJournal();data=await journal.read()
 if(online())try{circleState(await post('/api/circle-state'))}catch{}
 lock(false);await sync()
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
}catch{block()}
