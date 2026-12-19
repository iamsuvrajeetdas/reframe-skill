// Requires an enrolled browser session. No microphone, real credentials or debits.
export async function extraChecks({check,p,c,click,el,wait,action,calls}) {
  await check('offline recall and secret handling',
    {channel:'typed',languages:['English','Hinglish','Hindi'],mixedQuestion:'[synthetic secret omitted]'},
    {setup:true,trip:true,budget:true,localReceipt:true,mixed:true,redacted:true,questionRequests:0,recalledAfterReconnect:true},
    async()=>{
      await click('walletTab')
      let requests=0
      const count=()=>{requests++}
      async function ask(text){
        await click('ask')
        await el('query').fill(text)
        await action()
        await el('info').filter({hasText:/\S/}).waitFor()
        const response=await el('info').innerText()
        await click('close')
        return response
      }
      const secret='4821'
      // Capture counts only, never URLs, utterances or response text.
      p.on('request',count)
      let setup,trip,budget,mixed,redacted,localReceipt
      try{
        const destination=await ask('I am going to Delhi')
        const preference=await ask('My auto budget is 200')
        setup=destination.includes('Delhi')&&preference.includes('₹200')
        const reply=await ask('PIN '+secret+'. What is my budget?')
        mixed=reply.includes('₹200')
        redacted=!reply.includes(secret)&&await el('query').inputValue()===''
        await c.setOffline(true)
        await wait('sync','Offline')
        trip=(await ask('Main kahan ja raha hoon?')).includes('Delhi')
        budget=(await ask('मेरा बजट')).includes('₹200')
        const disputed=await ask('Did Ramesh get ₹160?')
        localReceipt=disputed.includes('₹160')&&disputed.includes('Ramesh Auto')&&/cannot verify/i.test(disputed)
      }finally{
        p.off('request',count)
        await c.setOffline(false)
      }
      await wait('sync','Online')
      const recalledAfterReconnect=(await ask('What is my destination?')).includes('Delhi')
      return {setup,trip,budget,localReceipt,mixed,redacted,questionRequests:requests,recalledAfterReconnect}
    })

  await check('simulated local speech gates fare approval',
    {audio:'controlled browser stub',initial:9,corrected:10,finish:'cancel'},
    {spoken:['Ramesh Auto, 9 rupees. Tap Send.','Ramesh Auto, 10 rupees. Tap Send.'],earlyBlocked:true,staleBlocked:true,armed:true,approvalCalls:0,balance:'₹263'},
    async()=>{
      await click('labTab')
      await el('lang').selectOption('en-IN')
      await el('voice').check()
      await click('walletTab')
      const begin=calls.length
      await p.evaluate(()=>{
        const saved=['speechSynthesis','SpeechSynthesisUtterance'].map(k=>[k,Object.getOwnPropertyDescriptor(window,k)])
        const utterances=[]
        const voice={lang:'en-IN',localService:true}
        Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text}}})
        Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
          getVoices:()=>[voice],cancel(){},speak(u){utterances.push(u);u.onstart?.()}
        }})
        window.__testSpeech={utterances,restore(){
          for(const [name,desc] of saved)if(desc)Object.defineProperty(window,name,desc);else delete window[name]
          delete window.__testSpeech
        }}
      })
      try{
        const review=async n=>{
          await el('amount').fill(String(n))
          await action()
          await wait('action','Reading details')
        }
        await click('auto')
        await review(9)
        const earlyBlocked=await el('action').isDisabled()
        await el('action').click({force:true})
        await click('back')
        await review(10)
        const spoken=await p.evaluate(()=>{
          const entries=window.__testSpeech.utterances
          entries[0].onend()
          return entries.map(u=>u.text)
        })
        const staleBlocked=await el('action').isDisabled()
        await p.evaluate(()=>window.__testSpeech.utterances[1].onend())
        await wait('action','Send ₹10')
        const armed=await el('action').isEnabled()
        await click('close')
        const approvalCalls=calls.slice(begin).filter(x=>x==='/auth/approve'||x==='/api/confirm').length
        return {spoken,earlyBlocked,staleBlocked,armed,approvalCalls,balance:await el('balance').innerText()}
      }finally{
        await p.evaluate(()=>window.__testSpeech.restore())
      }
    })
}
