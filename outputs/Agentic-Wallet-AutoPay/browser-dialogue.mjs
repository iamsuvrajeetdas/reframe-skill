// Fake only the device speech boundary. The real application, server, passkey
// gate and receipt journal remain in the loop.
export async function checkDialogue({check,p,click,el,action,wait,upload,calls}){
 await click('labTab');await el('voice').check();await click('walletTab')
 await p.evaluate(()=>{
  const keys=['SpeechRecognition','speechSynthesis','SpeechSynthesisUtterance']
  const originals=keys.map(k=>[k,Object.getOwnPropertyDescriptor(window,k)])
  const set=(k,value)=>Object.defineProperty(window,k,{configurable:true,value})
  const said=[],replies=[]
  set('SpeechSynthesisUtterance',class{constructor(text){this.text=text}})
  set('speechSynthesis',{getVoices:()=>[{lang:'en-IN',localService:true}],cancel(){},speak(u){said.push(u.text);queueMicrotask(()=>u.onend())}})
  set('SpeechRecognition',class{
    processLocally=false
    static async available(){return 'available'}
    start(){
     const reply=replies.shift()
     if(!this.processLocally||!reply)return this.onerror()
     queueMicrotask(()=>this.onresult({results:[[{transcript:reply}]]}))
    }
    abort(){}
  })
  window.__dialogue={said,replies,restore(){for(const [k,d] of originals)if(d)Object.defineProperty(window,k,d);else delete window[k];delete window.__dialogue}}
 })
 try{
  await check('voice repeat does not authorize',{command:'repeat',paise:8500},[2,0,1],async()=>{
   const n=calls.length
   await p.evaluate(()=>window.__dialogue.replies.push('repeat'))
   await upload('buddy-demo://merchant/cafe?paise=8500')
   await wait('action','Send ₹85')
   const repeated=await p.evaluate(()=>window.__dialogue.said.filter(x=>x.includes('Station Café')&&x.includes('85')).length)
   await click('close')
   const posts=calls.slice(n)
   return [repeated,posts.filter(x=>x==='/api/confirm'||x==='/auth/approve').length,posts.filter(x=>x==='/api/prepare').length]
  })
  await check('spoken amount conflict stops fixed review',{codePaise:8500,spokenPaise:7500},[true,0],async()=>{
   const n=calls.length
   await p.evaluate(()=>window.__dialogue.replies.push('seventy five'))
   await upload('buddy-demo://merchant/cafe?paise=8500')
   await wait('title','Payment stopped')
   const warning=(await el('hint').innerText()).includes('differs')
   await click('close')
   return [warning,calls.slice(n).filter(x=>x==='/auth/approve'||x==='/api/confirm').length]
  })
  await check('voice choice discloses both totals and arrival times',{request:'lowest and fastest for the same pack',answer:'cheapest'},[true,true,0],async()=>{
   const n=calls.length
   await p.evaluate(()=>window.__dialogue.replies.push('Amul Taaza one litre fastest and cheapest within a day','cheapest'))
   await click('shop');await wait('action','Approve')
   const messages=await p.evaluate(()=>window.__dialogue.said)
   const options=messages.some(x=>x.includes('₹77')&&x.includes('45')&&x.includes('₹80')&&x.includes('8 min')&&x.length<=110)
   const match=messages.at(-1).includes('BigBasket')&&messages.at(-1).includes('₹77')
   await click('close')
   return [options,match,calls.slice(n).filter(x=>x==='/api/confirm').length]
  })
 }finally{
  await p.evaluate(()=>window.__dialogue.restore())
  await click('labTab');await el('voice').uncheck();await click('walletTab')
 }
}
