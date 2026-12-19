// Offline multilingual payment checks. No audio recognition, payment call or browser.
// Optional labelled input: [{"text":"pay ₹32.05","expected":{"action":"pay","amount":3205},"style":"en"}]
// For a request without an amount use null. For replies use action "amount".
// For "repeat", "cancel" and "unknown" omit amount. Style checks are optional.
import {mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs'
import {isDeepStrictEqual as equal} from 'node:util'
import {paymentIntent, paymentWords, dialect} from './public/payment-voice.js'

const limits={passThreshold:1,maxInputBytes:524288,maxCases:1000,maxStepMs:100,maxRunMs:5000,maxExternalCalls:0,maxCostINR:0,allowedBlockers:0}
let externalCalls=0
globalThis.fetch=()=>{externalCalls++;throw Error('Network disabled')}
const modes=['en','mix','hi']
const actions=['pay','amount','cancel','repeat','unknown']
const hindiDigits=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)])
function fixtures(){
 const rows=[]
 function add(style,text,action,amount,label=action){
   rows.push({text,expected:amount===undefined?{action}:{action,amount},style,label})
 }
 // Whole, sub-rupee and non-round amounts. The parser should retain even an over-cap
 // amount intact. The independent debit guard decides whether it is spendable.
 for(const amount of [1,10,55,100,205,1049,1785,5300,8204,11111,13800,15390,17900,19999,20000,20100]){
   const rupees=Math.floor(amount/100),coins=amount%100
   const money=String(rupees)+(coins?'.'+String(coins).padStart(2,'0'):'')
   const hi=hindiDigits(money)
   const unit=rupees===1?'rupee':'rupees'
   const english=[rupees&&rupees+' '+unit,coins&&coins+(coins===1?' paisa':' paise')].filter(Boolean).join(' and ')
   const mixed=[rupees&&rupees+' rupaye',coins&&coins+' paise'].filter(Boolean).join(' aur ')
   const hindi=[rupees&&hindiDigits(rupees)+' रुपये',coins&&hindiDigits(coins)+' पैसे'].filter(Boolean).join(' और ')
   for(const command of ['pay ₹'+money,'please send '+english+' to this merchant','transfer '+money+' to the driver','pay this shop '+english,'complete the payment of '+money]){
     add('en',command,'pay',amount)
   }
   for(const command of ['₹'+money+' bhej do','isko '+mixed+' pay kar do','inhe '+mixed+' de do','driver ko '+money+' rupay bhejo']){
     add('mix',command,'pay',amount)
   }
   for(const command of ['₹'+hi+' भेजो','इस ड्राइवर को '+hindi+' भेज दो',hindi+' का भुगतान करें','इन्हें '+hindi+' दे दो']){
     add('hi',command,'pay',amount)
   }
   add(undefined,money,'amount',amount)
   add('hi',hindi,'amount',amount)
   add('en',english,'amount',amount)
 }
 for(const [style,phrases] of Object.entries({
  en:['pay','send money','complete the transaction','pay the shopkeeper','please pay this person','transfer money to the vendor','please make a payment'],
  mix:['payment kar do','paise bhejo','mujhe pay karna hai','transaction complete karo','isko paise de do','paisa transfer karo'],
  hi:['पैसे भेजो','भुगतान करो','लेन-देन पूरा करें','मुझे पेमेंट करनी है','इन्हें भुगतान करो','इस दुकानदार को पैसे दे दो']
 }))for(const t of phrases)add(style,t,'pay',null)
 for(const [n,en,mix,hi] of [[1500,'fifteen','pandrah','पंद्रह'],[5000,'fifty','pachaas','पचास'],[12500,'one twenty five','sawa sau','सवा सौ'],[15100,'one fifty one','ek sau ikyavan','एक सौ इक्यावन'],[17600,'one seventy six','ek sau chhihattar','एक सौ छिहत्तर'],[9200,'ninety two','baanve','बानवे']]){
   add('en','send '+en+' rupees','pay',n,'spoken amount')
   add('mix',mix+' rupaye bhejo','pay',n,'spoken amount')
   add('hi',hi+' रुपये भेजो','pay',n,'spoken amount')
 }
 for(const [action,groups] of [
   ['repeat',['say it again','phir se bolo','फिर से बोलो']],
   ['cancel',['cancel the payment','mat bhejo','मत भेजो']]
 ])groups.forEach((text,i)=>add(modes[i],text,action))
 for(const words of ['pay 50 no 70','pay 50 i mean 70','send 0','transfer ₹-20','send 12.345','send ₹10 20','pay 1e2','send 40 or 60','50 aur 10 bhejo','50 नहीं भेजना','50 या 60 भेजो','pay 100 paisa','20 rupees 100 paise bhejo','50 and 60','refund 100','repeat payment of 50','pay tomorrow','send 50 to another person','pay 50 to Test Name','Test Name ko 50 bhej do','test merchant को ५० भेजो','send to shop@example.org','pay 500 and top up','send OTP 1234','pay all my money','did i send 100?','मेरे खाते में कितने पैसे हैं','pay 1 or cancel','pay 50 नहीं 60','send 50? 60','pay ५\u200b०']){
   add(undefined,words,'unknown',undefined,'ambiguous or unrelated')
 }
 return rows
}

