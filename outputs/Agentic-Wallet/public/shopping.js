import {reviewClicks} from './click-review.js'
import {eligible,quote} from './delivery.js'
import {listings,compare} from './compare.js'
import {classifyFrame,matchCarton} from './capture.js'
import {shoppingTurn} from './shop-intent.js'
import {listen,speak} from './senses.js'

// Voice turns determine a shopping request. Only the backend can issue a review.
// Never pass raw transcripts, labels, or camera bytes to the wallet.
export function installShopping({show,button,alt,api,transfer,start,online,available,current,lang,money,voice,stop,stamp,close}){
 const $=id=>document.getElementById(id)
 const panel=$('shopping'),input=$('utterance'),hint=$('hint'),info=$('info'),mode=$('listenState')
 let turn=0,revision=0,stopAudio,stopMic,cancelReview
 const active=()=>turn===current()&&!document.hidden
 function quiet(){
  revision++;stopMic?.();stopAudio?.()
  stopMic=null;stopAudio=null;mode.textContent=''
 }
 function reset(){
  quiet();cancelReview?.();cancelReview=null
  panel.hidden=true;input.value='';$('productFile').value=''
  input.onkeydown=input.oninput=$('shopMic').onclick=$('productFile').onchange=null
 }
 stop(reset)
 function choice(state){
  const {plan,product,window}=state
  if(!state.needPriority||state.needMatch||!product||!window||!plan)return state.prompt
  const pricePlan={...plan,limit:Math.min(plan.limit,available())}
  delete pricePlan.sort
  const cheap=compare(product,pricePlan,listings,window)[0]
  const fast=compare(product,{...pricePlan,sort:'fastest'},listings,window)[0]
  if(!cheap||!fast||cheap.sku===fast.sku)return state.prompt
  const describe=row=>money(row.amount)+' in '+quote(row,window).etaMinutes+' minutes'
  return 'Demo. '+describe(cheap)+' or '+describe(fast)+'? Say cheapest or fastest.'
 }
 function ask(state={},prompt='What should I find?',speakNow=true){
  turn=show('WALLET','Shopping',prompt)
  const myTurn=turn
  const here=()=>myTurn===current()&&active()
  panel.hidden=false
  function accept(words,photo){
   if(!here())return
   quiet()
   const next=shoppingTurn(state,words,photo)
   if(next.next==='cancel')return close()
   if(next.next==='ready')return shortlist(next)
   return ask(next,choice(next))
  }
  function hear(){
   if(!here())return
   quiet()
   const token=revision
   mode.textContent='Listening…'
   stopMic=listen(lang(),words=>{
    if(token===revision&&here())accept(words)
   },()=>{
    if(token!==revision||!here())return
    mode.textContent='Type your request here if speech is unavailable.'
    manual()
   })
  }
  function manual(){
   if(!here())return
   $('typedFallback').hidden=false
   input.placeholder=state.next==='deadline'?'ASAP or within a day':'Amul Taaza 1 litre within a day'
   button('Continue',()=>{if(input.value.trim())accept(input.value);else hear()})
  }
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(input.value.trim())accept(input.value)}}
  input.oninput=quiet
  $('typeInstead').onclick=()=>{quiet();manual();input.focus()}
  $('shopMic').onclick=hear
  $('productFile').onchange=async e=>{
   const file=e.target.files[0];if(!file||!here())return
   quiet();const token=revision
   const words=input.value
   e.target.value=''
   if(file.size>8000000){hint.textContent='Choose a smaller photo or tell me the product.';manual();return}
   mode.textContent='Checking this image locally…'
   try{
    const r=await classifyFrame(file,{active:true,intent:'shop',consent:true,online:true})
    if(token!==revision||!here())return
    if(r.action!=='search_product')return ask(state,'That looks like a QR. Use Scan a QR to check it.',false)
    const found=await matchCarton(r.data)
    if(token!==revision||!here())return
    if(!found)return ask(state,'I could not identify that image. What is the product and pack size?',false)
    stamp('Local product match')
    accept(words,found)
   }catch{if(token===revision&&here())ask(state,'Please tell me the product and pack size.',false)}
  }
  $('typedFallback').hidden=true
  $('typeInstead').hidden=!voice()
  if(!voice()||!speakNow)manual()
  else{
   button('Speak now',hear)
   const token=revision
   stopAudio=speak(prompt,lang(),()=>{if(token===revision&&here())hear()})
  }
 }
 function shortlist(state){
  const {plan,window,product}=state
  if(!online())return ask(state,'Offline. Reconnect for prices.',false)
  const room=available()
  const bounded={...plan,limit:Math.min(plan.limit,room)}
  const rows=compare(product,bounded,listings.filter(x=>eligible(x,window)),window)
  if(!rows.length){
   if(room<plan.limit&&compare(product,plan,listings,window).length){
    show('WALLET LIMIT','Outside your limit','Available now '+money(room)+'. No order placed.')
    if(voice())stopAudio=speak('Limit '+money(room)+'. No order placed.',lang(),()=>{})
    return
   }
   return ask(state,'No verified offer fits. Change budget or time?')
  }
  stamp('Wallet and offers checked')
  review(state,rows[0],rows.length,bounded)
 }
 async function review(state,best,count,plan){
  const {product,window}=state
  const id=show('DEMO CREDITS','Checking offers…','Confirming seller, stock, total and arrival time.')
  button('Checking…')
  try{
   const {review:r}=await api('propose',{product,plan,window,sku:best.sku})
   if(id!==current()||document.hidden)return
   const expected=quote(best,window)
   if(!expected||r.amount>available()||!r.quote||Object.entries(expected).some(([k,v])=>r.quote[k]!==v)||r.sku!==best.sku||r.amount!==best.amount||r.product.name!==best.name||r.product.store!==best.store)throw Error()
   if(r.phoneRequired)return show('PHONE REVIEW','Approval unavailable','Over ₹200 requires independent verification. No payment sent.')
   const substitute=plan.match==='similar'
   const summary=r.product.store+' · '+money(r.amount)+' delivered · '+r.quote.etaMinutes+' min'
   const ticket=show(substitute?'ALTERNATIVE · DEMO':'EXACT MATCH · DEMO',r.product.name,summary)
   const payment={id:r.id,merchant:'shop',amount:r.amount,sku:r.sku,quote:r.quote,approved:true}
   const until=Math.min(r.expires,Date.now()+15000)
   const valid=()=>current()===ticket&&!document.hidden&&online()&&Number.isFinite(until)&&Date.now()<until
   const expired=()=>{if(current()===ticket&&!document.hidden)show('EXPIRED','Review again','No payment sent.')}
   const restart=()=>ask(state,'What should I change?')
   alt('Change request',restart)
   function arm(){
    if(!valid())return expired()
    const label='Approve '+money(r.amount)+' in demo credits'
    const action=$('action'),details=document.createElement('button')
    details.type='button';details.className='link';details.textContent='Double-click for details'
    info.append(details)
    button(label,()=>{})
    function explain(done){
     const detail=count+' eligible demo '+(count===1?'offer':'offers')+'. '+r.product.store+' · '+r.quote.etaMinutes+' minutes. Delivery '+money(r.product.delivery)+'. Total '+money(r.amount)+'.'
     hint.textContent=detail+' No payment sent. Click once again to approve.'
     const finish=()=>{
      done()
      if(valid()){action.disabled=false;details.disabled=false;action.textContent=label}
     }
     if(!voice())return finish()
     action.disabled=true;details.disabled=true;action.textContent='Reading details…'
     stopAudio=speak(detail+' Click again to approve.',lang(),finish)
    }
    cancelReview=reviewClicks({action,details,valid,expired,explain,confirm:()=>transfer(payment,r.token,r.phoneRequired)})
   }
   button('Reading back…')
   if(voice())stopAudio=speak((substitute?'Alternative. ':'')+r.product.name+', '+r.product.store+', '+money(r.amount)+', '+r.quote.etaMinutes+' minutes. Demo. Click to approve.',lang(),ok=>{
    if(!valid())return expired()
    if(ok)return arm()
    hint.textContent=summary+' · Audio unavailable. Check these details on this device.'
    button('Review on this device',arm)
   })
   else arm()
  }catch{if(id===current())show('REVIEW REQUIRED','Could not verify offer','No payment sent. Check limits, stock and connection.')}
 }
 $('shop').onclick=()=>{start();ask()}
}
