// Contract simulator ONLY. No network client, credential handling or live switch.
// The trusted test adapter represents provider-side verification, never user input.
// Production needs a regulated provider and authenticated, owner-scoped routing,
// protected durable storage and auditable reconciliation. A pending row can mean
// "crashed before dispatch". Do not submit again, resolve through provider status.
const fields=['id','account','recipient','amount','currency']
const methods=['verifyBinding','verifyConsent','submit','lookup','verifyReceipt']
const validId=s=>typeof s==='string' && /^[A-Za-z0-9][A-Za-z0-9_.@:-]{0,127}$/.test(s)
const same=(a,b)=>fields.every(k=>a?.[k]===b[k])
const intentOf=row=>Object.freeze(Object.fromEntries(fields.map(k=>[k,row[k]])))
const rejected=reason=>({state:'rejected',reason})
const disabled=Object.freeze({state:'disabled',reason:'No bank connection'})
const view=row=>row ? {id:row.id,state:row.state,...(row.receipt?{receipt:row.receipt}:{})} : {state:'unknown'}

export function createBankPort({testAdapter,db,clock=Date.now}={}) {
  const ready=!!db && testAdapter?.kind==='test-only' && methods.every(k=>typeof testAdapter[k]==='function')
  const readiness=()=>({mode:ready?'test-only':'disabled',sandboxReady:ready,liveTransfers:false,
    requires:['provider-bound account','transaction-specific provider consent','verified provider receipt','durable status reconciliation']})
  if(!ready)return Object.freeze({readiness,submit:async()=>disabled,status:async()=>disabled})
  db.exec(`CREATE TABLE IF NOT EXISTS bank_test_operations(
    id TEXT PRIMARY KEY, account TEXT NOT NULL,recipient TEXT NOT NULL,amount INTEGER NOT NULL,
    currency TEXT NOT NULL, consent TEXT UNIQUE NOT NULL, state TEXT NOT NULL,receipt TEXT UNIQUE)`)
  const read=db.prepare('SELECT * FROM bank_test_operations WHERE id=?')
  const reserve=db.prepare("INSERT OR IGNORE INTO bank_test_operations(id,account,recipient,amount,currency,consent,state) VALUES (?,?,?,?,?,?,'pending')")
  const finish=db.prepare("UPDATE OR IGNORE bank_test_operations SET state=?,receipt=? WHERE id=? AND state='pending'")
  const prior=(row,intent)=>same(row,intent)?view(row):rejected('order_changed')
  const fresh=x=>Number.isSafeInteger(x?.expiresAt)&&x.expiresAt>clock()
  async function resolve(intent,operation){
    try {
      const raw=await testAdapter[operation](intent)
      const verified=await testAdapter.verifyReceipt(raw,intent)
      if(same(verified,intent)&&validId(verified.receipt)&&['confirmed','failed'].includes(verified.state))
        finish.run(verified.state,verified.receipt,intent.id)
    } catch { /* An ambiguous result never authorizes another submission. */ }
    return view(read.get(intent.id))
  }
  async function submit(input){
    if(!input||typeof input!=='object'||Object.keys(input).some(k=>!fields.includes(k)))return rejected('invalid_order')
    const intent=intentOf(input)
    const {id,account,recipient,amount,currency}=intent
    if(![id,account,recipient].every(validId)||!Number.isSafeInteger(amount)||amount<=0||currency!=='INR')return rejected('invalid_order')
    const row=read.get(id)
    if(row)return prior(row,intent)
    let binding,consent
    try {
      binding=await testAdapter.verifyBinding(account)
      if(binding?.account!==account||!validId(binding.bindingId)||!fresh(binding))return rejected('account_unverified')
      consent=await testAdapter.verifyConsent(intent,binding.bindingId)
      if(!same(consent,intent)||consent.bindingId!==binding.bindingId||!validId(consent.consentId)||
         !fresh(binding)||!fresh(consent))return rejected('consent_unverified')
    } catch {return rejected('verification_unavailable')}
    // Unique IDs fence races across callers. Never dispatch from an open transaction.
    if(db.isTransaction)return rejected('journal_uncommitted')
    const inserted=reserve.run(id,account,recipient,amount,currency,consent.consentId)
    if(!inserted.changes){
      const existing=read.get(id)
      return existing?prior(existing,intent):rejected('consent_already_used')
    }
    return resolve(intent,'submit')
  }
  async function status(id){
    if(!validId(id))return rejected('invalid_id')
    const row=read.get(id)
    return row?.state==='pending'?resolve(intentOf(row),'lookup'):view(row)
  }
  return Object.freeze({readiness,submit,status})
}
