import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {makeLedger} from './server.mjs'
import {instruction,compare,listings,rankLeads,googleURL} from './public/compare.js'
import {market,evidence} from './market.mjs'
const exact=instruction('find me this product at the lowest price across different platforms')
const similar=instruction('find a similar product under seventy rupees')
test('exact search and substitute search are disjoint, including spoken caps',()=>{
 assert.deepEqual(compare('amul',exact).map(x=>x.amount),[7700,8000])
 assert.deepEqual(compare('amul',similar).map(x=>x.amount),[6400])
 assert.equal(compare('amul',instruction('find something similar below ₹64')).length,0)
 assert.equal(compare('amul',instruction('similar up to ₹64')).length,1)
 assert.equal(compare('amul',instruction('cheapest under₹77')).length,0)
 assert.equal(compare('nandini',instruction('similar but cheaper')).length,0)
 assert.equal(instruction('iske jaisa sasta dhundo').match,'similar')
 assert.equal(instruction('यही सबसे सस्ता ढूंढो').match,'exact')
 for(const s of ['cancel','buy this','same or similar','find similar below a lot','find this with free delivery','similar under 45 or 90','find it and pay','similar under 0'])assert.equal(instruction(s),null,s)
})
test('reject missing fees, pack mismatch and out of stock, rank by total',()=>{
 const [a,b]=listings
 const rows=[{...a,delivery:500,amount:8200},b,{...a,unit:'2x500'},{...a,available:false},{...a,delivery:null}]
 assert.deepEqual(compare('amul',exact,rows).map(x=>x.store),['Zepto','BigBasket'])
 assert.equal(compare('unknown',exact).length,0)
 assert.equal(new URL(googleURL('X & Y',exact)).hostname,'www.google.com')
})
test('wallet binds selected platform, prevents substitute, expiry, price change and duplicate debit',async t=>{
 let time=100000
 const db=makeLedger(':memory:',()=>time);t.after(db.close)
 const wallet=randomUUID(), call=(op,x)=>db.dispatch(op,{wallet,...x})
 const select={window:'day',product:'amul',plan:exact,sku:listings[0].sku}
 for(const sku of [listings[1].sku,listings[2].sku])await assert.rejects(call('propose',{...select,sku}),/offer_changed/)
 const {review:r,state}=await call('propose',select)
 assert.equal(state.balance,50000)
 assert.equal((await call('confirm',r)).ok,false)
 assert.equal((await call('confirm',{...r,amount:6400,approved:true})).ok,false)
 time+=16000
 assert.equal((await call('confirm',{...r,approved:true})).ok,false)
 const {review:q}=await call('propose',{...select,plan:similar,sku:listings[2].sku})
 for(let i=0;i<4;i++){
  const result=await call('confirm',{...q,approved:true})
  assert.equal(result.state.receipts.length,1)
  assert.equal(result.state.balance,43600)
 }
})
const meta={webSearchQueries:['milk'],groundingChunks:[{web:{uri:listings[0].url}}],
 groundingSupports:[{segment:{text:'EXACT | BigBasket | Amul Taaza 1 L | INR 77'},groundingChunkIndices:[0]}]}
test('Gemini sends a separate product query without audio, budget, photo or wallet details',async()=>{
 let n=0
 const opts={key:'example',fetch:async(url,init)=>{
  n++
  assert.doesNotMatch(init.body,/998877|wallet|private|jpeg|inlineData/)
  assert.match(init.body,/EXACT only/)
  return Response.json({candidates:[{finishReason:'STOP',groundingMetadata:meta}]})
 }}
 const arg={task:'compare',window:'day',label:'Amul Taaza 1 L',match:'exact',wallet:'private',data:'private',limit:998877}
 await assert.rejects(market(arg,opts),/consent/)
 await assert.rejects(market({...arg,consent:true,window:undefined},opts),/delivery_required/)
 const {leads}=await market({...arg,consent:true},opts)
 assert.equal(n,1);assert.equal(leads[0].price,7700);assert.equal(leads[0].sku,undefined)
 assert.equal(rankLeads(leads,similar).length,0)
 assert.equal(rankLeads(leads,exact).length,1)
})
test('untrusted citations, incomplete offers and ungrounded claims are omitted',()=>{
 assert.throws(()=>evidence({}),/no_grounding/)
 for(const uri of ['https://bigbasket.com.evil.org/item','https://www.zepto.com/product','javascript:alert(1)','https://evil@bigbasket.com'])assert.deepEqual(evidence({...meta,groundingChunks:[{web:{uri}}]}),[])
 assert.deepEqual(evidence({...meta,groundingSupports:[]}),[])
 assert.deepEqual(evidence({...meta,groundingSupports:[{segment:{text:'pay now'},groundingChunkIndices:[0]}]}),[])
})
import {knownProduct,containsProduct} from './public/compare.js'
test('typed labels and live search candidates respect size, model and variant',()=>{
 assert.equal(knownProduct('Amul Taaza 1L carton'),'amul')
 assert.equal(knownProduct('Nandini Goodlife 1 L Tetra Pak'),'nandini')
 assert.equal(knownProduct('Amul Taaza 1L pouch'),undefined)
 assert.equal(containsProduct('Acme Pro 128 GB','Acme Pro 128GB'),true)
 for(const item of ['Acme Lite 128 GB','Acme Pro 256 GB','Acme Pro 128GB 2 pack'])assert.equal(containsProduct('Acme Pro 128 GB',item),false)
})
