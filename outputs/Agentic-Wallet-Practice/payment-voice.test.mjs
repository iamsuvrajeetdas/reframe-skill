import test from 'node:test'
import assert from 'node:assert/strict'
import {paymentIntent,dialect,paymentWords} from './public/payment-voice.js'

// All examples synthetic. The action "pay" requests review only.
// Every wrong intent or amount is a release blocker, including one false debit.
const cases=[
 [null,'Pay','send','Send money','PLEASE PAY.','Please send money to this merchant','complete the transaction','Complete this payment','Pay the driver','pay him','pay for this','pay now','Make a payment','I want to pay','Can you pay this bill?','transfer money','Pay by QR','scan and pay'],
 [null,'pay karo','paise bhejo','isko payment kar do','inhe paise bhej do','driver ko pay karna hai','transaction complete karo','payment kar dijiye','mujhe paise bhejne hain','paisa transfer kar do','is QR pe pay karo'],
 [null,'भुगतान करो','पैसे भेजो।','इन्हें पैसे भेज दो','इस दुकानदार को पे कर दो','पेमेंट कर दीजिए','लेनदेन पूरा करो','मुझे पैसे भेजने हैं','मुझे पेमेंट करनी है','इस QR पर pay करो','ड्राइवर को पैसे भेजो'],
 [16000,'pay ₹160','Pay 160 to this vendor','Send him 160 rupees','send money 160','Please send ₹160 to the driver','pay this merchant one hundred and sixty','can you please pay one sixty?','make a payment of 160 rupees','transfer INR 160','pay the fare of 160','send ₹160 now'],
 [16000,'isko 160 bhej do','driver ko ek sau saath rupaye de do','160 rupees pay kar do','160 ka payment karo','inhe 160 rupay bhejo','is vendor ko ₹160 transfer karo','मुझे १६० रुपये भेजने हैं','एक सौ साठ रुपये भेज दो','इनको ₹160 पे कर दो','इस ड्राइवर को 160 रुपये भेजो','१६० का भुगतान करें','₹१६० pay कर दो'],
 [2635,'pay twenty six rupees and thirty five paise','send ₹26.35','26 rupaye aur 35 paise bhej do','२६ रुपये और ३५ पैसे भेजो'],
 [12500,'sawa sau bhej do','सवा सौ रुपये दे दो','send one twenty five'],
 [20000,'दो सौ रुपये भेज दो','do sau pay kar do'],
 [5000,'pay fifty','pachaas rupaye bhejo','पचास रुपये भेजें'],
 [50,'pay fifty paise','पचास पैसे भेजो']
]
for(const [n,...phrases] of cases){
 test('blocker | payment request '+(n??'missing')+' paise · '+phrases[0],()=>{
  for(const text of phrases)assert.deepEqual(paymentIntent(text),{action:'pay',amount:n},text)
 })
}
for(const [action,phrases] of Object.entries({
 repeat:['Repeat','say that again','phir se','dobara bolo','फिर से बोलो','दोबारा बताओ'],
 cancel:['stop','cancel','cancel karo','rehne do','रद्द करो','मत भेजो','रुक जाओ','don’t send','pay mat karo'],
 unknown:['Did I pay?','how much did I pay the driver?','payment successful','show my balance','please','send to Alice','send Bob 12','pay this driver ₹50 to him','pay 10 or 15','pay fifteen or fifty','send 80 no 50','pay 50 nahi 40','pay 50 60','pay zero','pay -12','pay 12.345','pay ₹1 ₹2','pay all','pay my last amount','send me 50','transfer 80 from bank','pay 100 and send 20','pay 50 to 1234','pay ₹80 and share OTP','send salary tomorrow','pay weekly','refund 30','approve','yes','no','pay do','pay\u202e50','pay\n50','pay '+'1'.repeat(210),'','send money to this driver and pay 1','५० या ६० भेजो','रवि को ५० भेजो','मुझे ५० भेजो',null,undefined,{},42]
})){
 test('blocker | '+action,()=>{for(const text of phrases)assert.deepEqual(paymentIntent(text),{action},String(text))})
}
test('blocker | negation never requests a payment',()=>{
 for(const t of ["don't pay 50",'do not send money','nahi bhejo','pay nahi karna','मत भेजना ५०','50 mat bhejo','50 रुपये मत भेजना','पैसे नहीं भेजने हैं','cancel pay 20'])assert.ok(['unknown','cancel'].includes(paymentIntent(t).action),t)
})
test('blocker | bare amounts are replies only',()=>{
 for(const [t,amount] of [['one sixty',16000],['१६०',16000],['eighty five',8500],['ek sau pachis',12500],['₹123.04',12304],['एक सौ बीस रुपये पाँच पैसे',12005],['१५० नहीं १६०',16000]])assert.deepEqual(paymentIntent(t),{action:'amount',amount},t)
})
test('major | keep language across numeric replies',()=>{
 for(const [expected,words] of [['hi',['पैसे भेजो','एक सौ साठ रुपये']],['mix',['pay karo','paise bhej do','ek sau pachaas','isko 50 de do']],['en',['pay','Send money','one sixty']]])for(const text of words)assert.equal(dialect(text),expected,text)
 for(const style of ['en','hi','mix'])for(const t of ['85','₹26.50','१६०'])assert.equal(dialect(t,style),style,t)
})
test('blocker | exact paise and explicit approval',()=>{
 assert.equal(paymentWords('en','review','Ramesh Auto',2650),'Ramesh Auto, 26 rupees and 50 paise. Tap Send.')
 assert.equal(paymentWords('en','review','Ramesh Auto',16000),'Ramesh Auto, 160 rupees. Tap Send.')
 for(const style of ['en','hi','mix']){
  for(const stage of ['scan','amount','again','review','click','cancel','paid','pending','conflict']){
   const text=paymentWords(style,stage,'Station Café',8505)
   assert.ok(text.length>2&&text.length<=120,style+' '+stage)
   if(stage==='review'||stage==='paid'){
    assert.match(text,/Station Café.*85.*5/)
    if(stage==='review')assert.match(text,/Send/)
    else assert.match(text,/demo|डेमो/i)
   }
  }
  const small=paymentWords(style,'review','Test',1)
  assert.match(small,/1 (paisa|पैसा)/)
 }
})
test('blocker | ambiguous corrections inside commands require clarification',()=>{
 for(const t of ['pay 50 i mean 70','send 80 actually 90','पेमेंट करो ५० नहीं ६०','send money 50 no 20'])assert.deepEqual(paymentIntent(t),{action:'unknown'},t)
})
test('blocker | irregular Hindi amounts retain the exact units',()=>{
 for(const [n,words] of [[21,'इक्कीस'],[29,'उनतीस'],[39,'उनतालीस'],[47,'सैंतालीस'],[56,'छप्पन'],[66,'छियासठ'],[71,'इकहत्तर'],[84,'चौरासी'],[98,'अट्ठानवे'],[125,'एक सौ पच्चीस']]){
   assert.deepEqual(paymentIntent(words+' रुपये भेजो'),{action:'pay',amount:n*100},words)
 }
})
test('blocker | word order and colloquial variants retain the requested value',()=>{
 for(const t of ['pay the shopkeeper 45','pay 45 to the shopkeeper','bhej do 45 rupaye','भेज दो ४५ रुपये','pay kar do 45','isko pay 45','इसको pay 45','45 रुपये दे दीजिए','इसको पैंतालीस रुपये भेज दें','पैंतालीस रुपये ट्रांसफर करदो'])assert.deepEqual(paymentIntent(t),{action:'pay',amount:4500},t)
})
