import {reconcileWallet} from './postings.mjs'

// Fixed vocabulary only. Even a SQLite error can contain private input.
const unavailable=()=>({
 level:'stop',summary:'Wallet checks unavailable.',reasons:['unavailable'],
 nextAction:'Stop payments. Restore monitoring and check the original receipt before retrying.',
 completedDebits:null,pendingLoads:null,agingLoads:null,paused:null,reconciled:false
})

function inspect(db,wallet,now){
 const pause=db.prepare('SELECT paused FROM operator_pause WHERE id=1').get()
 if(!pause||![0,1].includes(pause.paused))return unavailable()
 const check=reconcileWallet(db,wallet)
 if(check.reason==='unknown_wallet')return unavailable()
 // The events primary key is (wallet,id). Reconciliation verifies both legs
 // for every completed event. Never infer success from an HTTP response.
 const completedDebits=check.ok?db.prepare(`SELECT COUNT(*) AS n FROM events
  WHERE wallet=? AND merchant IS NOT NULL AND at IS NOT NULL`).get(wallet).n:null
 const {pendingLoads,agingLoads}=db.prepare(`SELECT COUNT(*) AS pendingLoads,
  COUNT(*) FILTER (WHERE expires<=?) AS agingLoads FROM demo_bank_tickets
  WHERE wallet=? AND kind='fund' AND stage IN ('pending','applying')`).get(now,wallet)
 const paused=pause.paused===1,reasons=[]
 if(!check.ok)reasons.push('posting_mismatch')
 if(paused)reasons.push('paused')
 if(pendingLoads)reasons.push(agingLoads?'aging_load':'pending_load')
 const data={completedDebits,pendingLoads,agingLoads,paused,reconciled:check.ok,reasons}
 if(!check.ok)return {...data,level:'stop',summary:'Wallet records disagree.',
  nextAction:'Stop payments and loads. Reconcile the original postings before resuming.'}
 if(paused)return {...data,level:'stop',summary:'Wallet paused.',
  nextAction:'Check original receipts. Wait for the operator to resume payments.'}
 if(pendingLoads)return {...data,level:'review',
  summary:agingLoads?'Test load past its deadline.':'Test load pending.',
  nextAction:'Check the original load status. Do not submit another load.'}
 return {...data,level:'ok',summary:'Wallet records match.',nextAction:'No action needed.'}
}

export function walletHealth(db,wallet,now=Date.now()){
 try{
  // A separate read snapshot excludes uncommitted debits and never modifies
  // the caller's transaction. No ticket polling, credit, retry or repair.
  if(db.isTransaction||typeof wallet!=='string'||!wallet||!Number.isSafeInteger(now)||now<0)return unavailable()
  db.exec('BEGIN')
  try{return inspect(db,wallet,now)}
  finally{db.exec('ROLLBACK')}
 }catch{return unavailable()}
}
