import {reviewClicks} from './click-review.js'
import {eligible,quote} from './delivery.js'
import {listings,compare,labels} from './compare.js'
import {classifyFrame,matchCarton} from './capture.js'
import {post} from './unlock.js'
import {understand,meaning} from './shop-intent.js'
import {listen,speak} from './senses.js'

// Voice turns determine a shopping request. Only the backend can issue a review.
// Only a QR-free thumbnail goes to the local photo reader. The ledger gets structured proposals.
export function installShopping({show,button,alt,api,transfer,start,online,available,current,lang,money,voice,stop,stamp,close,scanQR,walletQuestion}){
 const $=id=>document.getElementById(id)
 const panel=$('shopping'),input=$('utterance'),hint=$('hint'),info=$('info'),mode=$('listenState')
 let turn=0,revision=0,stopAudio,stopMic,cancelReview,releasePhoto,copyExpiry
 const active=()=>turn===current()&&!document.hidden
 function quiet(){
  revision++;stopMic?.();stopAudio?.();releasePhoto?.();releasePhoto=null
  stopMic=null;stopAudio=null;mode.textContent=''
 }
 function reset(){
  quiet();cancelReview?.();cancelReview=null
  clearTimeout(copyExpiry)
  $('copyPhoto').hidden=true;$('copyPhoto').onclick=null
  panel.hidden=true;$('research').hidden=true;input.value='';$('productFile').value=''
  $('photoCamera').onclick=null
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
 function ask(state={},prompt='What should I find?',speakNow=true,picture=null){
  turn=show('WALLET','Shopping',prompt)
  const myTurn=turn
  const here=()=>myTurn===current()&&active()
  panel.hidden=false
  $('research').hidden=!state.research||!online()
  if(state.research&&online())info.textContent='For a wider search, open Gemini and attach the product photo. Only verified demo offers can be paid here.'
  // Keep just a short-lived, resized photo. Copy only on a separate user gesture.
  if(picture&&state.research&&online()&&navigator.clipboard?.write&&window.ClipboardItem){
   const copy=$('copyPhoto')
   copy.hidden=false
   const release=()=>{copy.hidden=true;copy.onclick=null;picture=null}
   copyExpiry=setTimeout(release,45000)
   copy.onclick=async event=>{
    if(!event.isTrusted||!here()||!picture||!online())return
    try{
     const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(picture),c=>c.charCodeAt(0))],{type:'image/jpeg'}))
     const canvas=document.createElement('canvas')
     try{
      canvas.width=bitmap.width;canvas.height=bitmap.height
      canvas.getContext('2d').drawImage(bitmap,0,0)
     }finally{bitmap.close()}
     const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
     if(!here()||!picture||!png||!online())return
     await navigator.clipboard.write([new ClipboardItem({'image/png':png})])
     if(here()){release();info.textContent='Photo copied. Open Gemini and paste it to search. No wallet details attached.'}
    }catch{if(here())info.textContent='Copy unavailable. Attach a product photo in Gemini.'}
   }
  }
  function accept(words,photo){
   if(!here())return
   quiet()
   const next=understand(state,words,photo)
   stamp('Request checked · '+next.next)
   if(next.next==='wallet')return walletQuestion(words)
   if(next.next==='scan')return offerScan()
   if(next.next==='cancel')return close()
   if(next.next==='ready')return shortlist(next)
   return ask(next,choice(next),!next.pause)
  }
  function offerScan(){
   const id=show('PAYMENT','Scan a payment QR?','Check a fresh QR first. No payment has been sent.')
   button('Scan a QR',e=>{if(e.isTrusted&&id===current()&&!document.hidden)scanQR()})
   alt('Cancel',close)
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
    mode.textContent='I couldn’t hear one clear request. Try again or type it.'
    manual()
   },()=>{},10000,words=>meaning(state,words))
  }
  function manual(){
   if(!here())return
   $('typedFallback').hidden=false
   input.placeholder=state.next==='deadline'?'ASAP or within a day':state.variant?'Pack size':'Name a product or say “pay”'
   button('Continue',()=>{if(input.value.trim())accept(input.value);else hear()})
  }
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(input.value.trim())accept(input.value)}}
  input.oninput=quiet
  $('typeInstead').onclick=()=>{quiet();manual();input.focus()}
  $('shopMic').onclick=hear
  const camera=$('photoCamera'),video=$('video')
  camera.textContent='Use camera'
  camera.onclick=async()=>{
   if(!here())return
   if(releasePhoto)return
   quiet()
   const token=revision
   let stream,timeout
   const stopTracks=()=>stream?.getTracks().forEach(t=>t.stop())
   releasePhoto=()=>{
    stopTracks();clearTimeout(timeout)
    video.srcObject=null;video.hidden=true
    camera.textContent='Use camera';camera.onclick=launch
   }
   const launch=camera.onclick
   timeout=setTimeout(()=>{
    if(token===revision&&here()){quiet();mode.textContent='Camera stopped. Try again or choose a photo.'}
   },20000)
   mode.textContent='Opening camera…'
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:960,max:1280},height:{ideal:720,max:960},frameRate:{ideal:4,max:8}}})
    if(token!==revision||!here()){stopTracks();return}
    video.hidden=false;video.srcObject=stream;await video.play()
    if(token!==revision||!here()){stopTracks();return}
    mode.textContent='Frame the product label.'
    camera.textContent='Take photo'
    camera.onclick=()=>{
     if(token!==revision||!here())return
     const canvas=document.createElement('canvas')
     canvas.width=video.videoWidth;canvas.height=video.videoHeight
     canvas.getContext('2d').drawImage(video,0,0)
     quiet()
     const frame=revision
     canvas.toBlob(file=>{if(frame===revision&&here())void processPhoto(file)},'image/jpeg',.9)
    }
   }catch{
    if(token===revision&&here()){quiet();mode.textContent='Camera unavailable. Choose a photo or type the name.';manual()}
   }
  }
  $('productFile').onchange=e=>{
   const file=e.target.files[0]
   e.target.value=''
   void processPhoto(file)
  }
  async function processPhoto(file){
   if(!file||!here())return
   quiet();const token=revision
   const words=input.value
   if(file.size>8000000){hint.textContent='Choose a smaller photo or tell me the product.';manual();return}
   mode.textContent='Checking this image locally…'
   try{
    const r=await classifyFrame(file,{active:true,intent:'shop',consent:true,online:true})
    if(token!==revision||!here())return
    if(r.action!=='search_product')return offerScan()
    const found=await matchCarton(r.data)
    if(token!==revision||!here())return
    if(found){
     stamp('Local reference match')
     return accept(words,found)
    }
    if(!online())return ask({},'Reconnect for shopping.',false)
    const result=await post('/api/product-photo',{data:r.data})
    if(token!==revision||!here())return
    stamp('Product photo checked locally')
    if(result.kind==='blocked')return offerScan()
    if(result.kind==='variant'&&Object.hasOwn(labels,result.product)){
     const name=result.product==='amul'?'Amul Taaza':'Nandini GoodLife'
     const context={plan:state.plan,window:state.window,needPriority:state.needPriority,needMatch:state.needMatch}
     const request=words.trim()?understand(context,words):context
     if(words.trim()&&request.next!=='product')return ask({research:true},'Check the product and size together.',false)
     return ask({...request,variant:name.toLowerCase(),research:true},'Looks like '+name+'. What size?',true,r.data)
    }
    if(result.kind==='candidate'&&Object.hasOwn(labels,result.product)){
     const id=show('POSSIBLE MATCH','Check the label','Is this '+labels[result.product]+'?')
     button('Use this product',event=>{
      if(!event.isTrusted||id!==current()||document.hidden)return
      const next=understand(state,words,result.product)
      if(next.next==='ready')return shortlist(next)
      if(next.next==='cancel')return close()
      ask(next,choice(next))
     })
     alt('Try a different photo',()=>ask({research:true},'Show me the product label.',false))
     return
    }
    const prompt=result.kind==='category'?'Looks like '+result.category+'. Search in Gemini or tell me the brand and model.':
     result.kind==='unavailable'?'Local recognition is unavailable. Show the label in Gemini or say the product name.':
     'I can’t verify the product. Try a closer photo or search in Gemini.'
    return ask({research:true},prompt,false,r.data)
   }catch{if(token===revision&&here())ask({research:true},'Couldn’t read that photo. Try a clear product label.',false)}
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
 return words=>{
  start()
  const next=understand({},words)
  if(next.next==='cancel')return close()
  if(next.next==='ready')return shortlist(next)
  return ask(next,choice(next),!next.pause)
 }
}
