// Test POS only. Issuing invoices is a local operator action. The website
// can resolve one and request approval but cannot issue or edit one.
import {randomUUID} from 'node:crypto'
import {resolveMerchant} from './public/merchant.js'
import {invoiceKey} from './public/invoice-code.js'
export function setupInvoices(db){
 db.exec(`CREATE TABLE IF NOT EXISTS invoices(
   ref TEXT PRIMARY KEY, merchant TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 100000),
   expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0 CHECK(used IN (0,1)));
 CREATE TABLE IF NOT EXISTS invoice_orders(wallet TEXT, id TEXT, ref TEXT NOT NULL, PRIMARY KEY(wallet,id));`)
}
export function createInvoice(db,merchant,amount,now=Date.now()){
 if(!resolveMerchant(merchant)||!Number.isSafeInteger(amount)||amount<1||amount>100000||!Number.isSafeInteger(now))throw Error('Invalid demo bill')
 const key=randomUUID(),expires=now+300000
 db.prepare('INSERT INTO invoices(ref,merchant,amount,expires) VALUES(?,?,?,?)').run(key,merchant,amount,expires)
 return {code:'buddy-demo://invoice/'+key,expires}
}
export function lookupInvoice(db,key,now){
 if(typeof key!=='string'||!invoiceKey('buddy-demo://invoice/'+key))return null
 const row=db.prepare('SELECT merchant,amount,expires FROM invoices WHERE ref=? AND expires>? AND used=0').get(key,now)
 const merchant=resolveMerchant(row?.merchant)
 return merchant?{...row,name:merchant.name}:null
}
export function consumeInvoice(db,key,merchant,amount,now){
 return db.prepare('UPDATE invoices SET used=1 WHERE ref=? AND merchant=? AND amount=? AND expires>? AND used=0')
   .run(key,merchant,amount,now).changes===1
}
