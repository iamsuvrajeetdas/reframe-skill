// One consent per unlocked test wallet. Only the verified web host supplies
// the session nonce. It is never accepted from a QR, voice or HTTP body.
import {randomUUID} from 'node:crypto'
import {resolveMerchant} from './public/merchant.js'
import {reconcileWallet} from './postings.mjs'
export const delayMs=5000, durationMs=300000
const id=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x)
const required=x=>{if(!x)throw Error('Invalid demo auto-pay authorization')}
const day=t=>Math.floor((t+19800000)/86400000)
export function setupAuto(db){
 db.exec(`CREATE TABLE IF NOT EXISTS auto_allowances(
  wallet TEXT PRIMARY KEY, session TEXT NOT NULL, permission TEXT NOT NULL UNIQUE,
  merchant TEXT NOT NULL, payee TEXT NOT NULL, ceiling INTEGER NOT NULL CHECK(ceiling BETWEEN 1 AND 20000),
  remaining INTEGER NOT NULL CHECK(remaining BETWEEN 0 AND ceiling),
  created INTEGER NOT NULL, expires INTEGER NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS auto_reviews(
  wallet TEXT PRIMARY KEY, permission TEXT NOT NULL, id TEXT NOT NULL, ready INTEGER NOT NULL
 ) STRICT;
 CREATE TABLE IF NOT EXISTS auto_debits(
  wallet TEXT NOT NULL,id TEXT NOT NULL,permission TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 20000),
  PRIMARY KEY(wallet,id)
 ) STRICT;
 CREATE INDEX IF NOT EXISTS auto_history ON auto_debits(permission);`)
}
export function autoState(db,wallet,session,now){
 if(!id(session)||!id(wallet)||!Number.isSafeInteger(now))return null
 const r=db.prepare('SELECT * FROM auto_allowances WHERE wallet=? AND session=?').get(wallet,session)
 if(!r||r.created>now||r.expires<=now||day(now)!==day(r.created)||!r.remaining||
    r.expires-r.created>durationMs||resolveMerchant(r.merchant)?.name!==r.payee)return null
 const {used}=db.prepare('SELECT coalesce(sum(amount),0) used FROM auto_debits WHERE permission=?').get(r.permission)
 if(r.ceiling-used!==r.remaining)return null
 return {merchant:r.merchant,payee:r.payee,limit:r.ceiling,remaining:r.remaining,expires:r.expires}
}
export function allowAuto(db,{wallet,session,merchant,limit,now,deadline}){
 const payee=resolveMerchant(merchant)?.name
 required(payee&&id(wallet)&&id(session)&&Number.isSafeInteger(limit)&&limit>0&&limit<=20000)
 required(Number.isSafeInteger(now)&&Number.isSafeInteger(deadline)&&deadline-now>delayMs)
 db.exec('BEGIN IMMEDIATE')
 try{
  const expires=Math.min(now+durationMs,deadline,(day(now)+1)*86400000-19800000)
  required(expires-now>delayMs&&db.prepare('SELECT paused FROM operator_pause WHERE id=1').get()?.paused===0)
  const report=reconcileWallet(db,wallet)
  const {spent}=db.prepare('SELECT coalesce(sum(amount),0) spent FROM events WHERE wallet=? AND at>=? AND merchant IS NOT NULL').get(wallet,day(now)*86400000-19800000)
  required(report.ok&&report.balance>=limit&&spent+limit<=30000)
  db.prepare('INSERT OR REPLACE INTO auto_allowances VALUES(?,?,?,?,?,?,?,?,?)')
   .run(wallet,session,randomUUID(),merchant,payee,limit,limit,now,expires)
  db.prepare('DELETE FROM auto_reviews WHERE wallet=?').run(wallet)
  const result=autoState(db,wallet,session,now)
  required(result)
  db.exec('COMMIT');return result
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function revokeAuto(db,wallet,session){
 db.prepare('DELETE FROM auto_allowances WHERE wallet=? AND session=?').run(wallet,session)
}
function eligible(db,{wallet,merchant,amount,autoSession},now){
 const active=autoState(db,wallet,autoSession,now)
 if(!active||active.merchant!==merchant||!Number.isSafeInteger(amount)||amount<1||amount>active.remaining)return null
 // Suppress a repeat even when the client claims an earlier receipt was acknowledged.
 if(db.prepare('SELECT 1 FROM events WHERE wallet=? AND merchant=? AND amount=? AND at>? LIMIT 1')
    .get(wallet,merchant,amount,now-120000))return null
 return active
}
export function offerAuto(db,input,now){
 const {id,wallet}=input
 const active=eligible(db,input,now)
 if(!active||active.expires<=now+delayMs)return null
 required(db.isTransaction)
 const ready=now+delayMs
 db.prepare('INSERT OR REPLACE INTO auto_reviews SELECT wallet,permission,?,? FROM auto_allowances WHERE wallet=?')
   .run(id,ready,wallet)
 return {...active,ready,delayMs}
}
export function canDebitAuto(db,input,now){
 if(!db.isTransaction||!eligible(db,input,now))return false
 return !!db.prepare(`SELECT 1 FROM auto_reviews r JOIN auto_allowances a USING(wallet,permission)
  WHERE r.wallet=? AND r.id=? AND r.ready<=? AND a.session=?`).get(input.wallet,input.id,now,input.autoSession)
}
export function debitAuto(db,input,now){
 required(canDebitAuto(db,input,now))
 const {wallet,id,amount,autoSession}=input
 required(db.prepare('UPDATE auto_allowances SET remaining=remaining-? WHERE wallet=? AND session=? AND remaining>=?')
   .run(amount,wallet,autoSession,amount).changes===1)
 required(db.prepare('INSERT INTO auto_debits SELECT wallet,?,permission,? FROM auto_allowances WHERE wallet=?')
   .run(id,amount,wallet).changes===1)
 required(db.prepare('DELETE FROM auto_reviews WHERE wallet=? AND id=?').run(wallet,id).changes===1)
}
