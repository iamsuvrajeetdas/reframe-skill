import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeLedger} from './server.mjs'

async function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'autopay-')),file=join(dir,'isolated.sqlite')
 let now=1800000000000
 const wallet=randomUUID(),session=randomUUID(),clock=()=>now
 const ledger=makeLedger(file,clock,undefined,{localBank:true}),db=new DatabaseSync(file)
 t.after(()=>{ledger.close();db.close();rmSync(dir,{recursive:true,force:true})})
 const request=(op,x={})=>ledger.request(op,{wallet,...x})
 request('state')
 const {allowAuto,revokeAuto,autoState}=await import('./autopay.mjs')
 const allow=(merchant='auto-01',limit=15000)=>allowAuto(db,{wallet,session,merchant,limit,now,deadline:now+600000})
 const prepare=(amount=6000,merchant='auto-01')=>{
  const data={id:randomUUID(),amount,merchant}
  const {token}=request('prepare',{...data,autoSession:session})
  return {...data,token,autoSession:session}
 }
 return {db,wallet,session,allow,prepare,request,pay:o=>request('auto-confirm',o),
  revoke:()=>revokeAuto(db,wallet,session),tick:n=>now+=n,
  auth:()=>autoState(db,wallet,session,now),state:()=>request('state').state}
}
test('blocker | no consent or wrong wallet session never deducts',async t=>{
 const f=await fixture(t),p=f.prepare()
 f.tick(5100);assert.equal(f.pay(p).status,'declined')
 f.allow();f.tick(5100)
 assert.equal(f.pay(p).status,'declined')
 const q=f.prepare();f.tick(5100)
 assert.equal(f.pay({...q,autoSession:randomUUID()}).status,'declined')
 assert.equal(f.state().balance,50000)
})
test('blocker | one scoped grant charges each reference once with an aggregate cap',async t=>{
 const f=await fixture(t);f.allow()
 const first=f.prepare(9100)
 assert.equal(f.pay(first).status,'declined')
 f.tick(5100);assert.equal(f.pay(first).status,'paid')
 f.pay(first)
 assert.equal(f.auth().remaining,5900)
 const large=f.prepare(6000);f.tick(5100);assert.equal(f.pay(large).status,'declined')
 const last=f.prepare(5900);f.tick(5100);assert.equal(f.pay(last).status,'paid')
 assert.equal(f.auth(),null)
 assert.deepEqual([f.state().bank,f.state().balance,f.state().receipts.length],[50000,35000,2])
})
test('blocker | reject unknown, shop, bank, false caps and substituted recipients',async t=>{
 const f=await fixture(t)
 for(const m of ['shop','fund','paytm','unknown',''])assert.throws(()=>f.allow(m))
 for(const n of [0,-1,1.1,'1000',20001])assert.throws(()=>f.allow('cafe',n))
 f.allow();const p=f.prepare(8500,'cafe');f.tick(5100)
 assert.equal(f.pay(p).status,'declined')
 const q=f.prepare();f.tick(5100)
 for(const patch of [{merchant:'cafe'},{amount:4000},{token:randomUUID()}])assert.equal(f.pay({...q,...patch}).status,'declined')
 assert.equal(f.state().balance,50000)
})
test('blocker | withdrawal, session expiry and review timeout block final debit',async t=>{
 const f=await fixture(t);f.allow();const p=f.prepare();f.tick(5100);f.revoke()
 assert.equal(f.pay(p).status,'declined')
 f.allow();const q=f.prepare();f.tick(31000);assert.equal(f.pay(q).status,'declined')
 f.tick(265000);const r=f.prepare();f.tick(5100);assert.equal(f.pay(r).status,'declined')
 assert.equal(f.state().balance,50000)
})
test('blocker | fresh reference with recent identical merchant and amount requires manual approval',async t=>{
 const f=await fixture(t);f.allow()
 const p=f.prepare();f.tick(5100);assert.equal(f.pay(p).status,'paid')
 const repeat=f.prepare();f.tick(5100)
 assert.equal(f.pay({...repeat,repeatOf:p.id}).status,'declined')
 assert.equal(f.state().receipts.length,1)
})
test('blocker | paused wallet or a failed posting cannot consume allowance',async t=>{
 const f=await fixture(t);f.allow();const p=f.prepare();f.tick(5100)
 f.db.exec('UPDATE operator_pause SET paused=1')
 assert.equal(f.pay(p).status,'declined')
 f.db.exec("UPDATE operator_pause SET paused=0; CREATE TRIGGER stop_auto BEFORE INSERT ON demo_postings BEGIN SELECT RAISE(ABORT,'interrupted'); END")
 assert.throws(()=>f.pay(p))
 assert.deepEqual([f.auth().remaining,f.state().balance],[15000,50000])
})
test('blocker | ordinary spending and auto-pay share the daily limit',async t=>{
 const f=await fixture(t);f.allow('auto-01',20000)
 const p=f.prepare(12000);f.tick(5100);assert.equal(f.pay(p).status,'paid')
 const m=f.prepare(14000);assert.equal(f.request('confirm',m).status,'paid')
 const q=f.prepare(4500);f.tick(5100);assert.equal(f.pay(q).status,'declined')
 assert.equal(f.state().spent,26000)
})
test('major | automatic receipt label survives a later load and an original reference lookup',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'autopay-history-')),file=join(dir,'temp.sqlite')
 let now=1800000000000
 const wallet=randomUUID(),session=randomUUID()
 // The lower-level legacy test harness can issue a synthetic load directly.
 const ledger=makeLedger(file,()=>now),db=new DatabaseSync(file)
 t.after(()=>{ledger.close();db.close();rmSync(dir,{recursive:true,force:true})})
 ledger.request('state',{wallet})
 const {allowAuto}=await import('./autopay.mjs')
 allowAuto(db,{wallet,session,merchant:'cafe',limit:10000,now,deadline:now+600000})
 const pay={wallet,merchant:'cafe',amount:8500,id:randomUUID(),autoSession:session}
 const {token}=ledger.request('prepare',pay);now+=5100
 assert.equal(ledger.request('auto-confirm',{...pay,token}).state.receipts[0].autoPaid,true)
 assert.equal(ledger.request('fund',{wallet,id:randomUUID(),amount:200}).state.receipts[0].autoPaid,true)
 assert.equal(ledger.request('status',{wallet,id:pay.id}).state.receipts[0].autoPaid,true)
})
