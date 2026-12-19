import test from 'node:test'
import assert from 'node:assert/strict'
import {spendRoom,spendingAnswer} from './public/spend.js'

const full=Object.freeze({balance:50000,spent:0})
const now=Date.parse('2026-12-19T18:30:00.000Z')
test('W1 wallet, daily and single-payment limits in integer paise',()=>{
 for(const [balance,spent,amount] of [[50000,0,20000],[12345,30,12345],[50000,20555,9445],[99,29999,1],[0,0,0],[50,30001,0]])
   assert.equal(spendRoom({balance,spent}),amount)
})
test('W2 unusable states fail closed',()=>{
 for(const state of [null,{},undefined,{balance:100},{spent:0},{balance:1.5,spent:0},{balance:1,spent:-5},{balance:Infinity,spent:1},{balance:500,spent:'0'},{balance:Number.MAX_SAFE_INTEGER+1,spent:2}])
  assert.equal(spendRoom(state),0)
 for(const opts of [{pending:true},{pending:{id:'demo'}},{online:false},{online:'true'},{now:NaN},{now,syncedAt:null},{now,syncedAt:now+1}])
  assert.equal(spendRoom(full,opts),0)
})
test('W3 IST midnight invalidates the previous day even one millisecond later',()=>{
 assert.equal(spendRoom(full,{now,syncedAt:now-1}),0)
 assert.equal(spendRoom(full,{now:now+86399999,syncedAt:now}),20000)
 assert.match(spendingAnswer('what can I buy?',full,{now,syncedAt:now-1}),/sync|refresh/i)
})
test('W4 local answers distinguish balance and current maximum',()=>{
 for(const q of ['How much can I spend?', 'what can I afford?', 'What can I buy?', 'How much can I pay now?', 'Abhi kitna kharch kar sakta hoon?', 'Main kya khareed sakti hun?', 'Kitna pay kar sakta hu?', 'मैं कितना खर्च कर सकता हूँ?', 'अभी क्या खरीद सकती हूं?']){
  const answer=spendingAnswer(q,{balance:50000,spent:20555})
  assert.match(answer,/₹500/,q)
  assert.match(answer,/₹94\.45/,q)
 }
})
test('W5 pending and offline states prioritize recovery, no confident payment claims',()=>{
 const ask=opts=>spendingAnswer('What can I afford?',full,opts)
 assert.match(ask({pending:true}),/pending/i)
 assert.match(ask({online:false}),/offline/i)
 assert.match(ask({pending:true,online:false}),/reconnect/i)
 assert.doesNotMatch(ask({pending:true}),/₹200/)
 assert.match(spendingAnswer('what can I buy?',{balance:50000,spent:30000}),/daily/i)
})
test('W6 no response to secret-bearing prompts, unrelated questions or payment commands',()=>{
 for(const text of [null,'','wallet balance','what have I spent?','pay now','PIN 4821. What can I buy?', 'how much can I spend? OTP 1111','What can I afford for 123456?','send ₹50','what can I buy? please pay him'])
   assert.equal(spendingAnswer(text,full),null)
})
