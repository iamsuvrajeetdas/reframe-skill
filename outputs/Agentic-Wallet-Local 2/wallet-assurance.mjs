// Test credits only. Two independent loopback processes share a disposable ledger.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {startServer} from './server.mjs'

if(process.argv[2]==='worker'&&process.send){
 const server=startServer()
 server.once('listening',()=>process.send(server.address().port))
 process.on('disconnect',()=>server.close())
}else{
 const dir=await mkdtemp(join(tmpdir(),'wallet-assurance-'))
 const workers=[], wallets=Array.from({length:24},()=>({wallet:randomUUID()}))
 const metrics={pass:false,scope:'Loopback fictional credits, two Node workers sharing SQLite, then one fresh process. No PSP, hardware or cloud.',started:new Date().toISOString(),wallets:wallets.length,requests:0,peakInFlight:0,initialApprovalRequests:0,competingApprovals:0,superseded:0,overCapBlocked:0,postRestartReplays:0,recoveredWallets:0,verifiedReceipts:0,verifiedDebitedPaise:0}
 let active=0
 async function launch(){
  const child=fork(new URL(import.meta.url),['worker'],{env:{DB_PATH:join(dir,'ledger.sqlite'),PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','ignore','inherit','ipc']})
  workers.push(child)
  return 'http://127.0.0.1:'+(await Promise.race([once(child,'message'),once(child,'exit').then(()=>[null])]))[0]
 }
 async function stop(){
  await Promise.all(workers.splice(0).map(async c=>{if(c.exitCode===null&&!c.signalCode){const stopped=once(c,'exit');c.disconnect();await stopped}}))
 }
 let hosts=[]
 async function call(op,data){
  const base=hosts[metrics.requests++%hosts.length]
  metrics.peakInFlight=Math.max(metrics.peakInFlight,++active)
  try{
   const response=await fetch(base+'/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(10000)})
   assert.equal(response.status,200)
   const r=await response.json(),s=r.state
   assert.equal(s.bank,50000)
   assert.equal(s.balance+s.spent,50000)
   assert.ok(s.spent<=30000)
   assert.equal(s.version,s.receipts.length)
   assert.equal(s.receipts.reduce((sum,x)=>sum+x.amount,0),s.spent)
   assert.equal(new Set(s.receipts.map(x=>x.id)).size,s.receipts.length)
   return r
  }finally{active--}
 }
 async function prepare(wallet,merchant,amount){
  const d={wallet,id:randomUUID(),merchant,amount}
  const r=await call('prepare',d)
  assert.ok(r.ok&&r.token)
  return {...d,token:r.token}
 }
 const parallel=(n,f)=>Promise.all(Array.from({length:n},f))
 try{
  hosts=[await launch(),await launch()]
  for(let i=0;i<wallets.length;i+=4)await Promise.all(wallets.slice(i,i+4).map(async w=>{
   const {wallet}=w
   w.first=await prepare(wallet,'auto-01',17500)
   await parallel(12,async()=>{
    const r=await call('confirm',w.first)
    assert.ok(r.ok&&r.status==='paid'&&r.state.spent===17500&&r.state.receipts[0].id===w.first.id)
    metrics.initialApprovalRequests++
   })
   // The most recent proposal supersedes earlier ones. Only one may settle.
   const drafts=await parallel(6,()=>prepare(wallet,'cafe',12500))
   const outcomes=await Promise.all(drafts.map(d=>call('confirm',d)))
   const paid=outcomes.filter(r=>r.ok&&r.status==='paid')
   const declined=outcomes.filter(r=>!r.ok&&r.status==='declined')
   assert.equal(paid.length,1);assert.equal(declined.length,5)
   metrics.competingApprovals+=outcomes.length;metrics.superseded+=declined.length
   w.second=drafts[outcomes.indexOf(paid[0])]
   await parallel(6,async()=>{
    const r=await call('prepare',{wallet,id:randomUUID(),merchant:'cafe',amount:1})
    assert.ok(!r.ok&&r.status==='declined'&&r.error.includes('daily limit')&&r.state.balance===20000)
    metrics.overCapBlocked++
   })
  }))
  await stop()
  hosts=[await launch()]
  await Promise.all(wallets.map(async({wallet,first,second})=>{
   for(const d of [first,second]){
    const r=await call('status',{wallet,id:d.id})
    assert.equal(r.status,'paid')
    assert.ok(r.state.receipts.some(x=>x.id===d.id&&x.merchant===d.merchant&&x.amount===d.amount))
    const replay=await call('confirm',d)
    assert.ok(replay.ok&&replay.status==='paid')
    metrics.postRestartReplays++
   }
   const {state:s}=await call('state',{wallet})
   assert.equal(s.balance,20000);assert.equal(s.version,2);assert.equal(s.loads.length,0)
   metrics.recoveredWallets++;metrics.verifiedReceipts+=s.receipts.length;metrics.verifiedDebitedPaise+=s.spent
  }))
  metrics.pass=true
 }finally{
  await stop()
  await rm(dir,{recursive:true,force:true})
  console.log(JSON.stringify(metrics,null,2))
 }
}
