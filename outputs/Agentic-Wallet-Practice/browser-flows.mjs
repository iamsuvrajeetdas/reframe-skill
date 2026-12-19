// Exercise the entire browser chain using generated codes and test funds.
import {DatabaseSync} from 'node:sqlite'
import {createInvoice} from './invoice.mjs'
export async function checkFlows({check,file,p,el,click,wait,action,upload,calls}){
 await click('labTab');await el('voice').uncheck();await click('walletTab')
 await check('URL never activates payment or navigation',{type:'unrelated web QR'},[true,0],async()=>{
  const origin=p.url(),n=calls.length
  await upload('https://example.org/signin?next=upi%3A%2F%2Fpay')
  await wait('title','QR blocked');await action()
  return [origin===p.url(),calls.length-n]
 })
 await check('reference photo and fastest day delivery',{photo:'public carton fixture',task:'fastest delivery',deadline:'day'},
   [true,true,true,0],async()=>{
    const n=calls.length
    await click('shop')
    await el('productFile').setInputFiles('fixtures/carton.png')
    await wait('hint','When do you need it')
    await el('utterance').fill('Find this object with the fastest delivery within a day')
    await action()
    await wait('action','Approve')
    const line=await el('hint').innerText()
    await click('close')
    return [line.includes('Zepto'),line.includes('₹80'),line.includes('8 min'),calls.slice(n).filter(x=>x==='/api/confirm').length]
 })
 await check('scan, speak, hear the payee and correct the fare',{merchant:'auto-01',speech:'simulated local',paise:2650},[true,true,0],async()=>{
  const n=calls.length
  await click('labTab');await el('voice').check();await click('walletTab')
  await p.evaluate(()=>{
   const keys=['SpeechRecognition','speechSynthesis','SpeechSynthesisUtterance']
   const old=keys.map(k=>[k,Object.getOwnPropertyDescriptor(window,k)])
   const set=(key,value)=>Object.defineProperty(window,key,{value,configurable:true})
   const spoken=[],answers=['twenty six rupees and fifty paise']
   set('SpeechRecognition',class{
    processLocally=false
    static async available(){return 'available'}
    start(){if(!this.processLocally)throw Error();const transcript=answers.shift();if(!transcript)return this.onerror();queueMicrotask(()=>this.onresult({results:[[{transcript}]]}))}
    abort(){}
   })
   set('SpeechSynthesisUtterance',class{constructor(text){this.text=text}})
   set('speechSynthesis',{getVoices:()=>[{lang:'en-IN',localService:true}],cancel(){},speak(u){spoken.push(u.text);queueMicrotask(()=>u.onend())}})
   window.__fareTest={spoken,restore(){for(const [k,d] of old)if(d)Object.defineProperty(window,k,d);else delete window[k];delete window.__fareTest}}
  })
  try{
   await upload('buddy-demo://merchant/auto-01')
   await wait('action','Send ₹26.50')
   const spoken=await p.evaluate(()=>window.__fareTest.spoken)
   const heard=spoken.some(s=>s.includes('Ramesh Auto')&&s.includes('26 rupees and 50 paise'))
   await click('back');await el('amount').fill('26.25');await action()
   await wait('action','Send ₹26.25')
   const changed=await p.evaluate(()=>window.__fareTest.spoken.at(-1).includes('26 rupees and 25 paise'))
   await click('close')
   return [heard,changed,calls.slice(n).filter(x=>x==='/api/confirm').length]
  }finally{
   await p.evaluate(()=>window.__fareTest.restore())
   await click('labTab');await el('voice').uncheck();await click('walletTab')
  }
 })
}
export async function checkInvoice({check,file,el,click,wait,action,upload,calls}){
 await click('labTab');await el('voice').uncheck();await click('walletTab')
 // The test wallet has already spent ₹287.50 today. Reserve ₹1 for the recovery check.
 const amount=100+Math.floor(Math.random()*1050)
 await check('one-use POS QR verifies a new amount and cannot be paid twice',{merchant:'cafe',paise:amount,ttl:300000},[true,true,1,true],async()=>{
  const db=new DatabaseSync(file)
  const invoice=createInvoice(db,'cafe',amount,Date.now())
  db.close()
  const start=calls.length
  const money=x=>'₹'+(x/100).toLocaleString('en-IN',{minimumFractionDigits:x%100?2:0})
  await upload(invoice.code)
  await wait('action','Send ₹')
  const fixed=await el('title').innerText()==='Station Café'&&(await el('action').innerText()).includes(money(amount))&&(await el('back').innerText())==='Cancel'
  await action();await wait('title','Payment complete');await action()
  const remaining=await el('balance').innerText()===money(26250-amount)
  await upload(invoice.code)
  await wait('title','Payment stopped');await action()
  return [fixed,remaining,calls.slice(start).filter(x=>x==='/api/confirm').length,await el('balance').innerText()===money(26250-amount)]
 })
}

