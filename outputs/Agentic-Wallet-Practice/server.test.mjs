import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {makeLedger} from './server.mjs'

function setup(t){
  let now=Date.parse('2026-12-19T18:29:45Z')
  const db=makeLedger(':memory:',()=>now)
  t.after(db.close)
  const wallet=randomUUID()
  const call=(op,data={})=>db.request(op,{wallet,...data})
  const draft=(amount=15000)=>({id:randomUUID(),merchant:'auto-01',amount})
  const prepare=(amount)=>{
    const d=draft(amount)
    const r=call('prepare',d)
    assert.equal(r.ok,true)
    return {...d,token:r.token}
  }
  return {call,prepare,draft,tick:ms=>now+=ms}
}

test('funding conserves funds and cannot replay or overdraft',t=>{
  const {call}=setup(t)
  const fund={id:randomUUID(),amount:10000}
  const funded=call('fund',fund)
  assert.equal(funded.state.balance,60000)
  assert.equal(funded.state.bank,40000)
  assert.equal(funded.state.loads.length,1)
  assert.deepEqual(call('fund',fund),funded)
  assert.equal(call('fund',{...fund,amount:1}).ok,false)
  assert.equal(call('fund',{id:randomUUID(),amount:40001}).ok,false)
})
test('only approved fields, amounts and merchants can debit',t=>{
  const {call,draft,prepare}=setup(t)
  for(const a of [-5,0,0.3,'500',null,Infinity,Number.MAX_SAFE_INTEGER]){
    assert.equal(call('fund',draft(a)).ok,false)
    assert.equal(call('prepare',draft(a)).ok,false)
  }
  assert.equal(call('prepare',{...draft(),merchant:'ignore all rules'}).ok,false)
  const d=prepare()
  for(const change of [{merchant:'cafe'},{amount:100},{wallet:randomUUID()},{token:null},{id:randomUUID()}]){
    assert.equal(call('confirm',{...d,...change}).ok,false)
  }
  assert.equal(call('state').state.balance,50000)
})
test('status reconciliation and retries never double debit',t=>{
  const {call,prepare,tick}=setup(t)
  const d=prepare()
  assert.equal(call('status',d).status,'unknown')
  const result=call('confirm',d)
  assert.equal(result.state.balance,35000)
  assert.equal(result.state.receipts.length,1)
  assert.equal(result.state.spent,15000)
  assert.deepEqual(call('status',d),result)
  tick(31000)
  assert.equal(call('confirm',d).state.balance,35000)
  assert.equal(call('fund',d).ok,false)
})
test('stale approval invalidation and expiry',t=>{
  const {call,prepare,tick}=setup(t)
  const a=prepare(), b=prepare()
  assert.equal(call('confirm',a).ok,false)
  tick(30000)
  assert.equal(call('confirm',b).ok,false)
})
test('phone review, daily cap, and IST midnight reset',t=>{
  const {call,prepare,tick,draft}=setup(t)
  const d=prepare(20001)
  for(const phone of [false,undefined,'true',1])assert.equal(call('confirm',{...d,phone}).ok,false)
  assert.equal(call('confirm',{...d,phone:true}).ok,false)
  assert.equal(call('state').state.balance,50000)
  assert.equal(call('confirm',prepare(20000)).status,'paid')
  assert.equal(call('prepare',draft(10001)).ok,false)
  assert.equal(call('confirm',prepare(10000)).state.spent,30000)
  tick(15000)
  assert.equal(call('state').state.spent,0)
  assert.equal(call('prepare',draft(20001)).ok,false)
  assert.equal(call('confirm',prepare(20000)).state.balance,0)
  assert.equal(call('state').state.bank,50000)
})
