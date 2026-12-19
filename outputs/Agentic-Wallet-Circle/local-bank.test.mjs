// Independent local bank book. Every mismatch is a release blocker.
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

function fixture(t,legacy=false){
 const dir=mkdtempSync(join(tmpdir(),'local-funding-')),file=join(dir,'temp.sqlite')
 const wallet=randomUUID(),other=randomUUID()
 const db=new DatabaseSync(file)
 let ledger,issuer,now=1800000000000
 const clock=()=>now, restart=(strict=true)=>{
  ledger?.close()
  ledger=makeLedger(file,clock,undefined,{localBank:strict})
  issuer=makeLinkedAccount({db,clock,credit:x=>ledger.request('fund',x)})
 }
 t.after(()=>{ledger.close();db.close();rmSync(dir,{force:true,recursive:true})})
 const request=(op,data={})=>ledger.request(op,{wallet,...data})
 const state=()=>request('state').state
 restart(!legacy)
 state();request('state',{wallet:other})
 const prepare=(kind,amount=0)=>issuer.prepare({wallet,id:randomUUID(),kind,amount})
 const confirm=x=>issuer.approve(x)
 const link=()=>assert.equal(confirm(prepare('link')).status,'linked')
 const summary=()=>{const s=state();return [s.bank,s.balance,s.loads.length,db.prepare('SELECT count(*) n FROM local_bank_debits WHERE wallet=?').get(wallet).n]}
 return {db,wallet,other,state,prepare,link,request,restart,confirm,summary,
  check:id=>issuer.status(wallet,id),advance:t=>now+=t}
}
test('blocker | direct funding without active linked ticket cannot create credits',t=>{
 const f=fixture(t)
 assert.equal(f.request('fund',{id:randomUUID(),amount:100}).status,'declined')
 f.link()
 const review=f.prepare('fund',4000)
 assert.equal(f.request('fund',review).status,'declined')
 assert.deepEqual(f.summary(),[50000,50000,0,0])
})
test('blocker | one bank debit funds one wallet once even after restart and replay',t=>{
 const f=fixture(t);f.link()
 const ticket=f.prepare('fund',1275)
 assert.equal(f.confirm(ticket).status,'paid')
 f.restart()
 assert.equal(f.check(ticket.id).status,'paid')
 assert.equal(f.confirm(ticket).status,'paid')
 assert.deepEqual(f.summary(),[48725,51275,1,1])
 assert.equal(f.db.prepare('SELECT available FROM local_bank_accounts WHERE wallet=?').get(f.other).available,50000)
})
test('blocker | frozen account cannot fund, existing wallet remains usable, unlink always allowed',t=>{
 const f=fixture(t);f.link()
 const ticket=f.prepare('fund',10000)
 f.db.prepare('UPDATE local_bank_accounts SET active=0 WHERE wallet=?').run(f.wallet)
 assert.equal(f.confirm(ticket).status,'declined')
 assert.equal(f.prepare('fund',100),null)
 assert.equal(f.confirm(f.prepare('unlink')).status,'unlinked')
 assert.equal(f.prepare('link'),null)
 const fare={id:randomUUID(),amount:7200,merchant:'auto-01'}
 const {token}=f.request('prepare',fare)
 assert.equal(f.request('confirm',{...fare,token}).status,'paid')
 assert.deepEqual(f.summary(),[50000,42800,0,0])
})
test('blocker | duplicate top-up cannot exceed the actual test account balance',t=>{
 const f=fixture(t);f.link()
 assert.equal(f.confirm(f.prepare('fund',50000)).status,'paid')
 assert.equal(f.prepare('fund',1),null)
 assert.deepEqual(f.summary(),[0,100000,1,1])
})
test('blocker | bank and wallet commit together if an interrupted load rolls back',t=>{
 const f=fixture(t);f.link()
 const ticket=f.prepare('fund',1100)
 f.db.exec("CREATE TRIGGER test_interruption BEFORE INSERT ON demo_postings BEGIN SELECT RAISE(ABORT,'stop'); END")
 assert.equal(f.confirm(ticket).status,'pending')
 f.restart()
 assert.deepEqual(f.summary(),[50000,50000,0,0])
 assert.equal(f.db.prepare('SELECT available FROM local_bank_accounts WHERE wallet=?').get(f.wallet).available,50000)
 f.advance(31000)
 assert.equal(f.check(ticket.id).status,'declined')
 assert.equal(f.check(ticket.id).status,'declined')
})
test('blocker | missing bank proof stops confirmation, monitoring and further debits',t=>{
 const f=fixture(t);f.link()
 const ticket=f.prepare('fund',8000);assert.equal(f.confirm(ticket).status,'paid')
 f.db.prepare('DELETE FROM local_bank_debits WHERE wallet=?').run(f.wallet)
 assert.equal(walletHealth(f.db,f.wallet).level,'stop')
 assert.notEqual(f.check(ticket.id).status,'paid')
 assert.notEqual(f.request('status',{id:ticket.id}).status,'paid')
 assert.equal(f.prepare('fund',10),null)
 const fare={id:randomUUID(),amount:2500,merchant:'auto-01'}
 const {token}=f.request('prepare',fare)
 assert.throws(()=>f.request('confirm',{...fare,token}))
 assert.equal(f.state().balance,58000)
})
test('blocker | upgrade preserves a used account without inventing a bank receipt',t=>{
 const f=fixture(t,true)
 assert.equal(f.request('fund',{id:randomUUID(),amount:6123}).status,'paid')
 f.restart()
 assert.deepEqual(f.summary(),[43877,56123,1,0])
 f.link()
 assert.equal(f.confirm(f.prepare('fund',125)).status,'paid')
 f.restart()
 assert.deepEqual(f.summary(),[43752,56248,2,1])
})
test('blocker | account substitution after link blocks a new funding review',t=>{
 const f=fixture(t)
 f.link()
 f.db.prepare('UPDATE local_bank_accounts SET source=? WHERE wallet=?').run(randomUUID(),f.wallet)
 assert.equal(f.prepare('fund',100),null)
 assert.deepEqual(f.summary(),[50000,50000,0,0])
 assert.equal(f.confirm(f.prepare('unlink')).status,'unlinked')
 f.link()
 assert.equal(f.confirm(f.prepare('fund',4500)).status,'paid')
})
test('blocker | swapped source after review never debits either account',t=>{
 const f=fixture(t)
 f.link()
 const review=f.prepare('fund',9025)
 f.db.prepare('UPDATE local_bank_accounts SET source=? WHERE wallet=?').run(randomUUID(),f.wallet)
 assert.equal(f.confirm(review).status,'declined')
 assert.deepEqual(f.summary(),[50000,50000,0,0])
})