export async function recoveryChecks({check,p,el,click,wait,action,upload,calls}){
 await check('price and speed require a preference',{product:'Amul Taaza 1L',capPaise:8100},[0,true],async()=>{
  const i=calls.length
  await click('shop')
  await el('utterance').fill('Find Amul Taaza 1 litre cheapest and fastest under ₹81 within a day');await action()
  await wait('hint','cheapest')
  const before=calls.length-i
  await el('utterance').fill('fastest');await action()
  await wait('action','Approve')
  const matched=(await el('hint').innerText()).includes('₹80')
  await click('close')
  return [before,matched]
 })
 await check('failed readback blocks approval until explicit screen review',{demo:'fixed café QR',voice:'error'},[true,true,0],async()=>{
  const n=calls.length
  await click('labTab');await el('voice').check();await click('walletTab')
  await p.evaluate(()=>{
   const old=Object.getOwnPropertyDescriptor(window,'speechSynthesis')
   let attempts=0
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
    getVoices:()=>[{lang:'en-IN',localService:true}],cancel(){},speak(u){attempts++;queueMicrotask(()=>u.onerror())}
   }})
   window.__failedAudio=()=>{if(old)Object.defineProperty(window,'speechSynthesis',old);else delete window.speechSynthesis;delete window.__failedAudio;return attempts}
  })
  try{
   await upload('buddy-demo://merchant/cafe?paise=8500')
   await wait('title','Station Café')
   await el('action').filter({hasText:/Review on|Send ₹85/}).waitFor()
   const blocked=(await el('action').innerText()).includes('Review on')
   if(blocked)await action()
   const correct=(await el('action').innerText()).includes('Send ₹85')
   await click('close')
   return [blocked,correct,calls.slice(n).filter(x=>x==='/auth/approve'||x==='/api/confirm').length]
  }finally{
   await p.evaluate(()=>window.__failedAudio())
   await click('labTab');await el('voice').uncheck();await click('walletTab')
  }
 })
}
export async function automaticStatus({check,p,el,click,wait,action,calls}){
 await check('open pending dialog reconciles lost reply without another click',{paise:100,lostAfterCommit:true},[1,1,true],async()=>{
  const before=calls.length
  const prior=await el('balance').innerText()
  await p.evaluate(()=>{
   const original=window.fetch
   window.fetch=async(...args)=>{
    const res=await original(...args)
    if(args[0]==='/api/confirm'&&res.ok){
      window.fetch=original
      await res.json()
      throw new TypeError('simulated lost acknowledgment')
    }
    return res
   }
  })
  await click('auto');await el('amount').fill('1');await action();await wait('action','Send ₹1');await action()
  await wait('title','Transfer pending')
  await wait('title','Payment complete');await action()
  const after=await el('balance').innerText()
  const paise=s=>Math.round(Number(s.replace('₹',''))*100)
  return [calls.slice(before).filter(x=>x==='/api/confirm').length,calls.slice(before).filter(x=>x==='/api/status').length,paise(prior)-paise(after)===100]
 })
}
