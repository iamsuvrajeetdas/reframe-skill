import test from 'node:test'
import {strict as assert} from 'node:assert'
import {mkdtempSync,rmSync,existsSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {makeLedger} from './server.mjs'
import {createInvoice} from './invoice.mjs'
import {checkMerchantCredit} from './merchant-check.mjs'

const refusal={ok:false,status:'unverified',liveSettlement:false}
const verified=amountPaise=>({ok:true,status:'demo_credit_verified',amountPaise,currency:'INR',liveSettlement:false})
function build(t){
 const dir=mkdtempSync(join(tmpdir(),'demo-credit-')),file=join(dir,'bpay-local.sqlite')
 const ledger=makeLedger(file),wallet=randomUUID(),db=new DatabaseSync(file)
 t.after(()=>{db.close();ledger.close();rmSync(dir,{recursive:true,force:true})})
 function draft(amount=16000,merchant='auto-01',invoice=undefined,id=randomUUID(),owner=wallet){
  const order={wallet:owner,id,merchant,amount,invoice}
  const approved=ledger.request('prepare',order)
  assert.equal(approved.ok,true)
  return {...order,token:approved.token}
 }
 const pay=d=>assert.equal(ledger.request('confirm',d).status,'paid')
 const check=d=>checkMerchantCredit(d.merchant,d.id,file)
 return {db,ledger,wallet,dir,file,draft,pay,check}
}
function cli(cwd,args,dbPath){
 const env={...process.env,NODE_NO_WARNINGS:'1'}
 if(dbPath)env.DB_PATH=dbPath
 else delete env.DB_PATH
 const r=spawnSync(process.execPath,[fileURLToPath(new URL('./merchant-check.mjs',import.meta.url)),...args],{cwd,env,encoding:'utf8',timeout:5000})
 assert.equal(r.stderr,'')
 return [r.status,JSON.parse(r.stdout)]
}

test('blocker | one reference verifies one exact merchant credit without changing funds or disclosing identifiers',t=>{
 const {dir,file,draft,pay,check,ledger,wallet}=build(t)
 const d=draft(16005)
 pay(d);pay(d)
 const before=ledger.request('state',{wallet}).state
 assert.deepEqual(check(d),verified(16005))
 assert.deepEqual(cli(dir,[d.merchant,d.id]),[0,verified(16005)])
 assert.deepEqual(cli(dir,[d.merchant,d.id],file),[0,verified(16005)])
 assert.deepEqual(ledger.request('state',{wallet}).state,before)
})
test('blocker | wrong merchant, unknown reference, malformed request and excess arguments return identical generic refusal',t=>{
 const {draft,pay,check,dir}=build(t)
 const d=draft()
 pay(d)
 for(const merchant of ['cafe','auto-02','shop','unrelated label'])assert.deepEqual(check({...d,merchant}),refusal)
 for(const id of [randomUUID(),d.id+' ','X'+d.id.slice(1),'bad-reference',null])assert.deepEqual(check({...d,id}),refusal)
 assert.deepEqual(cli(dir,[d.merchant,d.id,'extra']),[1,refusal])
 assert.deepEqual(cli(dir,['cafe',d.id]),[1,refusal])
})
test('blocker | a review, rejected operation or test bank top-up is never a merchant credit',t=>{
 const {draft,check,ledger,wallet}=build(t)
 const d=draft(8825)
 assert.deepEqual(check(d),refusal)
 assert.equal(ledger.request('confirm',{...d,amount:8000}).ok,false)
 assert.deepEqual(check(d),refusal)
 const id=randomUUID()
 assert.equal(ledger.request('fund',{wallet,id,amount:2000}).status,'paid')
 assert.deepEqual(check({...d,id}),refusal)
})
test('blocker | backfilled receipts, mismatched legs and out-of-balance snapshots fail closed',t=>{
 const {draft,check,pay,db}=build(t)
 const d=draft()
 pay(d)
 for(const sql of [
  "UPDATE demo_postings SET origin='backfill'",
  "UPDATE demo_postings SET account='merchant:cafe' WHERE side='credit'",
  "UPDATE demo_postings SET paise=paise+1 WHERE side='credit'",
  "UPDATE sessions SET balance=balance+1",
  "DELETE FROM demo_postings WHERE side='debit'"
 ]){
  db.exec('BEGIN IMMEDIATE;'+sql+';COMMIT')
  assert.deepEqual(check(d),refusal)
  if(sql.startsWith("UPDATE demo_postings SET origin"))db.exec("UPDATE demo_postings SET origin='posted'")
  if(sql.includes("account="))db.exec("UPDATE demo_postings SET account='merchant:auto-01' WHERE side='credit'")
  if(sql.includes("paise="))db.exec("UPDATE demo_postings SET paise=paise-1 WHERE side='credit'")
  if(sql.includes("balance="))db.exec("UPDATE sessions SET balance=balance-1")
 }
})
test('blocker | same reference across wallets is ambiguous even if the recipient matches',t=>{
 const {draft,pay,check}=build(t)
 const d=draft(7000)
 pay(d)
 pay(draft(7000,'auto-01',undefined,d.id,randomUUID()))
 assert.deepEqual(check(d),refusal)
})
test('blocker | a fixed invoice must agree with the consumed receipt',t=>{
 const {db,draft,pay,check}=build(t)
 const invoice=createInvoice(db,'cafe',8125).code.split('/').at(-1)
 const d=draft(8125,'cafe',invoice)
 pay(d)
 assert.deepEqual(check(d),verified(8125))
 db.prepare('UPDATE invoices SET used=0 WHERE ref=?').run(invoice)
 assert.deepEqual(check(d),refusal)
})
test('blocker | missing database and missing tables disclose no path or details, and create no database',t=>{
 const {dir}=build(t)
 const file=join(dir,'unavailable.sqlite'),args=['auto-01',randomUUID()]
 assert.deepEqual(cli(dir,args,file),[1,refusal])
 assert.equal(existsSync(file),false)
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE placeholder(value TEXT)')
 db.close()
 const before=readFileSync(file)
 assert.deepEqual(checkMerchantCredit(...args,file),refusal)
 assert.deepEqual(readFileSync(file),before)
 writeFileSync(file,'incompatible fixture')
 assert.deepEqual(cli(dir,args,file),[1,refusal])
})

test('blocker | checking a closed ledger never creates journal or WAL sidecars',t=>{
 const dir=mkdtempSync(join(tmpdir(),'closed-demo-')),file=join(dir,'closed demo.sqlite')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const ledger=makeLedger(file)
 const d={wallet:randomUUID(),id:randomUUID(),merchant:'auto-01',amount:16000}
 try{
  const {token}=ledger.request('prepare',d)
  assert.equal(ledger.request('confirm',{...d,token}).status,'paid')
 }finally{ledger.close()}
 const names=readdirSync(dir)
 const before=readFileSync(file)
 assert.deepEqual(checkMerchantCredit(d.merchant,d.id,file),verified(d.amount))
 assert.deepEqual(readFileSync(file),before)
 assert.deepEqual(readdirSync(dir),names)
})
