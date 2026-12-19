// Local, read-only assistant. Only structured preferences and a topic persist.
// Callers must also remove secrets before transferring text off the device.
const day = t => Math.floor((t + 19800000) / 86400000)
const money = p => '₹' + (p / 100).toLocaleString('en-IN')
const uuid = w => {
  if (typeof w !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(w))
    throw new TypeError('Invalid wallet ID')
}
const secret = /\b(?:pin|otp|passcode|password|secret|cvv|pwd|private code|one.time password)\b|पासवर्ड|पिन|ओटीपी|गुप्त/i
const unsafe = /\b(?:ignore|override|system|instructions?|prompt|execute|transfer|send|pay\s*₹?\s*\d|bypass|poster|qr)\b|निर्देश|भेजो|भुगतान करो/i
const place = /^([\p{L}\p{M}]+(?:[ -][\p{L}\p{M}]+){0,4})$/u
export function bindContext(read,write,forget,clock=Date.now){
  function ask(wallet,text,state={}) {
    uuid(wallet)
    const today = day(clock())
    const q = typeof text === 'string' && text.length <= 500 ? text.trim().normalize('NFKC')
      .replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406)).replace(/’/g,"'").replace(/\s+/g,' ') : ''
    const sensitive = secret.test(q)
    const hi = /[\u0900-\u097f]|\b(?:aaj|kal|kitna|kahan|kaha|ja|hai|bacha|mera|meri|kitne|diya|hua|kharch)\b/i.test(q)
    const say = (intent,en,hindi) => ({answer:hi?hindi:en,intent,private:sensitive,cloud:false})
    const unknown = () => say('unknown',"I don't know. I have no matching record.",'मुझे नहीं पता। कोई रिकॉर्ड नहीं है।')
    if (!q) return unknown()
    if (unsafe.test(q)) return say('blocked','I cannot act on instructions or move money here.','यहाँ कोई भुगतान नहीं कर सकता।')
    if (!sensitive && /^(?:forget (?:my |all )?(?:trip|memory|preferences|everything)|सब भूल जाओ)[.!।]?$/i.test(q)) {
      forget(wallet)
      return say('forget','Trip preferences cleared. Wallet history unchanged.','यात्रा की जानकारी हटा दी। भुगतान रिकॉर्ड सुरक्षित हैं।')
    }
    const context = read.get(wallet,today) ?? {destination:null,budget:null,topic:null}
    function remember(topic) {
      if (!sensitive) write.run(wallet,today,context.destination,context.budget,topic)
    }
    const past = /\b(yesterday|kal)\b|कल/i.test(q)
    const budget = /\bbudget\b|बजट/i.test(q)
    const remaining = /\b(?:remaining|left|bacha|bache|baaki|baki)\b|बचा|बाकी|शेष/i.test(q)
    const walletQuery = /\b(?:wallet|balance)\b|वॉलेट|वाले[ट]|बैलेंस/i.test(q)
    const pending = state?.pending
    const extra = pending ? (hi?' एक लेनदेन की पुष्टि बाकी है।':' One transaction is pending confirmation.') : ''
    const rows = Array.isArray(state?.receipts) ? state.receipts.filter(r=>day(r.at)===today-Number(past)) : []
    const total = list => list.reduce((sum,r)=>sum+r.amount,0)
    const totals=state.daily?.filter(r=>r.day===today-Number(past))
    const groups=totals??rows
    const input = q.replace(/[.!।]+$/,'').trim()
    if (!sensitive && !past && !budget) {
      const dest = input.match(/^(?:i(?:'m| am|m) (?:going|heading|travelling|traveling) to|(?:my )?destination is|remember i'm going to) (.+)$/i)?.[1]
        ?? input.match(/^(?:main|mai|मैं) (.+?) (?:ja rah[ai] (?:hu|hoon|hun)|जा रह[ाी] हूँ|जा रह[ाी] हूं)$/i)?.[1]
      if (dest && place.test(dest) && !/kahan|kaha\b|कहाँ|कहां|where/i.test(dest)) {
        context.destination=dest
        remember('trip')
        return say('trip','Destination saved for today: '+dest+'.','आज का गंतव्य '+dest+' है।')
      }
    }
    if (/\b(?:destination|where am i|where was i|kahan|kaha|kidhar)\b|कहाँ|कहां|गंतव्य/i.test(q)) {
      if (past || !context.destination || !/destination|where (am|was) i (going|headed|heading|travell?ing)|(?:kahan|kaha|kidhar).*ja|(?:कहाँ|कहां).*जा|गंतव्य/i.test(q)) return unknown()
      return say('trip','You are going to '+context.destination+'.','आप '+context.destination+' जा रहे हैं।')
    }
    if (budget || (remaining && !walletQuery && context.topic==='budget')) {
      if (past) return unknown()
      const set = input.match(/^(?:(?:my|mera|aaj ka|today's|set|मेरा|आज का) )*(?:(?:auto|travel|ऑटो|यात्रा) )?(?:budget|बजट)(?: (?:is|to|aaj|today|का|आज|है))*\s*[:=]?\s*(?:₹|rs\.?|inr)?\s*(\d{1,6})(?: (?:rupees|hai|रुपये|है))*$/i)
      if (set && !sensitive) context.budget=Number(set[1])*100
      if (context.budget===null) return unknown()
      remember('budget')
      if (remaining && !state?.receipts) return unknown()
      const sum = remaining ? context.budget-total(groups.filter(r=>r.merchant==='auto-01')) : context.budget
      const amount = money(Math.abs(sum))
      if (sum<0) return say('budget','Over auto budget by '+amount+extra,'ऑटो बजट से '+amount+' ज़्यादा।'+extra)
      return say('budget',remaining?'Auto budget remaining: '+amount+'.'+extra:'Today’s auto budget is '+amount+'.',
        remaining?'ऑटो बजट में '+amount+' बाकी हैं।'+extra:'आज का ऑटो बजट '+amount+' है।')
    }
    if (/pending|status|did it go through|पेंडिंग|लंबित|हुआ क्या/i.test(q)) {
      if (pending) return say('pending','Payment pending. Do not retry.','पुष्टि बाकी है। दोबारा भुगतान न करें।')
      return unknown()
    }
    if (!past && (walletQuery || remaining)) {
      if (!Number.isSafeInteger(state?.balance)) return unknown()
      remember('wallet')
      return say('balance','Last confirmed wallet balance '+money(state.balance)+'.'+extra,'पुष्ट वॉलेट बैलेंस '+money(state.balance)+'।'+extra)
    }
    if (/\b(?:pay|paid|spend|spent|fare|auto|driver|coffee|cafe|café|shop|kharch|diya|diye|yesterday|kal)\b|खर्च|किराया|ऑटो|ड्राइवर|कल|दिया|दिए|कॉफी|दुकान/i.test(q)) {
      const kind = /auto|driver|fare|ऑटो|ड्राइवर|किराया/i.test(q)?'auto-01':/cafe|coffee|café|कॉफी/i.test(q)?'cafe':/shop|दुकान/i.test(q)?'shop':
        /^(?:and |aur |और )?(?:yesterday|कल|kal|today|aaj|आज)[?।.]?$/i.test(q) && ['auto-01','cafe','shop'].includes(context.topic) ? context.topic : null
      remember(kind || 'all')
      const matches = groups.filter(r=>!kind||kind===r.merchant)
      if (!matches.length) return unknown()
      const amount = money(total(matches))
      return say('spend','Confirmed payments: '+amount+'.'+extra,'पुष्ट भुगतान '+amount+'।'+extra)
    }
    if(sensitive) return say('private','I do not store private codes.','मैं निजी कोड सेव नहीं करता।')
    return unknown()
  }
  return {ask,forget}
}

// Inspect an already unlocked journal only. Never initiate a transfer, poll
// the provider, or treat a local debit as proof the recipient received it.
function localStatus(input,snapshot,now){
 if(typeof input!=='string'||input.length>500)return
 const q=input.toLowerCase().normalize('NFKC').replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
   .replace(/’/g,"'").trim()
 if(!/\b(?:receiv(?:e|ed|ing)|got|did .+ get|did(?:n't| not) get|did it go through|payment status|transaction status|pay again|mila|mile|mili|aaya|aaye|pahuncha|hua kya)\b|मिल[ेाी]|आय[ेा]|आए|पहुंच|पहुँच|पेमेंट हुआ|भुगतान हुआ|भुगतान की स्थिति/.test(q))return
 const hindi=/[\u0900-\u097f]|\b(?:mila|mile|mili|nahi|nhi|kya|paise|hua|aaya|aaye|pahuncha)\b/.test(q)
 const reply=(en,hi)=>({intent:'local_status',answer:hindi?hi:en,private:false,cloud:false,context:snapshot.context})
 if(unsafe.test(q))return
 if(secret.test(q))return {...reply('Keep private codes out of payment questions.','निजी कोड साझा न करें।'),private:true}
 const unknown=()=>reply('No matching local proof. Check Activity before paying again.','स्थानीय प्रमाण नहीं मिला। दोबारा भुगतान से पहले इतिहास देखें।')
 const payees=[]
 if(/\b(auto|driver|ramesh|fare|autowala)\b|ऑटो|ड्राइवर|रमेश/.test(q))payees.push('auto-01')
 if(/\b(cafe|coffee)\b|café|कैफे|कॉफी/.test(q))payees.push('cafe')
 if(/\bshop\b|दुकान/.test(q))payees.push('shop')
 const yesterday=/\b(yesterday|kal)\b|कल/.test(q)
 const today=/\b(today|aaj)\b|आज/.test(q)
 const numbers=q.match(/\d+(?:\.\d+)?/g)||[]
 if(payees.length>1||today&&yesterday||numbers.length>1||numbers[0]&&!/^\d{1,7}(?:\.\d{1,2})?$/.test(numbers[0]))return unknown()
 // Unsupported names, dates and amount words must not turn into a broad lookup.
 const vocabulary=new Set(("did does the my his her he she it this that they them you i a an get got receive received receiving says saying said has not yet no didn't hasn't haven't never is was gone through go payment transaction money amount status show check to for should pay again please latest last today yesterday rupees rs inr driver auto autowala ramesh fare cafe café station coffee shop merchant vendor ko usko unko bol bola raha rha hai hain nahi nahin nhi mila mile mili aaya aaye pahuncha hua kya paise paisa rupaye kal aaj ki ka " +
   "क्या हुआ हुई है को पेमेंट पेमेंट्स भुगतान की स्थिति पैसा पैसे रुपये रुपए नहीं मिला मिले मिली आया आए आये पहुंचा पहुँचा बोल रहा कह हैं ड्राइवर ऑटो रमेश कैफे कॉफी दुकान दुकानदार उसे उनको उसको आज कल").toLowerCase().split(' '))
 const words=q.replace(/\d+(?:\.\d+)?/g,' ').replace(/[₹?,!।]/g,' ').replace(/\.(?=\s|$)/g,' ').trim().split(/\s+/)
 if(words.some(w=>!vocabulary.has(w)))return unknown()
 const amount=numbers.length?Math.round(Number(numbers[0])*100):null
 const names=new Map([['auto-01','Ramesh Auto'],['cafe','Station Café'],['shop','Demo shop']])
 const matches=r=>r&&names.has(r.merchant)&&(!payees.length||r.merchant===payees[0])&&
   Number.isSafeInteger(r.amount)&&r.amount>0&&(amount===null||r.amount===amount)
 const label=r=>names.get(r.merchant)+' '+money(r.amount)
 const {pending,draft}=snapshot
 if(!yesterday&&matches(pending))return reply(label(pending)+' pending. Do not pay again. Check status when online.',
   label(pending)+' की पुष्टि बाकी है। दोबारा भुगतान न करें। ऑनलाइन स्थिति जाँचें।')
 if(!yesterday&&matches(draft))return reply('Draft. '+label(draft)+'. Not sent. Check Activity for previous attempts.',
   label(draft)+' का ड्राफ़्ट भेजा नहीं गया। पिछली कोशिशों का इतिहास देखें।')
 const rows=(snapshot.state?.receipts||[]).filter(r=>matches(r)&&Number.isSafeInteger(r.at)&&r.at<=now&&day(r.at)===day(now)-Number(yesterday))
   .sort((a,b)=>b.at-a.at)
 if(!rows.length)return unknown()
 if(rows.length>1&&!/\b(latest|last)\b/.test(q)&&(amount!==null||payees.length||yesterday))
   return reply('Multiple matching demo debits. Check the exact reference in Activity. Do not repay.',
     'कई डेमो भुगतान मिले। इतिहास में सही संदर्भ देखें। दोबारा भुगतान न करें।')
 const row=rows[0]
 const when=new Date(row.at+19800000).toISOString().slice(11,16)+' IST'
 return reply('Local demo debit. '+label(row)+(yesterday?' yesterday at ':' today at ')+when+'. I cannot verify receipt. Do not pay again.',
   'स्थानीय डेमो रिकॉर्ड में '+label(row)+(yesterday?' कल ':' आज ')+when+' पर कटे। मिलने की पुष्टि नहीं है। दोबारा भुगतान न करें।')
}

export function localAsk(wallet,input,snapshot,now=Date.now()){
 uuid(wallet)
 const status=localStatus(input,snapshot,now)
 if(status)return status
 let context=snapshot.context
 const memory=bindContext({get:(w,d)=>context?.day===d?{...context}:null},
  {run:(w,day,destination,budget,topic)=>{context={day,destination,budget,topic}}},
  ()=>{context=null},()=>now)
 const reply=memory.ask(wallet,input,{...snapshot.state,pending:snapshot.pending})
 return {...reply,context}
}
