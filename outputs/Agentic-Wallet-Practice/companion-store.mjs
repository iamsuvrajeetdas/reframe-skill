// Disposable local stand-in for protected phone storage. No tokens or raw speech.
import {DatabaseSync} from 'node:sqlite'
export function demoStore(file,wallet){
 const db=new DatabaseSync(file)
 db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS pending(wallet TEXT PRIMARY KEY,id TEXT NOT NULL,merchant TEXT NOT NULL,amount INTEGER NOT NULL,sku TEXT)')
 return {
  read:()=>db.prepare('SELECT id,merchant,amount,sku FROM pending WHERE wallet=?').get(wallet)??null,
  save:r=>db.prepare('INSERT INTO pending VALUES(?,?,?,?,?)').run(wallet,r.id,r.merchant,r.amount,r.sku??null),
  clear:id=>db.prepare('DELETE FROM pending WHERE wallet=? AND id=?').run(wallet,id),
  close:()=>db.close()
 }
}
