// Synthetic unit cases only. None of these rows is field evidence.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {evaluateField}=await import('./field-eval.mjs').catch(e=>{
 if(e.code!=='ERR_MODULE_NOT_FOUND')throw e
 return {}
})
const sample=JSON.parse(readFileSync(new URL('./evidence/field-example.json',import.meta.url)))
const row=(patch={})=>({bagged:1,walletFirst:0,eligible:1,phoneMs:9000,walletMs:6000,phoneTouches:0,assisted:0,incident:0,...patch})
const evaluate=(trials=[],changes={})=>evaluateField({trials,assumptions:{...sample.assumptions,...changes}})
test('blocker | no field evidence stays unknown despite positive financial assumptions',()=>{
 const result=evaluateField(sample)
 assert.equal(result.decision,'insufficient_evidence')
 assert.equal(result.all.attempts,0)
 for(const key of ['eligiblePct','phoneFreePct','pairedMedianSavingMs','pairedFasterPct'])assert.equal(result.all[key],null)
 assert.equal(result.economics.source,'illustrative assumptions')
 assert.equal(result.economics.monthlyCostPaise,3000000)
 assert.equal(result.economics.costPerCorrectOutcomePaise,167)
 assert.equal(result.economics.breakEvenRetainedMonths,120)
 assert.equal(result.economics.breakEvenLiftPp,1.2)
 assert.ok(result.trace.length>=4)
 assert.ok(result.trace.every(t=>t.costINR===0&&t.latencyMs>=0&&t.verifier==='pass'))
})
test('blocker | every attempt stays in denominator and passkey touches disqualify phone-free claims',()=>{
 const r=evaluate([row(),row({phoneTouches:1}),row({walletMs:null}),row({eligible:0,walletMs:null}),row({bagged:0,assisted:1})])
 assert.equal(r.all.attempts,5)
 assert.equal(r.all.eligiblePct,80)
 assert.equal(r.all.confirmed,3)
 assert.equal(r.all.phoneFreePct,40)
 assert.equal(r.all.unaidedPhoneFreePct,20)
 assert.equal(r.bagged.attempts,4)
 assert.equal(r.bagged.phoneFreePct,25)
 assert.equal(r.inHand.attempts,1)
 assert.equal(r.all.pairedCount,3)
})
test('major | timing uses within-pair signed savings, preserves losses and ties',()=>{
 const r=evaluate([row(),row({walletMs:12000}),row({walletMs:9000}),row({walletMs:8100}),row({phoneMs:null})])
 assert.equal(r.all.pairedCount,4)
 assert.equal(r.all.pairedMedianSavingMs,450)
 assert.equal(r.all.pairedFasterPct,50)
 assert.equal(r.all.pairedTies,1)
 assert.equal(r.all.pairedSlower,1)
})
test('blocker | unclassified QRs cannot inflate eligibility or disappear',()=>{
 const r=evaluate([row(),row({eligible:null,walletMs:null})])
 assert.equal(r.all.eligiblePct,null)
 assert.equal(r.all.unknownEligibility,1)
 assert.equal(r.all.confirmedEligiblePct,50)
 assert.equal(r.all.phoneFreePct,50)
})
test('blocker | a critical event in either condition overrides apparent pilot success',()=>{
 const base=Array.from({length:5},(_,i)=>row({walletFirst:i%2}))
 assert.equal(evaluate(base).decision,'review_larger_study')
 assert.equal(evaluate(base.map(r=>({...r,phoneTouches:1}))).decision,'hold')
 assert.equal(evaluate(base.map(r=>({...r,walletMs:9001}))).decision,'hold')
 for(const incident of [1,2,3,4,5]){
   const result=evaluate([...base,row({bagged:0,incident})])
   assert.equal(result.decision,'stop')
   assert.equal(result.ok,false)
   assert.equal(result.safety.incidents,1)
   assert.equal(result.inHand.confirmed,0)
 }
 assert.equal(evaluate([row({eligible:0})]).decision,'stop')
 assert.equal(evaluate([row({eligible:null})]).decision,'stop')
})
test('major | uncertainty, zero margins and infeasible contribution remain explicit',()=>{
 assert.equal(evaluate([],{monthlyCorrectOutcomes:0}).economics.costPerCorrectOutcomePaise,null)
 assert.equal(evaluate([],{contributionPaisePerRetainedMonth:0}).economics.breakEvenRetainedMonths,null)
 assert.equal(evaluate([],{contributionPaisePerRetainedMonth:0}).economics.feasibility,'no_positive_margin')
 assert.equal(evaluate([],{monthlyFixedPaise:null}).economics.monthlyCostPaise,null)
 assert.equal(evaluate([],{monthlyEligibleWearers:null}).economics.breakEvenLiftPp,null)
 assert.equal(evaluate([],{contributionPaisePerRetainedMonth:1}).economics.feasibility,'exceeds_cohort')
 assert.equal(evaluate([],{monthlyFixedPaise:2000001}).economics.breakEvenRetainedMonths,121)
 assert.equal(evaluateField({trials:[],assumptions:null}).economics.monthlyCostPaise,null)
})
test('blocker | reject extra keys, raw text, invalid ranges and too many pairs without leaking values',()=>{
 const invalid=[
  null, {...sample,notes:'synthetic-private-value'},
  ...[{name:'synthetic-private-value'},{walletMs:0},{walletMs:600001},{phoneTouches:-1},{phoneTouches:1.5},{incident:6},{bagged:true},{eligible:'1'},{assisted:null},{walletFirst:2}].map(x=>({...sample,trials:[row(x)]})),
  {...sample,trials:Array(1001).fill(row())},
  ...[{monthlyAttempts:8},{monthlyAttempts:1e12},{monthlyFixedPaise:'synthetic-private-value'},{monthlyEligibleWearers:0},{monthlyFixedPaise:NaN},{paisePerAttempt:1.5}].map(x=>({...sample,assumptions:{...sample.assumptions,...x}}))
 ]
 for(const input of invalid){
  const r=evaluateField(input)
  assert.equal(r.ok,false)
  assert.equal(r.decision,'invalid_input')
  assert.ok(!JSON.stringify(r).includes('synthetic-private-value'))
 }
})
test('major | incomplete timing pairs and a single task order cannot advance the pilot',()=>{
 const sameOrder=Array.from({length:5},()=>row())
 assert.equal(evaluate(sameOrder).decision,'hold')
 const mixed=sameOrder.map((r,i)=>({...r,walletFirst:i%2,phoneMs:i<2?null:r.phoneMs}))
 const pending=evaluate(mixed)
 assert.equal(pending.bagged.phoneFreePct,100)
 assert.equal(pending.bagged.pairedCount,3)
 assert.equal(pending.decision,'hold')
 const atThreshold=Array.from({length:5},(_,i)=>row({walletFirst:i%2,walletMs:i===0?null:4200}))
 assert.equal(evaluate(atThreshold).decision,'review_larger_study')
})
