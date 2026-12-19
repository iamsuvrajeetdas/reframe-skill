// Exercise the browser's payment controller, QR reader, passkey and SQLite wallet.
// Only speech events are simulated here. Inputs are synthetic. Run before the POS bill.
export async function checkPaymentVoice({check,p,el,wait,click,action,upload,calls}){
 const auto='buddy-demo://merchant/auto-01'
 const count=(i,path)=>calls.slice(i).filter(x=>x===path).length
 const approvals=i=>calls.slice(i).filter(x=>['/auth/approve','/api/confirm','/api/fund'].includes(x)).length
 const paise=s=>Math.round(Number(s.replace('₹','').replaceAll(',',''))*100)
 async function language(lang){
  await click('labTab')
  await el('voice').check()
  await el('lang').selectOption(lang)
  await click('walletTab')
 }
 const original=await p.evaluate(()=>({lang:document.getElementById('lang').value,voice:document.getElementById('voice').checked}))
 await language('en-IN')
 await p.evaluate(()=>{
  const keys=['SpeechRecognition','speechSynthesis','SpeechSynthesisUtterance']
  const orig=keys.map(k=>[k,Object.getOwnPropertyDescriptor(window,k)])
  const install=(k,value)=>Object.defineProperty(window,k,{configurable:true,value})
  const audio=window.__payVoice={
   spoken:[],turns:[],delivered:0,local:true,
   restore(){for(const [k,d] of orig)if(d)Object.defineProperty(window,k,d);else delete window[k];delete window.__payVoice}
  }
  install('SpeechSynthesisUtterance',class{constructor(text){this.text=text}})
  install('speechSynthesis',{
    getVoices:()=>['en-IN','hi-IN'].map(lang=>({lang,localService:true})),
    cancel(){},
    speak(u){
     if(!u.voice?.localService)audio.local=false
     audio.spoken.push(u.text)
     queueMicrotask(()=>u.onend())
    }
  })
  install('SpeechRecognition',class{
   processLocally=false
   static async available(options){
    if(options.processLocally!==true)audio.local=false
    return 'available'
   }
   start(){
    if(!this.processLocally){audio.local=false;return this.onerror()}
    const reply=audio.turns.shift()
    if(reply===undefined)return this.onerror()
    if(reply==='__correction__'){
     this.onspeechstart?.()
     audio.interrupted=document.getElementById('action').disabled
     return queueMicrotask(()=>this.onresult({results:[[{transcript:'cancel'}]]}))
    }
    const variants=[reply].flat().map(transcript=>({transcript}))
    variants.isFinal=true
    queueMicrotask(()=>{
     if(this.aborted)return
     audio.delivered++
     this.onresult({results:[variants]})
    })
   }
   abort(){this.aborted=true}
  })
 })
 async function queue(turns){
  await p.evaluate(turns=>{Object.assign(window.__payVoice,{spoken:[],turns,delivered:0})},turns)
  return calls.length
 }
 async function delivered(n){
  await p.waitForFunction(n=>window.__payVoice.delivered===n,n)
  return p.evaluate(()=>window.__payVoice.spoken)
 }
 const read=(lines,digits)=>lines.some(x=>x.includes('Ramesh Auto')&&x.match(/[0-9]+/g)?.includes(digits))
 const ready=rupees=>wait('action',new RegExp('Send ₹'+rupees+'(?:\\s|$)'))
 try{
  const turns=['send money','2','complete the transaction']
  await check('English command asks for amount and refuses spoken approval',{turns,paise:200},[true,true,true,1,0],async()=>{
   const n=await queue(turns)
   await upload(auto)
   const lines=await delivered(turns.length)
   await ready(2)
   const review=lines.findIndex(x=>x.includes('Ramesh Auto')&&x.includes('2'))
   const result=[review>=2,read(lines,'2'),await el('action').isEnabled(),count(n,'/api/prepare'),approvals(n)]
   await click('close')
   return result
  })
  for(const [label,lang,request,total,spoken] of [
   ['Hindi','hi-IN','पाँच रुपये भेज दो',5,/रुप/],
   ['Hinglish','en-IN','chaar rupaye bhej do',4,/rupay|rupai|भेज|bhej|karo|kare|dabao/i]
  ]){
   await check(label+' payment reads the resolved vendor and exact amount',{request,lang,paise:total*100},[true,true,1,0],async()=>{
    await language(lang)
    const n=await queue([request])
    await upload(auto)
    await ready(total)
    const lines=await delivered(1)
    const result=[read(lines,String(total)),lines.some(x=>x.includes('Ramesh Auto')&&spoken.test(x)),count(n,'/api/prepare'),approvals(n)]
    await click('close')
    return result
   })
  }
  await check('spoken cancellation disarms a prepared payment',{turns:['pay 2','रद्द करो']},[true,1,0],async()=>{
   const n=await queue(['pay 2','रद्द करो'])
   await upload(auto)
   const lines=await delivered(2)
   await el('sheet').waitFor({state:'hidden'})
   return [read(lines,'2'),count(n,'/api/prepare'),approvals(n)]
  })
  await check('speech during review freezes Send until the correction resolves',{paise:400},[true,0],async()=>{
   const n=await queue(['pay 4','__correction__'])
   await upload(auto)
   await el('sheet').waitFor({state:'hidden'})
   return [await p.evaluate(()=>window.__payVoice.interrupted),approvals(n)]
  })
  await check('external QR Hindi stays unverified even after a spoken command',{kind:'untrusted UPI',lang:'hi-IN'},[true,true,0],async()=>{
   await language('hi-IN')
   const n=await queue(['पैसे भेजो','दो रुपये'])
   await upload('upi://pay?pa=sample@bank&pn=Fake+Auto')
   const lines=await delivered(2)
   await wait('info','₹2')
   const result=[lines.some(t=>t.includes('पुष्टि')),lines.every(t=>!t.includes('Fake Auto')),calls.length-n]
   await click('close')
   await language('en-IN')
   return result
  })
  const variants=['pay 2','pay 3']
  await check('conflicting command alternatives cannot prepare a payment',{variants},[true,0,0],async()=>{
   const n=await queue([variants])
   await upload(auto)
   await delivered(1)
   const result=[await el('amount').isVisible()&&(await el('amount').inputValue())==='',count(n,'/api/prepare'),approvals(n)]
   await click('close')
   return result
  })
  await check('amount-first request cannot override a fixed external QR',{request:'pay ₹1',qrPaise:8475},[true,true,0],async()=>{
   const n=await queue([])
   await click('ask')
   await el('query').fill('pay ₹1')
   await action()
   await wait('title','UPI QR detected')
   const result=[(await el('hint').innerText()).includes('differs'),(await el('info').innerText()).includes('₹84.75'),calls.length-n]
   await click('close')
   return result
  })
  await check('spoken Pay scans a fixed external QR without an amount prompt',{request:'pay',qrPaise:8475},[true,true,true,0],async()=>{
   const n=await queue(['pay'])
   await click('speakWallet')
   await delivered(1)
   await wait('title','UPI QR detected')
   const result=[(await el('info').innerText()).includes('₹84.75'),await el('amount').isHidden(),(await el('action').innerText())==='Done',calls.length-n]
   await click('close')
   return result
  })
  await check('one Send and virtual passkey debit exactly fifty paise',{request:'pay 50 paise',paise:50},[true,0,1,1,50,true],async()=>{
   const prior=paise(await el('balance').innerText())
   const n=await queue(['pay 50 paise'])
   await upload(auto)
   await wait('action','Send ₹0.50')
   const lines=await delivered(1)
   const early=approvals(n)
   await action()
   await wait('title','Payment complete')
   await action()
   return [lines.some(x=>x.includes('Ramesh Auto')&&/\b50 paise\b/i.test(x)),early,count(n,'/auth/approve'),count(n,'/api/confirm'),prior-paise(await el('balance').innerText()),await p.evaluate(()=>window.__payVoice.local)]
  })
 }finally{
  await p.evaluate(()=>window.__payVoice.restore())
  if(await el('sheet').isVisible()&&await el('close').isEnabled())await click('close')
  await click('labTab')
  await el('voice').setChecked(original.voice)
  await el('lang').selectOption(original.lang)
  await click('walletTab')
 }
}
