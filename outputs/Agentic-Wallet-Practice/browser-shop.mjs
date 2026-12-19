// Controlled local speech events only. No audio, microphone or provider calls.
export async function checkShoppingVoice({check,p,click,el,wait,calls}){
 await check('wallet to broader product search',{source:'typed',command:'search for this'},[true,true,0],async()=>{
   const n=calls.length
   await click('ask');await el('query').fill('search for this');await click('action')
   const result=[await el('shopping').isVisible(),await el('research').isVisible(),calls.length-n]
   await click('close');return result
 })
 await check('payment request in shopping requires a fresh scan',{command:'pay 70'},['Scan a QR',0],async()=>{
   const n=calls.length
   await click('shop');await el('utterance').fill('pay 70');await click('action')
   const result=[await el('action').innerText(),calls.length-n]
   await click('close');return result
 })
 await check('out of catalogue shopping avoids the carton loop',{fixture:'headphones'},[true,true,0],async()=>{
   const n=calls.length
   await click('shop');await el('utterance').fill('find headphones');await click('action')
   const result=[!/amul|nandini|carton/i.test(await el('hint').innerText()),(await el('research').getAttribute('href'))==='https://gemini.google.com/app',calls.length-n]
   await click('close');return result
 })
 await check('balance inside shopping is read only',{fixture:'balance'},[true,0],async()=>{
   const n=calls.length
   await click('shop');await el('utterance').fill('my balance');await click('action')
   await wait('info','₹')
   const result=[(await el('info').innerText()).includes('₹'),calls.length-n]
   await click('close');return result
 })
 await check('label proposal asks for confirmation before proposing',{fixture:'non-reference photo, simulated label read'},[true,true,0],async()=>{
   const n=calls.length
   const line=await import('sharp')
   const photo=await line.default({create:{width:210,height:310,channels:3,background:'white'}}).png().toBuffer()
   const path='**/api/product-photo'
   await p.route(path,r=>r.fulfill({json:{kind:'candidate',product:'nandini'}}))
   try{
    await click('shop')
    await el('productFile').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:photo})
    await wait('hint','Nandini')
    const question=(await el('action').innerText()).includes('Use')
    await click('action');await wait('hint','When do you need it')
    await click('close')
    return [question,true,calls.slice(n).filter(x=>x!=='/api/product-photo').length]
   }finally{await p.unroute(path)}
 })
 await check('photo has brand but no reliable size',{input:'brand only, simulated reader'},[true,true,0],async()=>{
   const n=calls.length, path='**/api/product-photo'
   const {default:sharp}=await import('sharp')
   const photo=await sharp({create:{width:312,height:182,channels:3,background:'white'}}).png().toBuffer()
   await p.route(path,r=>r.fulfill({json:{kind:'variant',product:'amul'}}))
   try{
    await click('ask');await el('query').fill('search for this');await click('action')
    await el('productFile').setInputFiles({name:'picture.png',mimeType:'image/png',buffer:photo})
    await wait('hint','Amul Taaza')
    const size=(await el('hint').innerText()).includes('size')
    await el('utterance').fill('one litre');await click('action')
    await wait('hint','When do you need it')
    await click('close')
    return [size,true,calls.slice(n).filter(x=>x!=='/api/product-photo').length]
   }finally{await p.unroute(path)}
 })
 await check('QR seen by product camera stops image search',{source:'synthetic camera'},[true,true,0],async()=>{
   const n=calls.length
   await click('ask');await el('query').fill('search for this');await click('action')
   await click('photoCamera');await wait('photoCamera','Take photo')
   await click('photoCamera');await wait('title','Scan a payment QR')
   const result=[await el('video').evaluate(v=>!v.srcObject),await el('research').isHidden(),calls.length-n]
   await click('close');return result
 })
 await check('unavailable reader offers a manual image handoff',{source:'blank synthetic image, no native reader'},[true,true,true,['/api/product-photo']],async()=>{
   const {default:sharp}=await import('sharp')
   const buffer=await sharp({create:{width:260,height:320,channels:3,background:'white'}}).png().toBuffer()
   const n=calls.length
   await click('shop')
   await el('productFile').setInputFiles({name:'unreadable.png',mimeType:'image/png',buffer})
   await wait('hint','unavailable')
   const result=[await el('research').isVisible(),await el('copyPhoto').isVisible()]
   await click('close')
   return [...result,await el('copyPhoto').isHidden(),calls.slice(n)]
 })
 await check('speech-only shopping and clarification',{fixture:'product and missing deadline',mode:'local speech stub, no typed answers'},
  {prompts:3,onlyLocal:true,asksOnce:true,price:true,typed:false,posted:['/api/propose']},async()=>{
   await click('labTab');await el('voice').check();await click('walletTab')
   const initial=calls.length
   await p.evaluate(()=>{
    const names=['speechSynthesis','SpeechSynthesisUtterance','SpeechRecognition']
    const save=names.map(name=>[name,Object.getOwnPropertyDescriptor(window,name)])
    const script=['Find Amul Taaza one litre at the lowest price','within a day']
    const spoken=[],local=[]
    const define=(name,value)=>Object.defineProperty(window,name,{configurable:true,value})
    define('SpeechSynthesisUtterance',class{constructor(text){this.text=text}})
    define('speechSynthesis',{getVoices:()=>[{lang:'en-IN',localService:true}],cancel(){},
      speak(u){spoken.push(u.text);queueMicrotask(()=>u.onend())}})
    define('SpeechRecognition',class{
      processLocally=false
      static async available({processLocally}){return processLocally?'available':'unavailable'}
      abort(){}
      start(){
       local.push(this.processLocally)
       const transcript=script.shift()
       if(!transcript)return this.onerror()
       queueMicrotask(()=>this.onresult({results:[[{transcript}]]}))
      }
    })
    window.__testShop={spoken,local,restore(){
     for(const [name,d] of save)if(d)Object.defineProperty(window,name,d);else delete window[name]
     delete window.__testShop
    }}
   })
   try{
    await click('shop');await wait('action','Approve')
    const {spoken,local}=await p.evaluate(()=>({spoken:window.__testShop.spoken,local:window.__testShop.local}))
    const typed=await el('utterance').isVisible()
    await click('close')
    return {prompts:spoken.length,onlyLocal:local.length===2&&local.every(Boolean),
     asksOnce:spoken.filter(s=>s.includes('When do you need it')).length===1,
     price:spoken.at(-1).includes('₹77')&&spoken.at(-1).includes('BigBasket'),typed,posted:calls.slice(initial)}
   }finally{
    await p.evaluate(()=>window.__testShop.restore())
    await click('labTab');await el('voice').uncheck();await click('walletTab')
   }
 })
}
