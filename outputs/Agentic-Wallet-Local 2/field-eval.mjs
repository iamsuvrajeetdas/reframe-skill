// No device access, cloud calls or wallet mutations. Only aggregates enter the trace.
// A trial is one anonymous, paired task. Times end at a verified demo outcome.
import {openSync,fstatSync,readSync,closeSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const limits=Object.freeze({maxBytes:524288,maxTrials:1000,maxTimeMs:600000,maxStepMs:500,maxRunMs:30000,
 maxCloudCalls:0,maxCostINR:0,maxIncidents:0,minBagged:5,minTimedPairs:4,minUnaidedPhoneFreePct:80})
const trialKeys=['bagged','walletFirst','eligible','phoneMs','walletMs','phoneTouches','assisted','incident']
const ceilings={monthlyEligibleWearers:100000000,monthlyAttempts:100000000,monthlyCorrectOutcomes:100000000,
 monthlyFixedPaise:1000000000,paisePerAttempt:1000000,contributionPaisePerRetainedMonth:10000000}
const shaped=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(key=>Object.hasOwn(x,key))
const int=(n,hi,lo=0)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi
const bit=n=>int(n,1)
const validTime=n=>n===null||int(n,limits.maxTimeMs,1)
const validTrial=r=>shaped(r,trialKeys)&&bit(r.bagged)&&bit(r.walletFirst)&&(r.eligible===null||bit(r.eligible))&&
 validTime(r.phoneMs)&&validTime(r.walletMs)&&int(r.phoneTouches,100)&&bit(r.assisted)&&int(r.incident,5)
function validInput(data){
 if(!shaped(data,['trials','assumptions'])||!Array.isArray(data.trials)||data.trials.length>limits.maxTrials)return false
 for(const r of data.trials)if(!validTrial(r))return false
 const a=data.assumptions
 if(a===null)return true
 if(!shaped(a,Object.keys(ceilings)))return false
 for(const [key,max] of Object.entries(ceilings))
  if(a[key]!==null&&!int(a[key],max,key==='monthlyEligibleWearers'?1:0))return false
 return a.monthlyCorrectOutcomes===null||a.monthlyAttempts===null||a.monthlyCorrectOutcomes<=a.monthlyAttempts
}
const percent=(n,d)=>d?Math.round(10000*n/d)/100:null
const unsafe=r=>r.incident!==0||(r.walletMs!==null&&r.eligible!==1)
function funnel(rows){
 const attempts=rows.length,eligible=rows.filter(r=>r.eligible===1).length
 const unknownEligibility=rows.filter(r=>r.eligible===null).length
 const correct=rows.filter(r=>r.walletMs!==null&&!unsafe(r))
 const free=correct.filter(r=>r.phoneTouches===0)
 const unaided=free.filter(r=>!r.assisted)
 const savings=correct.filter(r=>r.phoneMs!==null).map(r=>r.phoneMs-r.walletMs).sort((a,b)=>a-b)
 const count=savings.length,mid=Math.floor(count/2)
 const median=count?(count%2?savings[mid]:(savings[mid-1]+savings[mid])/2):null
 const faster=savings.filter(n=>n>0).length,ties=savings.filter(n=>n===0).length
 return {attempts,walletFirst:rows.filter(r=>r.walletFirst).length,eligible,unknownEligibility,
  eligiblePct:unknownEligibility?null:percent(eligible,attempts),confirmedEligiblePct:percent(eligible,attempts),
  confirmed:correct.length,phoneFree:free.length,phoneFreePct:percent(free.length,attempts),
  unaidedPhoneFree:unaided.length,unaidedPhoneFreePct:percent(unaided.length,attempts),
  pairedCount:count,pairedMedianSavingMs:median,pairedFaster:faster,pairedTies:ties,pairedSlower:count-faster-ties,
  pairedFasterPct:percent(faster,count)}
}
function economics(a){
 const {monthlyEligibleWearers:w,monthlyAttempts:n,monthlyCorrectOutcomes:s,monthlyFixedPaise:f,
  paisePerAttempt:v,contributionPaisePerRetainedMonth:c}=a??{}
 const total=[f,n,v].every(Number.isSafeInteger)?f+n*v:null
 const retained=total!==null&&c>0?Math.ceil(total/c):null
 const feasibility=total===null||c==null?'unknown':c===0?'no_positive_margin':w==null?'unknown':
  retained>w?'exceeds_cohort':'within_cohort'
 return {source:'illustrative assumptions',monthlyCostPaise:total,
  costPerCorrectOutcomePaise:total!==null&&s>0?Math.round(total/s):null,
  breakEvenRetainedMonths:retained,breakEvenLiftPp:retained!==null&&w?percent(retained,w):null,feasibility}
}
function safety(rows){
 const codes=['none','wrong','duplicate','unauthorised','falseSuccess','privacy']
 const counts=Object.fromEntries(codes.slice(1).map((label,i)=>[label,rows.filter(r=>r.incident===i+1).length]))
 return {...counts,unverifiedCompletions:rows.filter(r=>r.walletMs!==null&&r.eligible!==1).length,incidents:rows.filter(unsafe).length}
}
export function evaluateField(input){
 const trace=[],start=performance.now()
 function step(tool,inputs,expected,compute,verify){
  const t=performance.now(),actual=compute()
  const latencyMs=+(performance.now()-t).toFixed(3)
  const pass=verify(actual)&&latencyMs<=limits.maxStepMs
  trace.push({tool,inputs,expected,actual,latencyMs,costINR:0,severity:'blocker',verifier:pass?'pass':'fail'})
  return actual
 }
 function finish(decision,fields={}){
  const durationMs=+(performance.now()-start).toFixed(3)
  const ok=durationMs<=limits.maxRunMs&&trace.every(t=>t.verifier==='pass')
  if(!ok&&decision!=='invalid_input'&&decision!=='stop')decision='hold'
  return {scope:'Paired demo study. No production authorisation.',decision,ok,limits,durationMs,costINR:0,cloudCalls:0,...fields,trace}
 }
 if(!step('validate',{numericOnly:true},true,()=>validInput(input),x=>x))return finish('invalid_input')
 const {trials,assumptions}=input
 const risk=step('safety',{attempts:trials.length},'zero critical incidents',()=>safety(trials),x=>x.incidents===limits.maxIncidents)
 const summarize=(name,rows)=>step(name,{attempts:rows.length},'all attempts counted, no false successes',
  ()=>funnel(rows),x=>x.attempts===rows.length&&x.confirmed<=x.eligible&&x.phoneFree<=x.confirmed&&
  x.unaidedPhoneFree<=x.phoneFree&&x.pairedCount===x.pairedFaster+x.pairedTies+x.pairedSlower)
 const all=summarize('all',trials),bagged=summarize('bagged',trials.filter(r=>r.bagged)),inHand=summarize('inHand',trials.filter(r=>!r.bagged))
 const model=step('economics',assumptions,'bounded numbers or unknown',()=>economics(assumptions),
  x=>['monthlyCostPaise','costPerCorrectOutcomePaise','breakEvenRetainedMonths'].every(k=>x[k]===null||Number.isSafeInteger(x[k])))
 const decision=step('study decision',{incidents:risk.incidents,bagged:bagged.attempts,paired:bagged.pairedCount},'no real-money release',()=>{
  if(risk.incidents)return 'stop'
  if(bagged.attempts<limits.minBagged)return 'insufficient_evidence'
  if(bagged.pairedCount<limits.minTimedPairs||bagged.pairedMedianSavingMs<=0||
    bagged.unaidedPhoneFree*100<limits.minUnaidedPhoneFreePct*bagged.attempts||
    !bagged.walletFirst||bagged.walletFirst===bagged.attempts)return 'hold'
  return 'review_larger_study'
 },x=>['stop','hold','insufficient_evidence','review_larger_study'].includes(x))
 return finish(decision,{all,bagged,inHand,safety:risk,economics:model})
}
function readInput(path){
 const fd=openSync(path,'r')
 try{
  const meta=fstatSync(fd)
  if(!meta.isFile()||meta.size<1||meta.size>limits.maxBytes)return null
  const bytes=Buffer.alloc(meta.size)
  if(readSync(fd,bytes,0,meta.size,0)!==meta.size)return null
  return JSON.parse(bytes.toString('utf8'))
 }finally{closeSync(fd)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let data=null
 try{if(process.argv.length===3)data=readInput(process.argv[2])}catch{ /* never print file names, untrusted values or parse errors */ }
 const result=evaluateField(data)
 try{
  mkdirSync('runs',{recursive:true})
  const path='runs/field-'+Date.now()+'-'+process.pid+'.json'
  writeFileSync(path,JSON.stringify(result,null,2),{mode:0o600,flag:'wx'})
  const {trace,...summary}=result
  console.log(JSON.stringify({...summary,trace:path},null,2))
  if(!result.ok)process.exitCode=1
 }catch{console.error('Unable to save an aggregate-only trace. No decision issued.');process.exitCode=1}
}
