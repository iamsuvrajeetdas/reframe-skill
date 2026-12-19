// SDK-independent companion for fictional credits. Use only final gestures from
// a paired host. This module does not implement hardware authentication.
import {parseUPI} from './public/upi.js'
import {parseQR} from './public/router.js'
import {instruction} from './public/compare.js'
import {resolveMerchant,isDemoFixedAmount} from './public/merchant.js'
import {dialect,paymentIntent,paymentWords} from './public/payment-voice.js'
const result=action=>({action})
export function demoWalletBridge({ledger,wallet,store,deviceReady,clock=Date.now,newId=()=>crypto.randomUUID()}){
 let active=null, pending=store.read()
 const ready=()=>typeof deviceReady==='function' && deviceReady()===true
 const call=(op,data)=>ledger.request(op,{...data,wallet})
 function speak(details=false){
   active.phase='speaking'
   active.turn=newId()
   const {turn,order:r}=active
   const merchant=r.merchant==='shop'?r.quote.store:active.payee
   if(active.style&&!details){
     return {action:'readback',turn,text:paymentWords(active.style,'review',merchant,r.amount)}
   }
   const eta=r.quote?.etaMinutes
   const item=r.product?.name
   const text=[item,merchant,'₹'+(r.amount/100).toFixed(2),eta&&eta+' minutes',
     details&&r.quote&&'Delivery ₹'+(r.product.delivery/100).toFixed(2),
     details&&'Test wallet only. Daily limit ₹300', 'Click once to approve or cancel.'].filter(Boolean).join('. ')
   return {action:details?'details':'readback',turn,text}
 }
 // Retain only the bounded transaction fields for one fresh prompt. No
 // transcript goes into the pending store, ledger, or approval context.
 function prompt(phase,style,fields,until=clock()+30000){
   const turn=newId()
   active={...fields,style,phase,turn,until}
   return {action:phase==='scan'?'ask_scan':'clarify_amount',turn,text:paymentWords(style,phase)}
 }
 const conflict=style=>({action:'clarify_amount',text:paymentWords(style||'en','conflict')})
 function review(input,style){
   active=null
   pending=store.read()
   if(pending)return result('check_pending')
   if(!ready())return result('device_required')
   let order,payee
   if(input?.kind==='qr'){
     if(input.codes!==undefined&&(!Array.isArray(input.codes)||input.codes.length!==1||input.codes[0]!==input.code))
       return result('unsupported_qr')
     const spoken=input.words===undefined?null:paymentIntent(input.words)
     if(spoken){
       style=dialect(input.words,style||'en')
       if(spoken.action==='cancel')return result('cancelled')
       if(!['pay','amount'].includes(spoken.action))return result('ask_intent')
     }
     if(spoken?.amount!=null&&input.paise!=null&&spoken.amount!==input.paise)return conflict(style)
     const amount=spoken?.amount??input.paise
     if(input.code===undefined&&input.codes===undefined&&spoken?.action==='pay'){
       if(input.online!==true)return result('offline')
       if(amount!=null&&(!Number.isSafeInteger(amount)||amount<=0))return conflict(style)
       return prompt('scan',style,{amount})
     }
     const code=parseQR(input.code)
     if(!code){
       // No review turn, spoken amount override or wallet operation for external QRs.
       const preview=parseUPI(input.code)
       if(!preview)return result('unsupported_qr')
       return {action:preview.kind==='upi'?'preview_upi':'unsupported_qr',preview}
     }
     if(input.online!==true)return result('offline')
     payee=resolveMerchant(code.merchant)?.name
     if(!payee)return result('unsupported_qr')
     if(code.amount!=null&&amount!=null&&code.amount!==amount)return conflict(style)
     if(code.amount!=null&&!isDemoFixedAmount(code.merchant,code.amount))return result('unsupported_qr')
     if(code.amount==null&&amount==null)return prompt('amount',style||'en',{code:input.code,online:input.online})
     const draft={merchant:code.merchant,amount:code.amount??amount,id:newId()}
     if(!Number.isSafeInteger(draft.amount)||draft.amount<=0)return result('clarify_amount')
     const before=clock()
     const p=call('prepare',draft)
     if(!p.ok)return result('declined')
     order={...draft,token:p.token,expires:before+30000}
   }else if(input?.kind==='shop'){
     if(input.online!==true)return result('offline')
     if(!['asap','day'].includes(input.window))return result('ask_deadline')
     if(typeof input.words!=='string'||!input.words.trim())return result('clarify_product')
     const plan=instruction(input.words)
     if(!plan)return result('clarify_product')
     const p=call('propose',{product:input.product,sku:input.sku,window:input.window,plan})
     if(!p.ok||!p.review?.quote)return result('declined')
     order=structuredClone(p.review)
   }else return result('ask_intent')
   if(order.amount>20000)return result('phone_review_required')
   active={order,payee,style,until:order.expires}
   return speak()
 }
 function reconcile(){
   if(!pending)return result('no_pending')
   if(!ready())return result('device_required')
   try{
     const r=call('status',{id:pending.id})
     const row=r.state?.receipts?.find(x=>x.id===pending.id)
     if(r.ok&&r.status==='paid'&&row&&row.amount===pending.amount&&row.merchant===pending.merchant&&row.sku===(pending.sku??null)){
       store.clear(pending.id);pending=null
       return {action:'paid',receipt:row}
     }
     if(r.ok&&r.status==='declined'&&!row){store.clear(pending.id);pending=null;return result('declined')}
   }catch{}
   return result('check_pending')
 }
 function checkTurn(turn){
   if(pending)return result('check_pending')
   if(!active||active.turn!==turn)return result('ignored')
   if(!ready()){active=null;return result('cancelled')}
   if(clock()>=active.until){active=null;return result('expired')}
 }
 function scan(input,turn){
   const stopped=checkTurn(turn)
   if(stopped)return stopped
   if(active.phase!=='scan'){active=null;return result('cancelled')}
   // A captured code cannot override the previously spoken amount.
   return review({kind:'qr',online:input?.online,code:input?.code,codes:input?.codes,paise:active.amount},active.style)
 }
 function voice(words,turn,{online=active?.online}={}){
   const stopped=checkTurn(turn)
   if(stopped)return stopped
   const {phase,style='en',until,order}=active
   const intent=paymentIntent(words)
   if(intent.action==='cancel'){active=null;return {action:'cancelled',text:paymentWords(style,'cancel')}}
   if(online!==undefined&&online!==true){active=null;return result('offline')}
   if(phase==='scan'){
     const amount=intent.amount??active.amount
     if(!['pay','amount','repeat'].includes(intent.action)||active.amount!=null&&amount!==active.amount){
       active=null
       return conflict(style)
     }
     return prompt('scan',style,{amount},until)
   }
   if(phase==='amount'){
     if(intent.action==='repeat'||(intent.action==='pay'&&intent.amount==null))
       return prompt('amount',style,{code:active.code,online},until)
     if(!['pay','amount'].includes(intent.action)){active=null;return conflict(style)}
     return review({kind:'qr',code:active.code,online,words},style)
   }
   if(order?.merchant==='shop')return result('ignored')
   if(intent.action==='repeat')return speak()
   if(!['pay','amount'].includes(intent.action)||intent.amount!=null&&intent.amount!==order.amount){
     active=null
     return conflict(style)
   }
   // Voice never calls event('single') or extends the original deadline.
   return phase==='armed'?{action:'click_required',turn,text:paymentWords(style,'click')}:result('ignored')
 }
 function event(kind,turn){
   const stopped=checkTurn(turn)
   if(stopped)return stopped
   if(kind==='cancel'||kind==='disconnect'){active=null;return result('cancelled')}
   if(kind==='readback_finished'&&active.phase==='speaking'){
     active.phase='armed'
     active.until=Math.min(active.until,clock()+15000)
     return result('armed')
   }
   if(active.phase!=='armed')return result('ignored')
   if(kind==='double')return speak(true)
   if(kind!=='single')return result('ignored')
   const {order,payee,style}=active
   active=null
   if(order.merchant!=='shop'&&(!payee||resolveMerchant(order.merchant)?.name!==payee))
     return result('declined')
   pending={id:order.id,merchant:order.merchant,amount:order.amount,sku:order.sku}
   try{store.save(pending)}catch{pending=null;return result('storage_blocked')}
   const waiting=()=>style?{action:'check_pending',text:paymentWords(style,'pending')}:result('check_pending')
   try{
     const r=call('confirm',{...order,approved:true})
     if(r.status==='declined'&&!r.ok){store.clear(pending.id);pending=null;return result('declined')}
   }catch{return waiting()}
   const outcome=reconcile()
   if(outcome.action==='check_pending')return waiting()
   if(style&&outcome.action==='paid')outcome.text=paymentWords(style,'paid',payee,order.amount)
   return outcome
 }
 const guarded=fn=>(...args)=>{try{return fn(...args)}catch{active=null;return result('unavailable')}}
 return Object.freeze({review:guarded(input=>review(input)),scan:guarded(scan),voice:guarded(voice),event:guarded(event),reconcile})
}
