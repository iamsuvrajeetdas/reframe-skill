// TEST CREDITS ONLY. No external provider, real credentials or live switch.
// The host supplies an authenticated wallet ID and keeps the ticket server-side.
// Bind the full ticket to WebAuthn and call approve only after verification.
// credit is trusted synchronous host code operating the *existing* demo ledger.
import {hasBank,bankCheck,mayUseBank,bindSource} from './local-bank.mjs'
import {randomUUID} from 'node:crypto'
import {readPostingPair} from './postings.mjs'

const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x)
const fields=['wallet','id','kind','amount','binding','nonce','expires']
const exact=(input,names)=>input&&Object.keys(input).length===names.length&&names.every(k=>Object.hasOwn(input,k))
const ticket=row=>Object.freeze(Object.fromEntries(fields.map(k=>[k,row[k]])))
const lifetime=30_000, linkAge=24*60*60*1000

export function makeLinkedAccount({db,credit,clock=Date.now}){
 if(!db||typeof credit!=='function')throw Error('Test ledger callback required')
 db.exec(`CREATE TABLE IF NOT EXISTS demo_bank_links(
  wallet TEXT PRIMARY KEY,binding TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS demo_bank_tickets(
  id TEXT PRIMARY KEY,wallet TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('link','unlink','fund')),
  amount INTEGER NOT NULL CHECK(amount BETWEEN 0 AND 50000),binding TEXT NOT NULL,
  nonce TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL,ready INTEGER NOT NULL,
  stage TEXT NOT NULL CHECK(stage IN ('review','linked','unlinked','pending','applying','declined','paid'))
 ) STRICT;
 CREATE INDEX IF NOT EXISTS demo_bank_wallet ON demo_bank_tickets(wallet,stage);
 CREATE UNIQUE INDEX IF NOT EXISTS demo_bank_pending ON demo_bank_tickets(wallet) WHERE stage IN ('pending','applying');`)
 const get=(sql,...args)=>db.prepare(sql).get(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 const row=(wallet,id)=>get('SELECT * FROM demo_bank_tickets WHERE wallet=? AND id=?',wallet,id)
 const existing=(w,id)=>get('SELECT 1 FROM events WHERE wallet=? AND id=?',w,id)
 const mark=(id,stage)=>run('UPDATE demo_bank_tickets SET stage=? WHERE id=?',stage,id)
 function locked(fn){
  if(db.isTransaction)throw Error('Test provider needs an independent transaction')
  db.exec('BEGIN IMMEDIATE')
  try{const r=fn();db.exec('COMMIT');return r}
  catch(e){db.exec('ROLLBACK');throw e}
 }
 function state(wallet){
  if(!uuid(wallet))throw Error('Invalid test wallet')
  const link=get('SELECT binding,expires FROM demo_bank_links WHERE wallet=? AND expires>?',wallet,clock())
  const pending=get("SELECT id,amount FROM demo_bank_tickets WHERE wallet=? AND stage IN ('pending','applying')",wallet)
  return {linked:!!link,bank:'Vision Test Bank',masked:'•••• 4242',binding:link?.binding??null,expires:link?.expires??null,
   pending:pending?{...pending}:null}
 }
 const result=(wallet,status)=>({ok:['linked','unlinked','paid'].includes(status),status,account:state(wallet)})
 function prepare(input){
  if(!exact(input,['wallet','id','kind','amount']))return null
  const {wallet,id,kind,amount}=input
  if(!uuid(wallet)||!uuid(id)||!['link','unlink','fund'].includes(kind))return null
  if(kind==='fund'?(!Number.isSafeInteger(amount)||amount<1||amount>50000):amount!==0)return null
  return locked(()=>{
   const account=state(wallet)
   if((kind==='link')===account.linked||account.pending||existing(wallet,id)||get('SELECT 1 FROM demo_bank_tickets WHERE id=?',id))return null
   if(hasBank(db)&&!mayUseBank(db,{wallet,kind,amount}))return null
   const binding=account.binding??randomUUID()
   const expires=Math.min(clock()+lifetime,account.expires??Infinity)
   run("UPDATE demo_bank_tickets SET stage='declined' WHERE wallet=? AND stage='review'",wallet)
   run("INSERT INTO demo_bank_tickets(id,wallet,kind,amount,binding,nonce,expires,ready,stage) VALUES(?,?,?,?,?,?,?,0,'review')",
    id,wallet,kind,amount,binding,randomUUID(),expires)
   if(hasBank(db))bindSource(db,{wallet,id,kind})
   return ticket(row(wallet,id))
  })
 }
 function approve(input,{defer=false}={}){
  if(!exact(input,fields)||!uuid(input.wallet)||!uuid(input.id))return {ok:false,status:'declined'}
  const {wallet,id}=input
  const next=locked(()=>{
   const r=row(wallet,id)
   if(!r||!fields.every(k=>input[k]===r[k]))return 'declined'
   // Replaying a previously authorised load can only report its outcome.
   // Polling the issuer is separate from granting fresh consent.
   if(r.kind==='fund'&&r.stage==='paid')return 'receipt'
   if(r.kind==='fund'&&['pending','applying'].includes(r.stage))return 'already_pending'
   if(r.stage!=='review')return 'declined'
   const a=state(wallet)
   if((hasBank(db)&&!mayUseBank(db,r))||clock()>=r.expires||a.pending||existing(wallet,id)||(r.kind==='link'?a.linked:r.binding!==a.binding)){
    mark(id,'declined');return 'declined'
   }
   if(r.kind==='fund'){
    run("UPDATE demo_bank_tickets SET stage='pending',ready=? WHERE id=?",clock()+(defer?1500:0),id)
    return 'pending'
   }
   if(r.kind==='link')run('INSERT OR REPLACE INTO demo_bank_links(wallet,binding,expires) VALUES(?,?,?)',wallet,r.binding,clock()+linkAge)
   else run('DELETE FROM demo_bank_links WHERE wallet=? AND binding=?',wallet,r.binding)
   const outcome=r.kind==='link'?'linked':'unlinked'
   mark(id,outcome)
   return outcome
  })
  if(next==='already_pending')return result(wallet,'pending')
  return next==='receipt'||(next==='pending'&&!defer)?status(wallet,id):result(wallet,next)
 }
 function status(wallet,id){
  if(!uuid(wallet)||!uuid(id))return {ok:false,status:'unknown'}
  // Atomically claim the right to call the test issuer once. Replays only
  // inspect the original reference. Never hold a write lock through credit.
  const phase=locked(()=>{
   const r=row(wallet,id)
   if(!r||r.kind!=='fund')return 'unknown'
   // No issuer dispatch is possible from the review stage. Treat a lost
   // submission as terminal only once its consent window has closed.
   if(r.stage==='review'){
    if(clock()<r.expires)return 'unknown'
    mark(id,'declined')
    return 'declined'
   }
   if(r.stage!=='pending')return r.stage
   if(clock()>=r.expires||r.binding!==state(wallet).binding||existing(wallet,id)){
    mark(id,'declined');return 'declined'
   }
   if(clock()<r.ready)return 'pending'
   mark(id,'applying')
   return Object.freeze({wallet,id,amount:r.amount})
  })
  let declined=false
  if(typeof phase==='object'){
   try{
    const reply=credit(phase)
    declined=reply?.ok===false&&reply.status==='declined'
   }catch{ /* An uncertain reply is never permission to resubmit. */ }
  }else if(phase!=='applying'&&phase!=='paid')return result(wallet,phase)
  const outcome=locked(()=>{
   const r=row(wallet,id)
   if(r.stage==='declined')return 'declined'
   if(hasBank(db)&&!bankCheck(db,wallet))return 'pending'
   // The paired wallet posting, rather than a callback success flag, proves
   // the fictional load. This also recovers lost replies after a restart.
   const pair=readPostingPair(db,wallet,id)
   if(pair?.origin==='posted'&&pair.amount===r.amount&&pair.debit.account==='bank'&&pair.credit.account==='wallet'){
    if(r.stage!=='paid')mark(id,'paid')
    return 'paid'
   }
   // Local debit and credit are atomic. Once the ticket expires the DB
   // cannot apply it, so an absent pair can safely release the reservation.
   if((declined||(hasBank(db)&&clock()>=r.expires))&&!pair&&r.stage==='applying'){mark(id,'declined');return 'declined'}
   return 'pending'
  })
  return result(wallet,outcome)
 }
 return Object.freeze({state,prepare,approve,status})
}
