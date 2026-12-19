// Internal simulator only. No NPCI endpoint, credentials or network traffic.
// Synthetic bank balance and recipient credits are derived from one journal.
import {randomUUID} from 'node:crypto'
import {resolveMerchant,isDemoFixedAmount} from './public/merchant.js'
const check=x=>{if(!x)throw Error('Circle demo unavailable')}
export function circleDemo(db,clock=Date.now){
 db.exec(`CREATE TABLE IF NOT EXISTS circle_links(wallet TEXT PRIMARY KEY,tag TEXT,permission TEXT,created INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS circle_transfers(id TEXT PRIMARY KEY,wallet TEXT NOT NULL,merchant TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 20000),permission TEXT NOT NULL,at INTEGER NOT NULL) STRICT;
 CREATE INDEX IF NOT EXISTS circle_history ON circle_transfers(wallet,at);`)
 let review
 const get=(sql,...a)=>db.prepare(sql).get(...a)
 const active=s=>get('SELECT * FROM circle_links WHERE wallet=? AND tag=? AND created<=? AND expires>?',s.wallet,s.tag,clock(),clock())
 const running=()=>check(get('SELECT paused FROM operator_pause WHERE id=1')?.paused===0)
 function state(s){
  const r=active(s)
  const {used}=get('SELECT coalesce(sum(amount),0) used FROM circle_transfers WHERE wallet=?',s.wallet)
  const spent=r?get('SELECT coalesce(sum(amount),0) n FROM circle_transfers WHERE permission=?',r.permission).n:0
  const last=get('SELECT id,merchant,amount FROM circle_transfers WHERE wallet=? ORDER BY rowid DESC LIMIT 1',s.wallet)
  return {ok:true,simulation:true,live:false,linked:!!r,expires:r?.expires,remaining:r?20000-spent:0,balance:50000-used,last:last||null}
 }
 function link(s){
  running();check(!active(s)&&s.expires>clock())
  review=null
  db.prepare('INSERT OR REPLACE INTO circle_links VALUES(?,?,?,?,?)').run(s.wallet,s.tag,randomUUID(),clock(),Math.min(clock()+300000,s.expires))
  return state(s)
 }
 function revoke(s){
  review=null
  db.prepare('DELETE FROM circle_links WHERE wallet=? AND tag=?').run(s.wallet,s.tag)
  return state(s)
 }
 function verify(s,b){
  running()
  const r=active(s),m=resolveMerchant(b.merchant),a=b.amount,t=clock()
  check(r&&m&&s.expires>t&&Number.isSafeInteger(a)&&a>0&&a<=500000)
  check(b.fixed===true?isDemoFixedAmount(m.id,a):b.fixed===false&&m.id==='auto-01')
  const v=state(s)
  check(a<=v.remaining&&a<=v.balance)
  const total=since=>get('SELECT coalesce(sum(amount),0) n FROM circle_transfers WHERE wallet=? AND at>=?',s.wallet,since).n
  const date=new Date(t+19800000)
  check(total(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1)-19800000)+a<=1500000)
  check(total(t-86400000)+a<=500000)
  check(total(Math.floor((t+19800000)/86400000)*86400000-19800000)+a<=30000)
  check(!get('SELECT 1 FROM circle_transfers WHERE wallet=? AND merchant=? AND amount=? AND at>?',s.wallet,m.id,a,t-120000))
  return r
 }
 function prepare(s,b){
  review=null
  check(Object.keys(b).length===3&&['merchant','amount','fixed'].every(k=>Object.hasOwn(b,k)))
  const r=verify(s,b)
  review={...b,permission:r.permission,id:randomUUID(),name:resolveMerchant(b.merchant).name,expires:Math.min(clock()+30000,r.expires)}
  return {ok:true,id:review.id,name:review.name,amount:b.amount,expires:review.expires}
 }
 function pay(s,id){
  db.exec('BEGIN IMMEDIATE')
  try{
   const prior=get('SELECT id FROM circle_transfers WHERE wallet=? AND id=?',s.wallet,id)
   if(!prior){
    const b=review
    check(b&&b.id===id&&b.expires>clock()&&verify(s,b).permission===b.permission)
    check(resolveMerchant(b.merchant).name===b.name)
    const before=state(s)
    check(db.prepare('INSERT INTO circle_transfers VALUES(?,?,?,?,?,?)').run(id,s.wallet,b.merchant,b.amount,b.permission,clock()).changes===1)
    check(state(s).balance===before.balance-b.amount)
    review=null
   }
   const result={...state(s),id,paid:true}
   db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {link,revoke,prepare,pay,state}
}
