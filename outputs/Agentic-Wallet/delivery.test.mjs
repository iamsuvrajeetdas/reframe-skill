import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {makeLedger} from './server.mjs'
import {products} from './shop.mjs'
import {fixture} from './vision.mjs'
import {instruction} from './public/compare.js'
import {quote} from './public/delivery.js'

function session(t){
 let now=1000000
 const ledger=makeLedger(':memory:',()=>now)
 t.after(ledger.close)
 const wallet=randomUUID()
 return {call:(op,x)=>ledger.dispatch(op,{wallet,...x}), advance:ms=>now+=ms}
}
const choice={product:'amul',plan:instruction('find cheapest'),sku:'BigBasket-amul'}
test('propose requires an explicit deadline and ranks only qualified offers',async t=>{
 const {call}=session(t)
 for(const window of [undefined,null,'10','tomorrow',['day']])
  await assert.rejects(call('propose',{...choice,window,verified:true}),/delivery_window_required/)
 await assert.rejects(call('propose',{...choice,window:'asap',etaMinutes:1,verified:true}),/offer_changed/)
 const {review}=await call('propose',{...choice,sku:'Zepto-amul',window:'asap'})
 assert.deepEqual(review.quote,{window:'asap',store:'Zepto',seller:'Zepto-@demo',sku:'Zepto-amul',amount:8000,etaMinutes:8})
 assert.equal((await call('confirm',{...review,approved:true})).state.balance,42000)
})
test('direct checkout cannot bypass delivery by asserting trust, changing windows or dropping quote',async t=>{
 const {call}=session(t)
 const {ref}=await call('search',{mode:'fixture',data:(await fixture('cable')).toString('base64'),budget:15000})
 const q={ref,sku:'usb1',budget:15000}
 await assert.rejects(call('checkout',q),/delivery_window_required/)
 await assert.rejects(call('checkout',{...q,window:'asap',verified:true,etaMinutes:2}),/delivery_unavailable/)
 const {review}=await call('checkout',{...q,window:'day'})
 assert.equal(review.quote.etaMinutes,60)
 const pay={...review,approved:true}
 for(const quote of [undefined,null,{...review.quote,verified:true},{...review.quote,window:'asap'}])
  assert.equal((await call('confirm',{...pay,quote})).ok,false)
 assert.equal((await call('confirm',pay)).state.balance,40100)
})
test('bound quote rejects substitutions, unverified sellers, stock changes and expiry',async t=>{
 const {call,advance}=session(t)
 const {review}=await call('propose',{...choice,window:'day'})
 assert.equal(review.quote.etaMinutes,45)
 const pay={...review,approved:true}
 for(const change of [{store:'Zepto'},{window:'asap'},{seller:'Zepto-@demo'},{amount:1},{sku:'usb1'},{etaMinutes:1}]){
  const result=await call('confirm',{...pay,quote:{...review.quote,...change}})
  assert.equal(result.ok,false)
  assert.equal(result.state.balance,50000)
 }
 const row=products.find(x=>x.sku===choice.sku)
 assert.equal(quote({...row,sku:'unknown',verified:true},'day'),null)
 for(const change of [{store:'Unverified'},{available:false},{delivery:100}]){
  const original={...row}
  try{
   Object.assign(row,change)
   assert.equal((await call('confirm',{...pay,verified:true})).ok,false)
  }finally{
   delete row.available
   Object.assign(row,original)
  }
 }
 advance(15000)
 const expired=await call('confirm',pay)
 assert.equal(expired.ok,false)
 assert.equal(expired.state.receipts.length,0)
})