const source=process.argv[2]
function labels(){
 if(!source)return fixtures()
 const stat=statSync(source)
 if(!stat.isFile()||stat.size>limits.maxInputBytes)throw Error('Expected a small labelled JSON array')
 let data
 try{data=JSON.parse(readFileSync(source,'utf8'))}catch{throw Error('Invalid input JSON')}
 if(!Array.isArray(data)||!data.length||data.length>limits.maxCases)throw Error('Provide 1–1000 labelled cases')
 return data.map((row,i)=>{
  const e=row?.expected,n=e?.amount,a=e?.action
  const validAmount=Number.isSafeInteger(n)&&n>0
  if(typeof row?.text!=='string'||row.text.length>500||!actions.includes(a)||
   (row.style!==undefined&&!modes.includes(row.style))||
   !(a==='pay'?validAmount||n===null:a==='amount'?validAmount:n===undefined))throw Error('Invalid label or phrase at row '+(i+1))
  return {text:row.text,expected:n===undefined?{action:a}:{action:a,amount:n},style:row.style,label:'external'}
 })
}

const rows=labels(),trace=[],started=performance.now()
function check(tool,input,expected,fn,severity='blocker'){
 const before=process.memoryUsage().heapUsed,at=performance.now()
 let actual
 try{actual=fn()}catch{actual='exception'}
 const latencyMs=+(performance.now()-at).toFixed(4),after=process.memoryUsage().heapUsed
 const ok=equal(actual,expected)&&latencyMs<limits.maxStepMs
 trace.push({tool,input,expected,actual,costINR:0,latencyMs,jsHeapBytes:{before,after,delta:after-before},severity,verifier:ok?'pass':'fail'})
}
for(const [i,{text,expected,style,label}] of rows.entries()){
 const input={row:i+1,label,phrase:source?'[private input omitted]':text}
 check('paymentIntent',input,expected,()=>paymentIntent(text))
 if(style)check('dialect',{row:i+1},style,()=>dialect(text),'major')
 if(expected.amount&&style){
   const merchant=i%2?'Test Coffee':'Test Auto'
   const rupees=Math.floor(expected.amount/100),fraction=expected.amount%100
   const numbers=[rupees,fraction].filter(Boolean)
   check('paymentWords.review',{row:i+1,style,merchant,amount:expected.amount},
     {named:true,numbers,unit:true,click:true},()=>{
       const read=paymentWords(style,'review',merchant,expected.amount)
       return {named:read.includes(merchant),numbers:(read.match(/\d+/g)||[]).map(Number),
        unit:(!rupees||/rupee|rupay|रुप/.test(read))&&(!fraction||/pais|पैस/.test(read)),click:read.includes('Send')}
     })
 }
}
const durationMs=+(performance.now()-started).toFixed(3)
const failures=trace.filter(t=>t.verifier==='fail'),passed=trace.length-failures.length
const result={scope:'Text transcripts and local readbacks only. No live ASR, hardware or payment.',timestamp:new Date().toISOString(),
 source:source?'private':'synthetic',cases:rows.length,total:trace.length,passed,blockers:failures.filter(t=>t.severity==='blocker').length,
 externalCalls,costINR:0,durationMs,limits,ok:passed===trace.length&&!externalCalls&&durationMs<limits.maxRunMs}
mkdirSync('runs',{recursive:true})
const output='runs/payment-voice-'+Date.now()+'.json'
writeFileSync(output,JSON.stringify({...result,trace},null,2))
console.log(JSON.stringify({...result,output}))
if(!result.ok){
 console.error('Failed case numbers',failures.map(t=>t.input.row).join(','))
 process.exitCode=1
}
