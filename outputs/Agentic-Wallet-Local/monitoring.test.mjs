import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeLedger} from './server.mjs'
import {makeLinkedAccount} from './linked-account.mjs'
import {walletHealth} from './monitoring.mjs'

const now=100000000
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'wallet-monitor-')),file=join(dir,'test.sqlite')
 const wallet=randomUUID(),other=randomUUID(),clock=()=>now
 const ledger=makeLedger(file,clock),db=new DatabaseSync(file)
 const linked=makeLinkedAccount({db,clock,credit:()=>{throw Error('unavailable')}})
 const reader=new DatabaseSync(file,{readOnly:true})
 t.after(()=>{reader.close();db.close();ledger.close();rmSync(dir,{recursive:true,force:true})})
 const call=(op,data={},w=wallet)=>ledger.request(op,{...data,wallet:w})
 call('state')
 call('state',{},other)
 function pay(w=wallet,confirm=true){
  const data={merchant:'auto-01',amount:2541,id:randomUUID()}
  const {token}=call('prepare',data,w)
  assert.ok(token)
  if(confirm)for(let i=0;i<2;i++)assert.equal(call('confirm',{...data,token},w).status,'paid')
  return data.id
 }
 function load(defer){
  const ticket=(kind,amount)=>linked.prepare({wallet,kind,amount,id:randomUUID()})
  assert.equal(linked.approve(ticket('link',0)).status,'linked')
  const fund=ticket('fund',3821)
  assert.equal(linked.approve(fund,{defer}).status,'pending')
  return fund
 }
 return {db,wallet,other,reader,pay,load,call,read:(time=now)=>walletHealth(reader,wallet,time)}
}

test('blocker | count settled merchant transfers once, excluding loads, reviews and other wallets',t=>{
 const b=setup(t)
 const id=b.pay()
 b.pay(b.other)
 b.pay(b.wallet,false)
 assert.equal(b.call('fund',{id:randomUUID(),amount:1234}).ok,true)
 const result=b.read()
 assert.equal(result.level,'ok')
 assert.equal(result.completedDebits,1)
 assert.equal(result.pendingLoads,0)
 assert.equal(result.agingLoads,0)
 assert.equal(result.paused,false)
 assert.equal(result.reconciled,true)
 assert.deepEqual(result.reasons,[])
 for(const value of [id,b.wallet,b.other,'auto-01','2541','1234'])assert.ok(!JSON.stringify(result).includes(value))
})

for(const defer of [true,false])test('blocker | '+(defer?'pending':'applying')+' load ages exactly at expiry, read never retries',t=>{
 const b=setup(t)
 const ticket=b.load(defer)
 const before=b.db.prepare('SELECT * FROM demo_bank_tickets').all()
 const fresh=b.read(ticket.expires-1),old=b.read(ticket.expires)
 assert.equal(fresh.level,'review')
 assert.equal(fresh.pendingLoads,1)
 assert.equal(fresh.agingLoads,0)
 assert.equal(old.level,'review')
 assert.equal(old.pendingLoads,1)
 assert.equal(old.agingLoads,1)
 assert.equal(old.completedDebits,0)
 assert.match(old.nextAction,/original/i)
 assert.ok(old.summary.length)
 assert.notDeepEqual(old.reasons,fresh.reasons)
 assert.equal(walletHealth(b.reader,b.other,ticket.expires).level,'ok')
 for(const value of [ticket.id,ticket.wallet,ticket.binding,ticket.nonce,'3821'])assert.ok(!JSON.stringify(old).includes(value))
 assert.deepEqual(b.db.prepare('SELECT * FROM demo_bank_tickets').all(),before)
 b.db.exec("UPDATE demo_bank_tickets SET stage='declined' WHERE kind='fund'")
 assert.equal(b.read().level,'ok')
})

test('blocker | pause and broken pair outrank pending loads and suppress an untrusted count',t=>{
 const b=setup(t)
 b.pay()
 b.load(true)
 b.db.exec('UPDATE operator_pause SET paused=1')
 assert.equal(b.read().level,'stop')
 assert.equal(b.read().paused,true)
 assert.equal(b.read().reconciled,true)
 b.db.exec("DELETE FROM demo_postings WHERE side='credit'")
 const result=b.read()
 assert.equal(result.level,'stop')
 assert.equal(result.reconciled,false)
 assert.equal(result.completedDebits,null)
 assert.ok(result.reasons.includes('posting_mismatch'))
 assert.ok(result.reasons.includes('paused'))
 b.db.exec('UPDATE operator_pause SET paused=0')
 assert.equal(b.read().level,'stop')
})

test('blocker | unknown wallet, invalid clock and unreadable state fail closed without raw details',t=>{
 const b=setup(t),unknown=randomUUID()
 for(const report of [walletHealth(b.reader,unknown,now),b.read(NaN),walletHealth({get isTransaction(){throw Error(unknown)}},b.wallet,now)]){
  assert.equal(report.level,'stop')
  assert.equal(report.completedDebits,null)
  assert.ok(!JSON.stringify(report).includes(unknown))
 }
 b.db.exec('DELETE FROM operator_pause')
 assert.equal(b.read().level,'stop')
 assert.equal(b.reader.isTransaction,false)
})

test('blocker | monitor excludes uncommitted data and leaves caller transaction open',t=>{
 const b=setup(t)
 b.db.exec('BEGIN IMMEDIATE; UPDATE operator_pause SET paused=1')
 try{
  assert.equal(walletHealth(b.db,b.wallet,now).level,'stop')
  assert.equal(b.db.isTransaction,true)
  assert.equal(b.db.prepare('SELECT paused FROM operator_pause').get().paused,1)
  assert.equal(b.read().level,'ok')
 }finally{b.db.exec('ROLLBACK')}
 assert.equal(b.read().paused,false)
})

test('blocker | unknown load response with committed credit never counts as a merchant debit',t=>{
 const b=setup(t),ticket=b.load(false)
 assert.equal(b.call('fund',{id:ticket.id,amount:ticket.amount}).ok,true)
 const result=b.read(ticket.expires)
 assert.equal(result.completedDebits,0)
 assert.equal(result.agingLoads,1)
 assert.equal(result.reconciled,true)
 assert.equal(result.level,'review')
 assert.equal(b.db.prepare('SELECT stage FROM demo_bank_tickets WHERE id=?').get(ticket.id).stage,'applying')
})
