// Run against an isolated test-credit database. Each run adds new wallets.
import {randomUUID as uid} from 'node:crypto'
import {performance} from 'node:perf_hooks'
const base = process.env.URL || process.env.BASE_URL || 'http://127.0.0.1:4188'
const start = performance.now()
const heap = () => process.memoryUsage().heapUsed
const initial = heap()
let peak = initial
const scenarios = [], all = []
const round = x => Math.round(x*100)/100
function stats(samples, ms) {
  const sorted = [...samples].sort((a,b)=>a-b)
  const pct = p => sorted.length ? round(sorted[Math.ceil(sorted.length*p)-1]) : null
  return {requests:samples.length, durationMs:round(ms), requestsPerSec:round(samples.length*1000/ms),
    latencyMs:{p50:pct(.5),p95:pct(.95),p99:pct(.99)}}
}
async function pool(count,workers,fn) {
  let i=0
  await Promise.all(Array.from({length:workers},async()=>{while(i<count)await fn(i++)}))
}
async function scenario(name,n,run) {
  const t=performance.now(), samples=[], errors={}, volume={}
  const wallets=Array.from({length:n},()=>uid())
  let checked=0,violations=0,active=0,peakConcurrent=0,expectedDeclines=0,dropped=0
  function check(ok,reason) {if(!ok)errors[reason]=(errors[reason]||0)+1}
  function inspect(s) {
    const sum=rows=>rows.reduce((a,b)=>a+b.amount,0)
    const payments=sum(s.receipts), loads=sum(s.loads)
    const rows=s.receipts.concat(s.loads)
    checked++
    const conserved=s.bank===50000-loads && s.balance===50000+loads-payments &&
      s.bank+s.balance+payments===100000 && s.bank>=0 && s.balance>=0 &&
      s.spent>=0 && s.spent<=30000 && s.spent<=payments &&
      s.version===rows.length && rows.every(r=>Number.isSafeInteger(r.amount)&&r.amount>0) &&
      new Set(rows.map(r=>r.id)).size===rows.length
    if(!conserved) violations++
    check(conserved,'ledger_invariant')
  }
  async function send(op,data,expect='ok') {
    const before=performance.now()
    volume[op]=(volume[op]||0)+1
    peakConcurrent=Math.max(++active,peakConcurrent)
    try{
      const response=await fetch(new URL('/api/'+op,base),{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(data),signal:AbortSignal.timeout(5000),redirect:'error'})
      if(!response.ok){check(false,'http_'+response.status);return {}}
      // Discard after headers so the server has committed. No application receipt is consumed.
      if(expect==='drop'){await response.body.cancel();dropped++;return {}}
      const result=await response.json()
      inspect(result.state)
      if(expect==='declined'){
        const blocked=result.ok===false&&result.status==='declined'
        check(blocked,'expected_decline')
        if(blocked)expectedDeclines++
      }else if(expect!=='mixed')check(result.ok===true&&(expect==='ok'||result.status===expect),'unexpected_'+op)
      return result
    }catch(e){check(false,e.name==='TimeoutError'?'timeout':e instanceof SyntaxError?'bad_json':'transport_or_schema');return {}}
    finally {
      active--
      samples.push(performance.now()-before)
      if(samples.length%16===0)peak=Math.max(peak,heap())
    }
  }
  const draft=(wallet,amount=12000)=>({wallet,id:uid(),merchant:'auto-01',amount})
  async function prepare(d){
    const {token}=await send('prepare',d)
    check(Boolean(token),'missing_token')
    return {...d,token}
  }
  const state=async wallet=>(await send('state',{wallet})).state
  try{await run({wallets,check,send,prepare,draft,state})}catch{check(false,'scenario_failure')}
  const count=Object.values(errors).reduce((a,b)=>a+b,0)
  scenarios.push({name,pass:count===0,wallets:n,peakConcurrent,volume,...stats(samples,performance.now()-t),
    errorCount:count,errors,expectedDeclines,discardedResponses:dropped,ledgerSnapshotsChecked:checked,ledgerViolations:violations})
  all.push(...samples)
}
await scenario('concurrent duplicate confirmations',8,async({wallets,prepare,draft,send,check,state})=>{
  await pool(wallets.length,3,async i=>{
    const w=wallets[i],d=await prepare(draft(w))
    await pool(16,16,()=>send('confirm',d,'paid'))
    const s=await state(w)
    check(s?.balance===38000&&s.receipts.length===1&&s.receipts[0].id===d.id,'duplicate_debit')
  })
})
await scenario('daily cap contention',8,async({wallets,prepare,draft,send,check,state})=>{
  await pool(wallets.length,3,async i=>{
    const w=wallets[i]
    await send('confirm',await prepare(draft(w,18000)),'paid')
    const proposals=await Promise.all(Array.from({length:8},()=>prepare(draft(w,12000))))
    const replies=await Promise.all(proposals.map(d=>send('confirm',d,'mixed')))
    check(replies.filter(r=>r.ok&&r.status==='paid').length===1&&replies.filter(r=>r.ok===false&&r.status==='declined').length===7,'contested_winner_count')
    await send('prepare',draft(w,1),'declined')
    const s=await state(w)
    check(s?.spent===30000&&s.receipts.length===2&&s.balance===20000,'cap_breach')
  })
})
await scenario('concurrent duplicate funding',8,async({wallets,send,check,state})=>{
  await pool(wallets.length,3,async i=>{
    const w=wallets[i], d={wallet:w,id:uid(),amount:8000}
    await pool(16,16,()=>send('fund',d,'paid'))
    await send('fund',{...d,amount:1},'declined')
    const s=await state(w)
    check(s?.balance===58000&&s.bank===42000&&s.loads.length===1&&s.loads[0].id===d.id,'duplicate_fund')
  })
})
await scenario('lost confirmation body recovered by status',16,async({wallets,send,check,prepare,draft})=>{
  await pool(wallets.length,8,async i=>{
    const wallet=wallets[i], d=await prepare(draft(wallet))
    const ref={wallet,id:d.id}
    await send('status',ref,'unknown')
    await send('confirm',d,'drop')
    const {state:s}=await send('status',ref,'paid')
    check(s?.receipts.length===1&&s.receipts[0].id===d.id&&s.balance===38000,'unreconciled')
  })
})
await scenario('approval substitution and wallet isolation',16,async({wallets,send,check,prepare,draft,state})=>{
  await pool(8,4,async i=>{
    const a=await prepare(draft(wallets[i],21000))
    const b=await prepare({...a,wallet:wallets[i+8],token:undefined})
    await Promise.all([{amount:100},{merchant:'cafe'},{id:uid()},{wallet:b.wallet},{token:b.token},{phone:'true'},{phone:false}]
      .map(change=>send('confirm',{...a,phone:true,...change},'declined')))
    check((await state(a.wallet))?.version===0&&(await state(b.wallet))?.version===0,'unauthorized_mutation')
    await send('confirm',{...a,phone:true},'declined')
    check((await state(b.wallet))?.version===0,'cross_wallet_write')
  })
})
await scenario('parallel state reads',32,async({wallets,send,check})=>{
  await pool(1024,32,async i=>{
    const {state:s}=await send('state',{wallet:wallets[i%wallets.length]})
    check(s?.version===0&&s.balance===50000&&s.bank===50000,'read_mismatch')
  })
})
const pass=scenarios.every(s=>s.pass)
const total=k=>scenarios.reduce((v,s)=>v+s[k],0)
const end=heap()
console.log(JSON.stringify({pass,scope:'HTTP test-credit ledger only. Client wall time includes queueing. Business declines are expected in negative tests.',
  wallets:total('wallets'),...stats(all,performance.now()-start),errorCount:total('errorCount'),
  ledgerSnapshotsChecked:total('ledgerSnapshotsChecked'),ledgerViolations:total('ledgerViolations'),
  driverHeapBytes:{initial,sampledPeak:Math.max(peak,end),end},scenarios},null,2))
if(!pass)process.exitCode=1
