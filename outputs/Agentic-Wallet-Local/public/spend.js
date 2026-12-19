// Local test-credit estimate only. A quote and the ledger still check every order.
const valid=n=>Number.isSafeInteger(n)&&n>=0
const indiaDay=ms=>Math.floor((ms+19800000)/86400000)
function room(state,{pending=false,online=true,now=Date.now(),syncedAt=now}={}){
 if(pending)return {amount:0,reason:'A transaction is pending. '+(online===true?'Check its status before spending.':'Reconnect to check its status.')}
 if(online!==true)return {amount:0,reason:'Offline. Reconnect to check the wallet before spending.'}
 if(!valid(state?.balance)||!valid(state?.spent)||!valid(now)||!valid(syncedAt)||syncedAt>now||
    now>8640000000000000||indiaDay(syncedAt)!==indiaDay(now))
  return {amount:0,reason:'Refresh the wallet to check today’s spending limit.'}
 return {amount:Math.min(state.balance,Math.max(0,30000-state.spent),20000)}
}
export function spendRoom(state,opts={}){
 return room(state,opts??{online:false}).amount
}

// Match an entire question only. Extra personal details, numbers, instructions
// and unrelated text are outside this helper's scope. Nothing is logged or sent.
const english=/^(?:how much (?:can|could) i (?:spend|pay|afford)|what can i (?:afford|buy|spend|pay))(?: (?:right now|now|today|at once|in one payment))?$/
const hinglish=/^(?:(?:abhi|aaj|main|mein) ){0,3}(?:kitna|kitne paise|kya) (?:abhi )?(?:kharch|kharcha|spend|pay|payment|afford|buy|kharid|khareed)(?: kar)? sakt[ai](?: (?:hu|hun|hoon|houn))?(?: abhi)?$/
const hindi=/^(?:(?:अभी|आज|मैं) ){0,3}(?:कितना|कितने पैसे|क्या) (?:अभी )?(?:खर्च|ख़र्च|भुगतान|पे|खरीद|ख़रीद)(?: कर)? सकत[ाी](?: (?:हूँ|हूं|हू))?(?: अभी)?$/
function money(paise){
 const fraction=paise%100
 return '₹'+Math.floor(paise/100).toLocaleString('en-IN')+(fraction?'.'+String(fraction).padStart(2,'0'):'')
}
export function spendingAnswer(text,state,opts={}){
 if(typeof text!=='string'||text.length>140)return null
 const q=text.toLowerCase().trim().replace(/[?!.।]+$/,'').replace(/\s+/g,' ').trim()
 if(!english.test(q)&&!hinglish.test(q)&&!hindi.test(q))return null
 const {amount,reason}=room(state,opts??{online:false})
 if(reason)return reason
 const balance='Demo balance '+money(state.balance)+'. '
 if(!amount)return balance+(state.spent>=30000?'Daily limit reached.':'No funds available.')
 return balance+'You can pay up to '+money(amount)+' in one payment now.'
}
