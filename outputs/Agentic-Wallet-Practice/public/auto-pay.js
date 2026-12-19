// The user can only select a known test merchant and a cumulative spending
// allowance. The server enforces both independently on every actual debit.
import {resolveMerchant} from './merchant.js'
import {post} from './unlock.js'
export function autoControls({$,show,button,alt,close,lock,problem,money,available,canStart}){
 let allowance=null,expiration
 const trigger=$('autopay')
 const fresh=()=>allowance&&allowance.expires>Date.now()&&allowance.remaining>0
 function display(){
  trigger.textContent=fresh()?'Auto-pay · '+allowance.payee+' · '+money(allowance.remaining)+' left':'Set up auto-pay'
  trigger.disabled=!canStart()
 }
 function update(next){
  clearTimeout(expiration)
  allowance=next||null
  display()
  if(fresh())expiration=setTimeout(display,allowance.expires-Date.now()+20)
 }
 async function enable(merchant,limit){
  const payee=resolveMerchant(merchant)?.name
  lock(true)
  show('LOCAL TEST WALLET','Verify permission','Use your passkey to enable auto-pay for '+payee+'.')
  button('Verifying…')
  try{
   const offer=await post('/auth/autopay',{merchant,limit})
   if(!payee||offer.merchant!==merchant||offer.payee!==payee||offer.limit!==limit||
    !Number.isSafeInteger(offer.deadline)||offer.deadline>Date.now()+300000||
    offer.expires<=Date.now()||document.hidden)throw Error()
   offer.options.timeout=Math.min(offer.expires-Date.now(),30000)
   const assertion=await SimpleWebAuthnBrowser.startAuthentication({optionsJSON:offer.options})
   if(document.hidden||Date.now()>=offer.expires)throw Error()
   const result=await post('/api/autopay-enable',{assertion})
   if(!result.ok||result.allowance?.merchant!==merchant||result.allowance.remaining!==limit)throw Error()
   update(result.allowance)
   show('LOCAL TEST WALLET','Auto-pay enabled',payee+' only · '+money(limit)+' total. Scan to pay. You have five seconds to cancel each payment.')
  }catch{
   problem('Auto-pay was not confirmed. Refresh the wallet to check before scanning.')
  }finally{lock(false)}
 }
 function setup(){
  show('DEMO CREDITS','Set up auto-pay','Choose one merchant and a total limit for the next five minutes or until you lock.')
  $('autoSetup').hidden=false
  $('autoLimit').value=''
  $('autoMerchant').value=''
  $('autoLimit').placeholder='Up to '+money(available())
  button('Review permission',e=>{
   if(!e.isTrusted||!canStart())return
   const merchant=$('autoMerchant').value,payee=resolveMerchant(merchant)?.name
   const amount=/^(0|[1-9]\d{0,2})(?:\.(\d{1,2}))?$/.exec($('autoLimit').value.trim())
   const limit=amount?Number(amount[1])*100+Number((amount[2]||'').padEnd(2,'0')):0
   if(!payee||limit<1||limit>available()){
    $('hint').textContent='Choose a merchant and a total from ₹0.01 to '+money(available())+'.';return
   }
   show('AUTO-PAY PERMISSION',payee+' · '+money(limit)+' total',
    'Matching scans and demo payments deduct test credits after five seconds. Open fares use the amount you say or enter. No further tap or passkey is required.')
   $('info').textContent='Ends in five minutes or when you lock. You can cancel each payment or turn off auto-pay. No bank top-ups.'
   alt('Cancel',close)
   button('Authorize with passkey',e=>{
    if(e.isTrusted&&canStart()&&!document.hidden)enable(merchant,limit)
   })
  })
 }
 trigger.onclick=e=>{
  if(!e.isTrusted||!canStart())return
  if(!fresh())return setup()
  show('ACTIVE AUTO-PAY',allowance.payee,money(allowance.remaining)+' left of '+money(allowance.limit)+
   '. Ends at '+new Date(allowance.expires).toLocaleTimeString('en-IN')+' or when you lock.')
  alt('Keep enabled',close)
  button('Turn off auto-pay',async()=>{
   lock(true)
   try{
    const result=await post('/api/autopay-revoke')
    if(!result.ok)throw Error()
    update(null);lock(false);close()
   }catch{lock(false);problem('Could not confirm auto-pay is off. Lock the wallet before continuing.')}
  })
 }
 return {display,update,active:()=>!!fresh()}
}
