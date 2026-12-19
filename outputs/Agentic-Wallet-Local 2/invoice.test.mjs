import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {makeLedger} from './server.mjs'
import {createInvoice,lookupInvoice,setupInvoices,consumeInvoice} from './invoice.mjs'
import {invoiceKey} from './public/invoice-code.js'

test('single-use POS invoice fixes amount and verified test payee, fails closed on edits, expiry and replay',()=>{
 let t=1000
 const db=new DatabaseSync(':memory:')
 try{
  setupInvoices(db)
  for(const amount of [0,-1,0.5,100001,'10'])assert.throws(()=>createInvoice(db,'cafe',amount,t))
  assert.throws(()=>createInvoice(db,'other',100,t))
  const one=createInvoice(db,'cafe',7535,t)
  const key=invoiceKey(one.code)
  assert.equal(typeof key,'string')
  for(const code of ['https://example.org/?'+one.code,one.code+'?am=100',one.code+'\n','buddy-demo://invoice/wrong'])assert.equal(invoiceKey(code),null)
  const offer=lookupInvoice(db,key,t)
  assert.equal(offer.amount,7535)
  assert.equal(offer.name,'Station Café')
  assert.equal(lookupInvoice(db,randomUUID(),t),null)
  assert.equal(consumeInvoice(db,key,'auto-01',7535,t),false)
  assert.equal(consumeInvoice(db,key,'cafe',7536,t),false)
  assert.equal(consumeInvoice(db,key,'cafe',7535,t),true)
  assert.equal(lookupInvoice(db,key,t),null)
  assert.equal(consumeInvoice(db,key,'cafe',7535,t),false)
  const two=createInvoice(db,'auto-01',7691,t)
  t+=300000
  assert.equal(lookupInvoice(db,invoiceKey(two.code),t),null)
  assert.equal(consumeInvoice(db,invoiceKey(two.code),'auto-01',7691,t),false)
 }finally{db.close()}
})
test('no debit with an unknown invoice reference',()=>{
 const ledger=makeLedger(':memory:')
 try{
  const payload={wallet:randomUUID(),id:randomUUID(),invoice:randomUUID(),merchant:'auto-01',amount:217}
  const result=ledger.request('prepare',payload)
  assert.equal(result.ok,false)
  assert.equal(result.state.balance,50000)
 }finally{ledger.close()}
})

import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
function pos(t){
 const directory=mkdtempSync(join(tmpdir(),'bpay-bill-'))
 const file=join(directory,'shared.sqlite')
 let now=1000000
 const clock=()=>now
 const db=new DatabaseSync(file)
 setupInvoices(db)
 const ledgers=[makeLedger(file,clock),makeLedger(file,clock)]
 t.after(()=>{for(const l of ledgers)l.close();db.close();rmSync(directory,{recursive:true,force:true})})
 const issue=()=>invoiceKey(createInvoice(db,'cafe',7535,now).code)
 const wallet=ledgers.map(l=>{
  const wallet=randomUUID()
  function call(op,details){return l.request(op,{wallet,...details})}
  function prepare(invoice){
   const d={id:randomUUID(),invoice,merchant:'cafe',amount:7535}
   const r=call('prepare',d)
   assert.ok(r.ok&&r.token)
   return {...d,token:r.token}
  }
  return {prepare,confirm:d=>call('confirm',d),state:()=>call('state').state}
 })
 return {wallet,issue,advance:ms=>now+=ms,open:k=>!!lookupInvoice(db,k,now)}
}
test('two wallets prepare one bill on separate connections, only the first confirmation settles',t=>{
 const {wallet,issue,open}=pos(t)
 const k=issue()
 const [a,b]=wallet
 const first=a.prepare(k),second=b.prepare(k)
 assert.equal(b.confirm(second).status,'paid')
 assert.equal(a.confirm(first).status,'declined')
 assert.equal(b.confirm(second).status,'paid')
 assert.equal(a.state().balance,50000)
 assert.equal(a.state().receipts.length,0)
 assert.equal(b.state().balance,42465)
 assert.deepEqual(b.state().receipts.map(r=>r.id),[second.id])
 assert.equal(open(k),false)
})
test('bill expires during approval before the wallet token expires',t=>{
 const {wallet:[a],issue,advance}=pos(t)
 const k=issue()
 advance(299999)
 const review=a.prepare(k)
 advance(1)
 assert.equal(a.confirm(review).status,'declined')
 assert.equal(a.state().balance,50000)
 assert.equal(a.state().receipts.length,0)
})
test('omitting or swapping the bill on an approved order cannot consume either invoice',t=>{
 const {wallet:[a],issue,open}=pos(t)
 const k=issue(),other=issue()
 const {invoice,...draft}=a.prepare(k)
 assert.equal(a.confirm(draft).status,'declined')
 assert.equal(a.confirm({...draft,invoice:other}).status,'declined')
 assert.ok(open(k)&&open(other))
 assert.equal(a.state().balance,50000)
 assert.equal(a.confirm({...draft,invoice}).status,'paid')
 assert.equal(a.confirm({...draft,invoice:other}).status,'declined')
 assert.equal(a.state().receipts.length,1)
 assert.ok(!open(k)&&open(other))
})
