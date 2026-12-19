import {eligible,quote} from './public/delivery.js'
import {isDeepStrictEqual as same} from 'node:util'
const requireWindow=value=>guard(value==='asap'||value==='day','delivery_window_required')
import {listings,compare} from './public/compare.js'
import {randomUUID} from 'node:crypto'
import {guard,vision} from './vision.mjs'

// Prices are server-owned test inventory, independent of search results.
export const products=[
 ['usb1','cable','USB-C cable · 1 m',8900,1000],
 ['usb2','cable','USB-C cable · 2 m',13900,1000],
 ['milk1','milk','Toned milk · 1 L',7500,1000],
 ['bag1','bag','Canvas tote',22500,1500],
 ['bag2','bag','Travel backpack',89900,0]
].map(([sku,category,name,price,delivery])=>({sku,category,name,price,delivery,amount:price+delivery}))
products.push(...listings)
export function makeShop(db,clock,provider){
 db.exec(`CREATE TABLE IF NOT EXISTS stock(sku TEXT PRIMARY KEY,available INTEGER CHECK(available>=0),total INTEGER);
 CREATE TABLE IF NOT EXISTS finds(wallet TEXT, ref TEXT, category TEXT, mode TEXT, until INTEGER, PRIMARY KEY(wallet,ref));
 CREATE TABLE IF NOT EXISTS carts(wallet TEXT, id TEXT, ref TEXT, sku TEXT, total INTEGER, expires INTEGER, PRIMARY KEY(wallet,id), UNIQUE(wallet,ref));`)
 db.exec('CREATE TABLE IF NOT EXISTS selections(wallet TEXT,ref TEXT,sku TEXT,until INTEGER,PRIMARY KEY(wallet,ref))')
 db.exec('CREATE TABLE IF NOT EXISTS delivery_quotes(wallet TEXT,id TEXT,details TEXT NOT NULL,PRIMARY KEY(wallet,id))')
 const bound=(w,id)=>JSON.parse(get('SELECT details FROM delivery_quotes WHERE wallet=? AND id=?',w,id)?.details??'null')
 const get=(sql,...args)=>db.prepare(sql).get(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 for(const product of products)run('INSERT OR IGNORE INTO stock VALUES(?,?,?)',product.sku,100,product.amount)
 const available=x=>get('SELECT 1 FROM stock WHERE sku=? AND total=? AND available>0',x.sku,x.amount)
 const find=(w,ref)=>get('SELECT category,mode FROM finds WHERE wallet=? AND ref=? AND until>?',w,ref,clock())
 const lookup=(w,id)=>get('SELECT * FROM carts WHERE wallet=? AND id=?',w,id)
 const offers=(category,budget)=>products.filter(x=>x.category===category&&x.amount<=budget&&available(x))
 const checkBudget=b=>guard(Number.isSafeInteger(b)&&b>0&&b<=10000000,'invalid_budget')
 const epochs=new Map(),active=new Set()
 async function search(input){
  const {wallet:w,budget}=input
  checkBudget(budget)
  guard(!active.has(w)&&active.size<4,'busy_retry_later',429)
  active.add(w)
  const epoch=randomUUID();epochs.set(w,epoch)
  try{
   const result=await vision(input,provider)
   guard(epochs.get(w)===epoch,'search_forgotten',409)
   const ref=randomUUID(),until=clock()+86400000
   run('DELETE FROM finds WHERE until<=?',clock())
   run('INSERT INTO finds VALUES(?,?,?,?,?)',w,ref,result.category,result.mode,until)
   run('DELETE FROM finds WHERE wallet=? AND rowid NOT IN (SELECT rowid FROM finds WHERE wallet=? ORDER BY rowid DESC LIMIT 12)',w,w)
   return {ok:true,ref,until,...result,offers:offers(result.category,budget)}
  }finally{active.delete(w);epochs.delete(w)}
 }
 function recall({wallet:w,ref,budget}){
  checkBudget(budget)
  const item=find(w,ref)
  guard(item,'memory_missing',404)
  return {ok:true,...item,ref,offers:offers(item.category,budget)}
 }
 function propose({wallet:w,product,plan,sku,window}){
  requireWindow(window)
  checkBudget(plan?.limit)
  const best=compare(product,plan,listings.filter(available).filter(x=>eligible(x,window)),window)[0]
  guard(best&&best.sku===sku,'offer_changed_review_again',409)
  const ref=randomUUID(),until=clock()+15000
  run('DELETE FROM selections WHERE until<=?',clock())
  run('DELETE FROM finds WHERE until<=?',clock())
  run('DELETE FROM finds WHERE wallet=? AND category=?',w,'cartons')
  run('INSERT INTO finds VALUES(?,?,?,?,?)',w,ref,'cartons','snapshot',until)
  run('INSERT INTO selections VALUES(?,?,?,?)',w,ref,sku,until)
  return {ref,sku,budget:plan.limit,window}
 }
 function cart(input){
  const {wallet:w,ref,sku,window}=input
  requireWindow(window)
  const item=recall(input).offers.find(x=>x.sku===sku)
  guard(item,'unavailable_or_over_budget',409)
  const delivery=quote(item,window)
  guard(delivery&&eligible(item,window),'delivery_unavailable',409)
  if(item.category==='cartons')guard(get('SELECT 1 FROM selections WHERE wallet=? AND ref=? AND sku=? AND until>?',w,ref,sku,clock()),'selection_changed',409)
  const old=get('SELECT * FROM carts WHERE wallet=? AND ref=?',w,ref)
  if(old){
   const settled=get('SELECT at FROM events WHERE wallet=? AND id=?',w,old.id)?.at
   guard(settled==null,'order_already_paid',409)
   if(old.expires>clock()){
    guard(old.sku===sku,'review_already_open',409)
    guard(same(delivery,bound(w,old.id)),'delivery_changed',409)
    return {id:old.id,merchant:'shop',amount:old.total,sku,quote:delivery}
   }
   run('DELETE FROM delivery_quotes WHERE wallet=? AND id=?',w,old.id)
   run('DELETE FROM carts WHERE wallet=? AND id=?',w,old.id)
  }
  const id=randomUUID()
  run('INSERT INTO carts VALUES(?,?,?,?,?,?)',w,id,ref,sku,item.amount,clock()+15000)
  run('INSERT INTO delivery_quotes VALUES(?,?,?)',w,id,JSON.stringify(delivery))
  return {id,merchant:'shop',amount:item.amount,sku,quote:delivery}
 }
 function matches({wallet:w,id,amount,sku,quote:submitted,window},settled=false){
  const row=lookup(w,id)
  const saved=bound(w,id)
  if(!row||!saved||row.sku!==sku||amount!==row.total||!same(saved,submitted)||
    (window!==undefined&&window!==saved.window))return false
  // A matching replay acknowledges the original debit even after stock or time changes.
  if(settled)return true
  const item=products.find(x=>x.sku===sku)
  return row.expires>clock() && !!find(w,row.ref) && !!item && item.amount===amount &&
    !!available(item) && eligible(item,saved.window) && same(saved,quote(item,saved.window))
 }
 function reserve({sku,amount}){
  guard(run('UPDATE stock SET available=available-1 WHERE sku=? AND total=? AND available>0',sku,amount).changes===1,'stock_changed',409)
 }
 function forget(w){
  epochs.delete(w)
  run('DELETE FROM selections WHERE wallet=?',w)
  run('DELETE FROM finds WHERE wallet=?',w)
 }
 return {search,recall,propose,cart,matches,reserve,forget}
}
