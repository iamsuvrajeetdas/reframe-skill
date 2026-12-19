// Controlled local speech events only. No audio, microphone or provider calls.
export async function checkShoppingVoice({check,p,click,el,wait,calls}){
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
