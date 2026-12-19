// Read-only operator check. A demo test credit is not proof of bank settlement.
// Both identifiers are used only for this lookup and never included in output.
import {DatabaseSync} from 'node:sqlite'
import {existsSync,lstatSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {readPostingPair,reconcileWallet} from './postings.mjs'
import {resolveMerchant} from './public/merchant.js'

const refused=Object.freeze({ok:false,status:'unverified',liveSettlement:false})
const reference=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)

function verify(db,merchant,id){
 // The operator has no wallet identifier. Reject even one extra candidate
 // across all wallets, rather than guessing which transaction was intended.
 const candidates=db.prepare(`SELECT e.wallet,e.id,e.merchant,e.amount,e.at,
  o.ref,i.merchant billedTo,i.amount billedAmount,i.used
  FROM events e
  LEFT JOIN invoice_orders o ON o.wallet=e.wallet AND o.id=e.id
  LEFT JOIN invoices i ON i.ref=o.ref
  WHERE e.id=? LIMIT 2`).all(id)
 if(candidates.length!==1)return refused
 const receipt=candidates[0]
 if(receipt.merchant!==merchant||!reference(receipt.wallet)||
    !Number.isSafeInteger(receipt.at)||receipt.at<0||
    !Number.isSafeInteger(receipt.amount)||receipt.amount<1||receipt.amount>20000)return refused
 if(receipt.ref!==null&&(!reference(receipt.ref)||receipt.used!==1||
    receipt.billedTo!==merchant||receipt.billedAmount!==receipt.amount))return refused

 const pair=readPostingPair(db,receipt.wallet,id)
 if(pair?.origin!=='posted'||pair.id!==id||pair.at!==receipt.at||pair.amount!==receipt.amount||
    pair.debit.account!=='wallet'||pair.debit.paise!==-receipt.amount||
    pair.credit.account!=='merchant:'+merchant||pair.credit.paise!==receipt.amount||
    !reconcileWallet(db,receipt.wallet).ok)return refused
 return {ok:true,status:'demo_credit_verified',amountPaise:receipt.amount,currency:'INR',liveSettlement:false}
}

export function checkMerchantCredit(merchant,id,file=process.env.DB_PATH||'bpay-local.sqlite'){
 if(!resolveMerchant(merchant)||!reference(id))return refused
 try{
  if(typeof file!=='string')return refused
  const before=lstatSync(file,{bigint:true})
  if(!before.isFile())return refused
  // Even a read-only SQLite handle can initialise WAL sidecars on closed
  // databases. Only use immutable mode for a stable, checkpointed file.
  // With an active writer keep normal SQLite snapshot + WAL visibility.
  const live=existsSync(file+'-wal')
  if(live!==existsSync(file+'-shm')||existsSync(file+'-journal'))return refused
  const source=live?file:pathToFileURL(file).href+'?mode=ro&immutable=1'
  const db=new DatabaseSync(source,{readOnly:true,allowExtension:false})
  try{
   // Use one consistent snapshot for the receipt, credit and wallet checks.
   db.exec('BEGIN')
   const result=verify(db,merchant,id)
   if(!live){
    const after=lstatSync(file,{bigint:true})
    if(['dev','ino','size','ctimeNs'].some(key=>before[key]!==after[key])||
       ['-wal','-shm','-journal'].some(suffix=>existsSync(file+suffix)))return refused
   }
   return result
  }finally{
   try{if(db.isTransaction)db.exec('ROLLBACK')}finally{db.close()}
  }
 }catch{return refused}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const args=process.argv.slice(2)
 const outcome=args.length===2?checkMerchantCredit(...args):refused
 console.log(JSON.stringify(outcome))
 process.exitCode=outcome.ok?0:1
}
