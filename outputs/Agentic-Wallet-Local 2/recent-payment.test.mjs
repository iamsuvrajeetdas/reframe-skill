import test from 'node:test'
import assert from 'node:assert/strict'
import {recentDebit,repeatAccepted} from './recent-payment.mjs'

const now=1720000000000, prior={at:now-30000,merchant:'auto-01',amount:8500,id:'demo-1'}
const order={merchant:'auto-01',amount:8500}
test('blocker | a fresh, unbilled repeat needs a separate choice bound to the previous receipt',()=>{
 assert.deepEqual(recentDebit([prior],order,now),prior)
 const repeat={...order,repeatOf:prior.id}
 assert.equal(repeatAccepted(repeat,{}),false)
 assert.equal(repeatAccepted(repeat,{repeatOf:'another'}),false)
 assert.equal(repeatAccepted(repeat,{repeatOf:'demo-1'}),true)
 assert.equal(repeatAccepted(order,{}),true)
 assert.equal(repeatAccepted(order,{repeatOf:'demo-1'}),false)
})
test('major | a different merchant, amount, expired lookback, new single-use bill or non-payment stays distinct',()=>{
 for(const change of [{merchant:'cafe'},{amount:10},{invoice:'new'},{merchant:'shop'},{merchant:'fund'}])
  assert.equal(recentDebit([prior],{...order,...change},now),null)
 assert.equal(recentDebit([prior],order,prior.at+120000),null)
 assert.equal(recentDebit([prior],order,prior.at+119999).id,prior.id)
 assert.equal(recentDebit([],order,now),null)
})
