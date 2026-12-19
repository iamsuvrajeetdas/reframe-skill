import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeLedger} from './server.mjs'
import {createInvoice} from './invoice.mjs'
import {instruction} from './public/compare.js'
import {readPostingPair,reconcileWallet} from './postings.mjs'

const now=100000000
function build(t,seed){
 const dir=mkdtempSync(join(tmpdir(),'demo-postings-')),file=join(dir,'test.sqlite')
 const wallet=randomUUID(),db=new DatabaseSync(file)
 seed?.(db,wallet)
 let ledger=makeLedger(file,()=>now)
 t.after(()=>{ledger.close();db.close();rmSync(dir,{recursive:true,force:true})})
 const call=(op,fields={})=>ledger.request(op,{...fields,wallet})
 const prepare=(amount,merchant='auto-01',invoice)=>{
  const d={id:randomUUID(),merchant,amount,invoice}
  const r=call('prepare',d)
  assert.equal(r.ok,true)
  return {...d,token:r.token}
 }
 return {db,wallet,file,call,prepare,restart(){ledger.close();ledger=makeLedger(file,()=>now)},
   pair:id=>readPostingPair(db,wallet,id),verify:()=>reconcileWallet(db,wallet)}
}
const expected=(id,amount,from,to,origin='posted')=>({id,amount,at:now,origin,
 debit:{account:from,paise:-amount},credit:{account:to,paise:amount}})
function failCredit(db){
 db.exec(`CREATE TRIGGER test_abort_credit BEFORE INSERT ON demo_postings
  WHEN NEW.side='credit' BEGIN SELECT RAISE(ABORT,'test credit failure'); END;`)
}

test('blocker | wallet payment and load post two opposite legs once, including replay and restart',t=>{
 const {db,wallet,call,prepare,pair,verify,restart}=build(t)
 const d=prepare(12005),load={id:randomUUID(),amount:5123}
 assert.equal(pair(d.id),null)
 assert.equal(call('confirm',{...d,amount:100}).ok,false)
 assert.equal(pair(d.id),null)
 const paid=call('confirm',d)
 assert.deepEqual(call('confirm',d),paid)
 assert.deepEqual(pair(d.id),expected(d.id,12005,'wallet','merchant:auto-01'))
 const funded=call('fund',load)
 assert.deepEqual(call('fund',load),funded)
 assert.deepEqual(pair(load.id),expected(load.id,5123,'bank','wallet'))
 restart()
 assert.equal(readPostingPair(db,randomUUID(),d.id),null)
 assert.equal(call('status',d).status,'paid')
 assert.equal(call('confirm',d).status,'paid')
 assert.equal(call('fund',load).status,'paid')
 assert.deepEqual({...db.prepare('SELECT COUNT(*) n,SUM(paise) total FROM demo_postings WHERE wallet=?').get(wallet)},{n:4,total:0})
 const report=verify()
 assert.equal(report.ok,true)
 assert.equal(report.transfers,2)
 assert.equal(report.balance,43118)
 assert.equal(report.bank,44877)
})

test('blocker | failed test merchant credit rolls back invoice consumption, debit, event and receipt',t=>{
 const {db,call,prepare,pair,verify}=build(t)
 const ref=createInvoice(db,'cafe',4225,now).code.split('/').at(-1)
 const d=prepare(4225,'cafe',ref)
 failCredit(db)
 assert.throws(()=>call('confirm',d),/test credit failure/)
 assert.equal(db.prepare('SELECT used FROM invoices WHERE ref=?').get(ref).used,0)
 assert.equal(call('status',d).status,'unknown')
 assert.equal(pair(d.id),null)
 assert.equal(call('state').state.balance,50000)
 assert.equal(verify().transfers,0)
 db.exec('DROP TRIGGER test_abort_credit')
 assert.equal(call('confirm',d).status,'paid')
 assert.deepEqual(pair(d.id),expected(d.id,4225,'wallet','merchant:cafe'))
 assert.equal(verify().ok,true)
})

