import test from 'node:test'
import assert from 'node:assert/strict'
import {shoppingTurn as turn} from './public/shop-intent.js'
import {compare,instruction,listings} from './public/compare.js'

const phrases=[
 ['find this object','exact'],
 ['Find this object at the lowest price across different platforms','exact'],
 ['Can you find me this item for the lowest price?','exact'],
 ['Show me the cheapest option for this product','exact'],
 ['Where can I find the same thing for less?','exact'],
 ['Look for the exact same item with the quickest delivery','exact','fastest'],
 ['Which store can deliver this the fastest?','exact','fastest'],
 ['Find the earliest delivery for this object','exact','fastest'],
 ['I want this delivered as quickly as possible','exact','fastest'],
 ['Find something similar with the fastest delivery under seventy rupees','similar','fastest',6999],
 ['Show me a cheaper alternative to this item','similar'],
 ['What about similar options?','similar'],
 ['Isko sabse kam daam mein dhundo','exact'],
 ['Ye item sabse jaldi deliver kaun karega','exact','fastest'],
 ['Mujhe iske jaisa kuch sabse jaldi chahiye','similar','fastest'],
 ['Yahi product sabse sasta dikhao','exact'],
 ['Iska alternative dikhao','similar'],
 ['Find similar products under ₹72 with the quickest delivery','similar','fastest',7199]
]
for(const [idx,[phrase,match,sort,limit=10000000]] of phrases.entries()){
 test('R'+(idx+1)+' | '+phrase,()=>{
  const request=turn({},phrase)
  assert.equal(request.next,'product')
  const withPhoto=turn(request,'','amul')
  assert.equal(withPhoto.next,'deadline')
  assert.match(withPhoto.prompt,/When do you need it/)
  const a=turn(withPhoto,'within a day')
  const b=turn(turn({},'Amul Taaza 1 litre within a day'),phrase)
  for(const x of [a,b]){
   assert.equal(x.next,'ready')
   assert.equal(x.window,'day')
   assert.equal(x.product,'amul')
   assert.deepEqual(x.plan,{match,limit,cheaper:/cheaper/.test(phrase),...(sort?{sort}:{})})
  }
 })
}
const saved={product:'amul',window:'day',plan:{match:'similar',limit:7100,cheaper:false,sort:'fastest'}}
for(const [phrase,window] of [['within the next 24 hours','day'],['I need it within a day','day'],['Delivery in ten minutes','asap'],['das minute mein','asap'],['24 ghante mein','day'],['as soon as possible','asap']]){
 test('deadline clarification | '+phrase,()=>{
  const x=turn(saved,phrase)
  assert.equal(x.next,'ready')
  assert.deepEqual(x.plan,saved.plan)
  assert.equal(x.window,window)
 })
}
test('changing just the ranking keeps budget and explicit substitution preference',()=>{
 const x=turn(saved,'Cheapest please')
 assert.deepEqual(x.plan,{match:'similar',limit:7100,cheaper:false})
 assert.deepEqual(turn(x,'fastest delivery').plan,saved.plan)
})
for(const phrase of ['order it','purchase now','buy this instantly','pay the store','kharid lo','free delivery','fastest and cheapest','just before noon','same or similar','premium sellers only','only from Zepto','tomorrow morning','fastest under ₹80 or ₹90','half litre only','in five minutes','maximum two days']){
 test('do not weaken pending request | '+phrase,()=>{
  const x=turn(saved,phrase)
  assert.ok(['unsupported','clarify'].includes(x.next))
  assert.deepEqual(x.plan,saved.plan)
 })
}
test('fastest ranks by verified ETA then total and keeps deadline and fee constraints',()=>{
 const fast={match:'exact',limit:8000,cheaper:false,sort:'fastest'}
 const [a,b]=listings
 const inventory=[{...a,etaMinutes:1},{...b,etaMinutes:900},{...b,price:7800,delivery:100,amount:7900},{...a,sku:'unknown',price:100,amount:100}]
 assert.deepEqual(compare('amul',fast,inventory,'day').map(r=>r.amount),[7900,8000,7700])
 assert.deepEqual(compare('amul',{...fast,limit:7800},inventory,'asap'),[])
 assert.deepEqual(compare('amul',fast,inventory),[])
 assert.deepEqual(compare('amul',{...fast,sort:'rating'},inventory,'day'),[])
 assert.deepEqual(compare('amul',{...fast,window:'day'},inventory).map(r=>r.amount),[7900,8000,7700])
})
test('direct instruction parsing supports speed, rejects conflicting and payment requests',()=>{
 for(const speed of ['fastest','earliest','quickest'])
  assert.equal(instruction('find this with the '+speed+' delivery')?.sort,'fastest')
 for(const command of ['find this and purchase','find and confirm','cheapest and fastest','find this free delivery','find only premium sellers'])
  assert.equal(instruction(command),null)
})
test('standalone instruction parser rejects unsupported qualifiers before comparison',()=>{
 for(const text of ['find highest rated','compare biodegradable packaging','find in stock in Mumbai','find with a coupon','find with no fees','find the newest model','find a different flavour','find and place an order'])
  assert.equal(instruction(text),null,text)
})
test('delivery preference leaves actual deadline open and preserves explicit cap on answer',()=>{
 const state=turn({},'Get me the quickest delivery of this product under Rs 90','amul')
 assert.equal(state.next,'deadline')
 const next=turn(state,'I need delivery within the next 24 hours')
 assert.equal(next.window,'day')
 assert.deepEqual(next.plan,{sort:'fastest',match:'exact',cheaper:false,limit:8999})
})
test('an explicit cheaper comparison cannot be satisfied by a more expensive alternative',()=>{
 const state=turn({},'Show me a cheaper alternative with fastest delivery within a day','amul')
 assert.equal(state.next,'ready')
 assert.deepEqual(compare(state.product,state.plan,listings,state.window).map(row=>row.amount),[6400])
})
for(const combo of ['fastest and cheapest','cheapest and fastest delivery']){
 test('retain item, cap and deadline until a priority is chosen | '+combo,()=>{
  const x=turn({},'Find Amul Taaza 1 litre '+combo+' under ₹81 within a day')
  assert.equal(x.next,'clarify')
  assert.match(x.prompt,/cheapest.*fastest/i)
  assert.deepEqual([x.product,x.plan.limit,x.window],['amul',8099,'day'])
  assert.equal(turn(x,'within a day').next,'clarify')
  for(const [word,store] of [['cheapest','BigBasket'],['fastest','Zepto']]){
   const y=turn(x,word)
   assert.equal(y.next,'ready')
   assert.equal(y.plan.limit,8099)
   assert.equal(compare(y.product,y.plan,listings,y.window)[0].store,store)
  }
 })
}
test('new brand after alternatives requires an explicit decision, including after timing edits',()=>{
 const x=turn({},'Find a similar product to Amul Taaza 1 litre under ₹79 within a day')
 const y=turn(x,'Nandini GoodLife 1 litre')
 assert.equal(y.next,'clarify')
 assert.match(y.prompt,/Nandini.*alternative/i)
 assert.equal(y.product,'nandini')
 assert.equal(y.plan.match,'exact')
 assert.equal(y.plan.limit,7899)
 assert.equal(turn(y,'ASAP').next,'clarify')
 assert.equal(turn(y,'exact').plan.match,'exact')
 assert.equal(turn(y,'similar').plan.match,'similar')
 assert.equal(turn(y,'exact').next,'ready')
 assert.equal(turn(y,'similar').next,'ready')
})
test('product switch and mixed priorities cannot bypass one another',()=>{
 const x=turn(saved,'Nandini GoodLife 1 litre fastest and cheapest')
 const y=turn(x,'cheapest')
 assert.equal(y.next,'clarify')
 assert.equal(y.product,'nandini')
 assert.equal(turn(y,'exact').next,'ready')
 assert.equal(turn(y,'exact').plan.limit,saved.plan.limit)
})
test('malformed caps and competing matches never replace a previously accepted request',()=>{
 for(const tail of ['under','under ₹70 and below ₹80','same or similar','under ₹60 or ₹70']){
  const x=turn(saved,'Nandini GoodLife 1 litre fastest and cheapest '+tail)
  assert.equal(x.next,'clarify')
  assert.equal(x.product,saved.product)
  assert.deepEqual(x.plan,saved.plan)
 }
})
