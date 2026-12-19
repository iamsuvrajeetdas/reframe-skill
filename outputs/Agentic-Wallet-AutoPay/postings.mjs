// Fictional INR credits. Each transfer has exactly one negative leg and one
// equal positive leg. The wallet scopes all accounts, including its test bank.
// No network, real merchant settlement or externally supplied account names.
import {hasBank,bankCheck} from './local-bank.mjs'
import {resolveMerchant} from './public/merchant.js'

const eventSQL=`SELECT e.id,e.amount,e.at,e.merchant,c.sku,c.total,q.details,
 d.account src,d.paise outgoing,d.at debitAt,d.origin source,
 p.account dst,p.paise incoming,p.at creditAt,p.origin destination
 FROM events e
 LEFT JOIN demo_postings d ON d.wallet=e.wallet AND d.id=e.id AND d.side='debit'
 LEFT JOIN demo_postings p ON p.wallet=e.wallet AND p.id=e.id AND p.side='credit'
 LEFT JOIN carts c ON c.wallet=e.wallet AND c.id=e.id
 LEFT JOIN delivery_quotes q ON q.wallet=e.wallet AND q.id=e.id
 WHERE e.wallet=?`
class PostingError extends Error {}
function check(value){
 if(!value)throw new PostingError('Demo posting mismatch. Stop and reconcile.')
}
function accounts(row,origin){
 if(row.merchant===null)return ['bank','wallet']
 let seller=resolveMerchant(row.merchant)?.id
 if(row.merchant==='shop'){
  // Use the server-bound quote already verified by shop.matches. A future
  // catalogue change must not redirect a past merchant credit.
  let quote
  try{quote=JSON.parse(row.details)}catch{ /* Missing historical record */ }
  if(quote&&quote.sku===row.sku&&quote.amount===row.amount&&row.total===row.amount&&
     typeof quote.seller==='string'&&quote.seller.length>0)seller=quote.seller
 }
 // A legacy event with no seller evidence goes to clearing. Never invent
 // a merchant identity for a reconstructed transaction.
 if(!seller&&origin==='backfill')return ['wallet','clearing:legacy']
 check(seller)
 return ['wallet','merchant:'+seller]
}
function verify(row){
 const origin=row.source
 check((origin==='posted'||origin==='backfill')&&origin===row.destination)
 const [from,to]=accounts(row,origin)
 check(row.src===from&&row.dst===to&&row.debitAt===row.at&&row.creditAt===row.at&&
  row.incoming===row.amount&&row.outgoing===-row.amount)
 return {id:row.id,amount:row.amount,at:row.at,origin,
  debit:{account:from,paise:row.outgoing},credit:{account:to,paise:row.incoming}}
}
function append(db,wallet,row,origin){
 check(db.isTransaction&&row&&Number.isSafeInteger(row.at)&&Number.isSafeInteger(row.amount)&&row.amount>0)
 const [from,to]=accounts(row,origin)
 const {changes}=db.prepare(`INSERT INTO demo_postings(wallet,id,side,account,paise,at,origin)
   VALUES(?,?,'debit',?,?,?,?),(?,?,'credit',?,?,?,?)`).run(
    wallet,row.id,from,-row.amount,row.at,origin,wallet,row.id,to,row.amount,row.at,origin)
 check(changes===2)
}
export function setupPostings(db){
 db.exec('BEGIN IMMEDIATE')
 try{
  // Only backfill on first migration. Never silently regenerate deleted legs.
  if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='demo_postings'").get()){
   db.exec(`CREATE TABLE demo_postings(
    wallet TEXT NOT NULL, id TEXT NOT NULL, side TEXT NOT NULL,
    account TEXT NOT NULL, paise INTEGER NOT NULL, at INTEGER NOT NULL,
    origin TEXT NOT NULL CHECK(origin IN ('posted','backfill')),
    CHECK((side='debit' AND paise<0) OR (side='credit' AND paise>0)),
    PRIMARY KEY(wallet,id,side), FOREIGN KEY(wallet,id) REFERENCES events(wallet,id)
   ) STRICT`)
   for(const {wallet} of db.prepare('SELECT DISTINCT wallet FROM events WHERE at IS NOT NULL').all())
    for(const row of db.prepare(eventSQL+' AND e.at IS NOT NULL').all(wallet))
     append(db,wallet,row,'backfill')
  }
  db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');throw error}
}
export function postTransfer(db,wallet,id){
 append(db,wallet,db.prepare(eventSQL+' AND e.id=?').get(wallet,id),'posted')
 // The materialized balance and the paired entries must agree before the
 // caller commits. This also catches a write silently skipped by SQLite.
 const settled=db.prepare(`SELECT 1 FROM sessions s JOIN demo_postings p ON p.wallet=s.wallet
   WHERE s.wallet=? GROUP BY s.wallet
   HAVING COUNT(*)=2*s.version
    AND s.balance=50000+SUM(CASE WHEN p.account='wallet' THEN p.paise ELSE 0 END)
    AND s.bank=50000+SUM(CASE WHEN p.account='bank' THEN p.paise ELSE 0 END)`).get(wallet)
 check(settled)
}

// Both helpers work with a read-only DatabaseSync. An uncommitted review has
// no postings. An incomplete or contradictory pair must never imply success.
export function readPostingPair(db,wallet,id){
 const row=db.prepare(eventSQL+' AND e.id=?').get(wallet,id)
 if(!row)return null
 if(row.at===null){check(row.source===null&&row.destination===null);return null}
 return verify(row)
}

export function reconcileWallet(db,wallet){
 const snapshot=!db.isTransaction
 if(snapshot)db.exec('BEGIN')
 try{
  const account=db.prepare('SELECT balance,bank,version FROM sessions WHERE wallet=?').get(wallet)
  if(!account)return {ok:false,reason:'unknown_wallet'}
  let bank=50000,balance=50000,transfers=0,clearing=0
  for(const row of db.prepare(eventSQL+' AND e.at IS NOT NULL').iterate(wallet)){
   const {debit,credit}=verify(row)
   if(debit.account==='bank')bank+=debit.paise
   balance+=credit.account==='wallet'?credit.paise:debit.paise
   if(credit.account==='clearing:legacy')clearing++
   transfers++
  }
  const n=db.prepare('SELECT COUNT(*) AS entries FROM demo_postings WHERE wallet=?').get(wallet).entries
  const ok=(!hasBank(db)||!!bankCheck(db,wallet))&&!clearing&&n===2*transfers&&transfers===account.version&&bank===account.bank&&balance===account.balance
  return {ok,transfers,bank,balance,clearing}
 }catch(error){
  if(error instanceof PostingError)return {ok:false,reason:'posting_mismatch'}
  throw error
 }finally{if(snapshot)db.exec('ROLLBACK')}
}