test('blocker | failed load credit rolls back simulated bank debit and does not create a receipt',t=>{
 const {db,call,pair,verify}=build(t)
 const load={id:randomUUID(),amount:2345}
 failCredit(db)
 assert.throws(()=>call('fund',load),/test credit failure/)
 const state=call('state').state
 assert.deepEqual([state.balance,state.bank,state.version,state.loads.length],[50000,50000,0,0])
 assert.equal(pair(load.id),null)
 assert.equal(verify().ok,true)
})
test('blocker | the validated demo seller receives the exact delivered total once',t=>{
 const {db,call,pair,verify}=build(t)
 const r=call('propose',{window:'day',product:'amul',sku:'BigBasket-amul',plan:instruction('find cheapest')}).review
 const changed={...r,approved:true,quote:{...r.quote,seller:'untrusted'}}
 assert.equal(call('confirm',changed).ok,false)
 assert.equal(pair(r.id),null)
 const d={...r,approved:true}
 failCredit(db)
 assert.throws(()=>call('confirm',d),/test credit failure/)
 const stock=()=>db.prepare('SELECT available FROM stock WHERE sku=?').get(r.sku).available
 assert.equal(stock(),100)
 db.exec('DROP TRIGGER test_abort_credit')
 for(let i=0;i<3;i++)assert.equal(call('confirm',d).status,'paid')
 assert.equal(stock(),99)
 assert.deepEqual(pair(r.id),expected(r.id,7700,'wallet','merchant:BigBasket-@demo'))
 assert.equal(verify().ok,true)
})
test('blocker | migration reconstructs only completed events and preserves balances and review history',t=>{
 const id=randomUUID(),load=randomUUID(),draft=randomUUID()
 const {call,pair,verify,restart}=build(t,(db,wallet)=>{
  db.exec(`CREATE TABLE sessions(wallet TEXT PRIMARY KEY,balance INTEGER,bank INTEGER,version INTEGER);
   CREATE TABLE events(wallet TEXT,id TEXT,merchant TEXT,amount INTEGER,at INTEGER,token TEXT,expires INTEGER,PRIMARY KEY(wallet,id));`)
  db.prepare('INSERT INTO sessions VALUES(?,49000,46500,2)').run(wallet)
  const add=db.prepare('INSERT INTO events(wallet,id,merchant,amount,at) VALUES(?,?,?,?,?)')
  add.run(wallet,id,'cafe',4500,now)
  add.run(wallet,load,null,3500,now)
  add.run(wallet,draft,'auto-01',3000,null)
 })
 for(let i=0;i<2;i++){
  assert.deepEqual(pair(id),expected(id,4500,'wallet','merchant:cafe','backfill'))
  assert.deepEqual(pair(load),expected(load,3500,'bank','wallet','backfill'))
  assert.equal(pair(draft),null)
  const s=call('state').state
  assert.deepEqual([s.version,s.balance,s.bank,s.receipts.length,s.loads.length],[2,49000,46500,1,1])
  assert.equal(verify().ok,true)
  restart()
 }
})

test('blocker | read-only reconciliation detects missing posting and an inconsistent wallet snapshot',t=>{
 const {db,file,wallet,call,prepare,restart}=build(t)
 const d=prepare(5666)
 assert.equal(call('confirm',d).status,'paid')
 const reader=new DatabaseSync(file,{readOnly:true})
 try{
  assert.equal(reconcileWallet(reader,wallet).ok,true)
  assert.deepEqual(readPostingPair(reader,wallet,d.id),expected(d.id,5666,'wallet','merchant:auto-01'))
  db.prepare('UPDATE sessions SET balance=balance+1 WHERE wallet=?').run(wallet)
  assert.equal(reconcileWallet(reader,wallet).ok,false)
  db.prepare('UPDATE sessions SET balance=balance-1 WHERE wallet=?').run(wallet)
  db.prepare("DELETE FROM demo_postings WHERE wallet=? AND side='credit'").run(wallet)
  restart()
  assert.equal(reconcileWallet(reader,wallet).ok,false)
  assert.throws(()=>readPostingPair(reader,wallet,d.id),/posting/i)
  assert.throws(()=>call('status',d),/posting/i)
 }finally{reader.close()}
})

test('blocker | silent dropped credit or balance change cannot mark an event paid',t=>{
 const {db,call,pair,verify}=build(t)
 const load={id:randomUUID(),amount:1400}
 assert.equal(call('state').state.version,0)
 for(const scope of ["INSERT ON demo_postings WHEN NEW.side='credit'",'UPDATE OF balance ON sessions']){
  db.exec('CREATE TRIGGER drop_test BEFORE '+scope+' BEGIN SELECT RAISE(IGNORE); END;')
  assert.throws(()=>call('fund',load),/posting/i)
  db.exec('DROP TRIGGER drop_test')
  assert.equal(pair(load.id),null)
  assert.equal(verify().ok,true)
  assert.equal(verify().transfers,0)
 }
})
test('blocker | a historical order missing seller evidence stays in clearing',t=>{
 const id=randomUUID()
 const {pair,verify}=build(t,(db,wallet)=>{
  db.exec(`CREATE TABLE sessions(wallet TEXT PRIMARY KEY,balance INTEGER,bank INTEGER,version INTEGER);
   CREATE TABLE events(wallet TEXT,id TEXT,merchant TEXT,amount INTEGER,at INTEGER,token TEXT,expires INTEGER,PRIMARY KEY(wallet,id));`)
  db.prepare('INSERT INTO sessions VALUES(?,47000,50000,1)').run(wallet)
  db.prepare("INSERT INTO events(wallet,id,merchant,amount,at) VALUES(?,?,'shop',3000,?)").run(wallet,id,now)
 })
 assert.deepEqual(pair(id),expected(id,3000,'wallet','clearing:legacy','backfill'))
 assert.equal(verify().ok,false)
 assert.equal(verify().clearing,1)
})
test('blocker | a misdirected old credit blocks new debits even if the totals still match',t=>{
 const {db,call,prepare}=build(t)
 const paid=prepare(1000)
 assert.equal(call('confirm',paid).status,'paid')
 const next=prepare(2400)
 db.prepare("UPDATE demo_postings SET account='merchant:cafe' WHERE side='credit' AND id=?").run(paid.id)
 for(const [op,input] of [['confirm',next],['fund',{id:randomUUID(),amount:1500}]]){
   assert.throws(()=>call(op,input),/posting/i)
   assert.equal(call('state').state.version,1)
 }
})
