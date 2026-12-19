// Fictional issuer. A separate book in the same local SQLite transaction lets
// both sides roll back together. There is no remote bank or real deposit here.
import {randomUUID} from 'node:crypto'

export function hasBank(db){
 return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='local_bank_accounts'").get()
}
export function installBank(db){
 db.exec('BEGIN IMMEDIATE')
 try{
  if(!hasBank(db)){
   db.exec(`CREATE TABLE local_bank_accounts(
    wallet TEXT PRIMARY KEY, source TEXT NOT NULL UNIQUE, opening INTEGER NOT NULL CHECK(opening BETWEEN 0 AND 50000),
    available INTEGER NOT NULL CHECK(available BETWEEN 0 AND opening),active INTEGER NOT NULL CHECK(active IN (0,1))
   ) STRICT;
   CREATE TABLE local_bank_debits(
    id TEXT PRIMARY KEY, wallet TEXT NOT NULL, source TEXT NOT NULL,binding TEXT NOT NULL,
    receipt TEXT UNIQUE NOT NULL, amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 50000), at INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX local_bank_history ON local_bank_debits(wallet);
   CREATE TABLE local_bank_reviews(id TEXT PRIMARY KEY, wallet TEXT NOT NULL, source TEXT NOT NULL) STRICT;`)
   // Carry the old bank balance forward once. Never fabricate issuer receipts
   // for historical top-ups. Missing accounts after migration fail closed.
   for(const row of db.prepare('SELECT wallet,bank FROM sessions').all())openAccount(db,row.wallet,row.bank)
  }
  db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');throw error}
}
export function openAccount(db,wallet,opening=50000){
 if(!db.isTransaction)throw Error('Missing account transaction')
 db.prepare('INSERT INTO local_bank_accounts VALUES(?,?,?,?,1)').run(wallet,randomUUID(),opening,opening)
}
// Check both independently recorded totals and each debit reference. The caller
// already holds a consistent transaction for every funding and spending decision.
export function bankCheck(db,wallet){
 const a=db.prepare('SELECT a.*,s.bank FROM local_bank_accounts a JOIN sessions s USING(wallet) WHERE a.wallet=?').get(wallet)
 if(!a||a.bank!==a.available)return null
 const proof=db.prepare(`SELECT coalesce(sum(d.amount),0) amount,
  count(*) n, count(e.id) matched FROM local_bank_debits d
  LEFT JOIN events e ON e.wallet=d.wallet AND d.source=? AND e.id=d.id AND e.at=d.at
   AND e.merchant IS NULL AND d.amount=e.amount
  WHERE d.wallet=?`).get(a.source,wallet)
 if(proof.n!==proof.matched||a.opening-proof.amount!==a.available)return null
 return {available:a.available,active:a.active===1,source:a.source}
}
export function mayUseBank(db,order){
 if(order.kind==='unlink')return true
 const {wallet,amount,id}=order,a=bankCheck(db,wallet)
 if(!a?.active||a.available<amount)return false
 if(db.prepare('SELECT paused FROM operator_pause WHERE id=1').get()?.paused!==0)return false
 // The source was fixed when the owner approved the link. Recheck it
 // at both review and final debit. A legacy link must be renewed once.
 if(order.kind==='fund'&&!db.prepare(`SELECT 1 FROM demo_bank_links l
   JOIN demo_bank_tickets t ON t.wallet=l.wallet AND t.binding=l.binding
   JOIN local_bank_reviews v ON v.wallet=t.wallet AND v.id=t.id
   WHERE l.wallet=? AND t.kind='link' AND t.stage='linked' AND v.source=?`).get(wallet,a.source))return false
 if(!id)return true
 return !!db.prepare('SELECT 1 FROM local_bank_reviews WHERE id=? AND wallet=? AND source=?').get(id,wallet,a.source)
}
export function bindSource(db,ticket){
 if(ticket.kind==='unlink')return
 const {wallet,id}=ticket
 const a=bankCheck(db,wallet)
 if(!db.isTransaction||!a?.active)throw Error('No active local bank')
 db.prepare('INSERT INTO local_bank_reviews VALUES(?,?,?)').run(id,wallet,a.source)
}
export function debitBank(db,wallet,id,amount,now){
 if(!db.isTransaction)throw Error('Missing bank transaction')
 const r=db.prepare(`SELECT t.* FROM demo_bank_tickets t JOIN demo_bank_links l
  ON l.wallet=t.wallet AND l.binding=t.binding AND l.expires>?
  WHERE t.id=? AND t.wallet=? AND t.kind='fund' AND t.stage='applying'
  AND t.amount=? AND t.ready<=? AND t.expires>?`).get(now,id,wallet,amount,now,now)
 if(!r||!mayUseBank(db,r))return false
 const {source}=bankCheck(db,wallet)
 const change=db.prepare('UPDATE local_bank_accounts SET available=available-? WHERE wallet=? AND source=? AND active=1 AND available>=?').run(amount,wallet,source,amount)
 if(change.changes!==1)return false
 const post=db.prepare('INSERT INTO local_bank_debits VALUES (?,?,?,?,?,?,?)').run(id,wallet,source,r.binding,randomUUID(),amount,now)
 if(post.changes!==1)throw Error('Bank debit missing')
 return true
}
