import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createBankPort} from './bank-port.mjs'

const order=Object.freeze({id:'order-1',account:'acct-1',recipient:'demo-shop',amount:6000,currency:'INR'})
const binding={account:order.account,bindingId:'binding-1',expiresAt:1001}
const consent={...order,bindingId:'binding-1',consentId:'consent-1',expiresAt:1001}
const receipt={...order,receipt:'receipt-1',state:'confirmed'}
function setup(t,overrides={}){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const calls={submit:0,lookup:0}
  const adapter={kind:'test-only',verifyBinding:()=>binding,verifyConsent:()=>consent,
    submit:()=>receipt,lookup:()=>receipt,verifyReceipt:raw=>raw,...overrides}
  for(const name of ['submit','lookup']){
    const fn=adapter[name]
    adapter[name]=(...args)=>{calls[name]++;return fn(...args)}
  }
  const reopen=()=>createBankPort({db,testAdapter:adapter,clock:()=>1000})
  return {db,calls,reopen,port:reopen()}
}
test('disabled by default and incomplete connector cannot be enabled by order fields',async()=>{
  for(const port of [createBankPort(),createBankPort({testAdapter:{kind:'test-only'}})]){
    assert.equal(port.readiness().liveTransfers,false)
    assert.equal((await port.submit({...order,approved:true})).state,'disabled')
    assert.equal((await port.status(order.id)).state,'disabled')
  }
})
test('invalid order or client assertion cannot trigger a submission',async t=>{
  const {port,calls}=setup(t)
  for(const change of [{approved:true},{phone:true},{amount:0},{amount:1.2},{recipient:''},{currency:'USD'}])
    assert.equal((await port.submit({...order,...change})).state,'rejected')
  assert.equal(calls.submit,0)
})
test('account, binding, recipient, amount, order and expiry must agree before submission',async t=>{
  for(const bad of [{verifyBinding:()=>null},{verifyBinding:()=>({...binding,account:'other'})},
    {verifyBinding:()=>({...binding,expiresAt:1000})},{verifyConsent:()=>null},
    ...[{account:'other'},{recipient:'other'},{amount:7},{id:'other'},{currency:'USD'},{bindingId:'other'},{expiresAt:1000}]
      .map(change=>({verifyConsent:()=>({...consent,...change})}))]){
    const {port,calls}=setup(t,bad)
    assert.equal((await port.submit(order)).state,'rejected')
    assert.equal(calls.submit,0)
  }
})
test('concurrent confirmations reserve one operation, consume consent once and bind retries',async t=>{
  const {port,calls}=setup(t,{verifyConsent:intent=>({...consent,id:intent.id})})
  await Promise.all(Array.from({length:12},()=>port.submit(order)))
  assert.deepEqual(await port.status(order.id),{state:'confirmed',id:order.id,receipt:receipt.receipt})
  for(const change of [{amount:5},{recipient:'other'},{id:'order-2'}])
    assert.equal((await port.submit({...order,...change})).state,'rejected')
  assert.deepEqual(calls,{submit:1,lookup:0})
})
test('lost reply is recoverable by status alone on a newly created port',async t=>{
  const {port,calls,reopen}=setup(t,{submit:()=>{throw Error('lost reply')}})
  assert.equal((await port.submit(order)).state,'pending')
  const recovered=reopen()
  assert.equal((await recovered.submit(order)).state,'pending')
  assert.equal((await recovered.status('never-seen')).state,'unknown')
  assert.equal((await recovered.status(order.id)).state,'confirmed')
  assert.deepEqual(calls,{submit:1,lookup:1})
})
test('missing, unverified, mismatched or still pending network receipts stay unresolved',async t=>{
  for(const result of [null,{},...[{amount:1},{recipient:'other'},{id:'other'},{account:'other'},{currency:'USD'},
    {receipt:null},{state:'pending'}].map(change=>({...receipt,...change}))]){
    const {port,calls}=setup(t,{verifyReceipt:()=>result})
    assert.equal((await port.submit(order)).state,'pending')
    assert.equal((await port.status(order.id)).state,'pending')
    assert.equal((await port.submit(order)).state,'pending')
    assert.deepEqual(calls,{submit:1,lookup:1})
  }
})
test('verified negative receipt is terminal',async t=>{
  const {port,calls}=setup(t,{submit:()=>({...receipt,state:'failed'})})
  assert.equal((await port.submit(order)).state,'failed')
  assert.equal((await port.submit(order)).state,'failed')
  assert.equal(calls.submit,1)
})
test('an uncommitted reservation cannot trigger dispatch',async t=>{
  const {port,db,calls}=setup(t)
  db.exec('BEGIN')
  assert.equal((await port.submit(order)).state,'rejected')
  db.exec('ROLLBACK')
  assert.equal(calls.submit,0)
})
