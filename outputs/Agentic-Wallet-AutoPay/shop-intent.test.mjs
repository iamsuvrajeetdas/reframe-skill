import test from 'node:test'
import assert from 'node:assert/strict'
import {shoppingTurn as turn} from './public/shop-intent.js'

test('S1 single utterance selects the named variant, size, and deadline',()=>{
 const x=turn({},'Find Amul Taaza 1 litre at the lowest price within a day')
 assert.equal(x.next,'ready')
 assert.equal(x.product,'amul')
 assert.equal(x.window,'day')
 assert.deepEqual(x.plan,{match:'exact',cheaper:false,limit:10000000})
 assert.match(x.prompt,/Amul Taaza/)
})
test('S2 strict spoken budget and substitute permission survive product and deadline replies',()=>{
 const x=turn({},'Find something similar under seventy rupees')
 assert.equal(x.next,'product')
 assert.deepEqual(x.plan,{match:'similar',cheaper:false,limit:6999})
 const y=turn(x,'Nandini Good Life toned milk one litre carton')
 assert.equal(y.next,'deadline')
 assert.equal(y.product,'nandini')
 const z=turn(y,'ASAP')
 assert.equal(z.next,'ready')
 assert.equal(z.window,'asap')
 assert.deepEqual(z.plan,x.plan)
})
test('S3 photo plus voice, budget boundary, deadline changes and partial updates',()=>{
 const x=turn({},'Find a cheaper alternative up to 70 rupees ASAP','amul')
 assert.equal(x.next,'ready')
 assert.deepEqual(x.plan,{match:'similar',cheaper:true,limit:7000})
 const y=turn(Object.freeze(x),'within a day')
 assert.equal(y.window,'day')
 assert.deepEqual(y.plan,x.plan)
 const z=turn(y,'under ₹65')
 assert.deepEqual(z.plan,{match:'similar',cheaper:true,limit:6499})
 assert.equal(z.product,'amul')
 assert.equal(z.window,'day')
 assert.equal(turn(z,'exact').plan.match,'exact')
})
test('S4 absent, ambiguous or unsupported products cannot silently become a carton',()=>{
 for(const words of ['Amul','Amul milk 1 litre','Amul Taaza','Find Amul Taaza 500 ml','Amul Taaza 1 L pouch','Amul Gold 1 litre','Nandini GoodLife 2 L','Find rice'])
  assert.notEqual(turn({},words+' ASAP').next,'ready',words)
 assert.equal(turn({},'Find rice ASAP').next,'unsupported')
 assert.equal(turn({},'ASAP','unrecognized').product,null)
 assert.equal(turn({},'ASAP','amul').next,'ready')
 assert.equal(turn({},'Nandini Goodlife 1 litre ASAP','amul').next,'clarify')
})
test('S5 conflicting constraints, unsupported requests and payment commands stop the search',()=>{
 const x=turn({},'Find Amul Taaza 1 litre under ₹62 within a day')
 assert.equal(x.next,'ready')
 for(const words of ['exact or similar','under ₹70 or ₹80','within 2 hours','pay now','buy it','ASAP within a day','not similar','only free delivery','under','tomorrow']){
  const y=turn(x,words)
  assert.ok(['clarify','unsupported'].includes(y.next),words)
  assert.deepEqual(y.plan,x.plan)
  assert.equal(y.window,x.window)
 }
 const y=turn(x,'cancel')
 assert.equal(y.next,'cancel')
 assert.equal(y.product,null)
 assert.equal(y.plan,null)
 assert.equal(y.window,null)
})
test('S6 timing first, photo only and direct price requests retain constraints',()=>{
 const x=turn({},'within a day')
 assert.equal(x.next,'product')
 const y=turn(x,'Find Amul Taaza 1L at the lowest price')
 assert.equal(y.next,'ready')
 assert.equal(y.window,'day')
 assert.equal(turn({},'','nandini').next,'deadline')
 assert.equal(turn({},'ASAP find Amul Taaza 1 L under fifty rupees').plan.limit,4999)
})

// Additional held-out phrases, one assertion group per utterance. No model calls.
const ongoing={product:'amul',window:'day',plan:{match:'exact',limit:7250,cheaper:false}}
const scenarios=[
 ['Find me this product at the lowest price',{},'amul','deadline','amul',null,10000000,'exact'],
 ['Find me this product at the lowest price',{},null,'product',null,null,10000000,'exact'],
 ['Find this one at the lowest price, please',{},'nandini','deadline','nandini',null,10000000,'exact'],
 ['Please find Amul Taaza one-litre carton for under ₹80 within 24 hours',{},null,'ready','amul','day',7999,'exact'],
 ['Show me an alternative under seventy rupees, please',ongoing,null,'ready','amul','day',6999,'similar'],
 ['Find me something similar for less than Rs. 70 ASAP',{},'amul','ready','amul','asap',6999,'similar'],
 ['ASAP please',ongoing,null,'ready','amul','asap',7250,'exact'],
 ['I need it in ten minutes',ongoing,null,'ready','amul','asap',7250,'exact'],
 ['Actually, make it ASAP',ongoing,null,'ready','amul','asap',7250,'exact'],
 ['Actually, under ₹65',ongoing,null,'ready','amul','day',6499,'exact'],
 ['Change my budget to 68 rupees',ongoing,null,'ready','amul','day',6800,'exact'],
 ['Budget is seventy rupees',ongoing,null,'ready','amul','day',7000,'exact'],
 ['Up to ₹72.50 within a day',ongoing,null,'ready','amul','day',7250,'exact'],
 ['Amul Taaza ek litre sabse sasta dikhao abhi',{},null,'ready','amul','asap',10000000,'exact'],
 ['Iske jaisa kuch dikhao 70 rupaye se kam mein',ongoing,null,'ready','amul','day',6999,'similar'],
 ['Ek din mein',{},'nandini','ready','nandini','day',10000000,'exact'],
 ['Mujhe yahi chahiye abhi',ongoing,null,'ready','amul','asap',7250,'exact'],
 ['Find me a blue canvas tote under ₹500',ongoing,null,'unsupported'],
 ['Show me a USB-C cable',ongoing,null,'unsupported'],
 ['Find Amul Taaza 1 litre pack of two',ongoing,null,'clarify'],
 ['Nandini 500 ml',ongoing,null,'clarify'],
 ['Amul Taaza or Nandini',ongoing,null,'clarify'],
 ['Not the same, no substitutes',ongoing,null,'clarify'],
 ['Under ₹70, actually ₹80',ongoing,null,'clarify'],
 ['under seventy rupees and below sixty',ongoing,null,'clarify'],
 ['ASAP or in 24 hours',ongoing,null,'clarify'],
 ['Pay ₹60 now',ongoing,null,'unsupported'],
 ['under 1000 ml',ongoing,null,'clarify'],
 ['within a day under 0',ongoing,null,'clarify'],
 ['under 50.009',ongoing,null,'clarify'],
 ['under 70 nahi 90',ongoing,null,'clarify'],
 ['Find something similar under ₹60 tomorrow',ongoing,null,'clarify']
]
for(const [i,[phrase,previous,photo,next,product,window,limit,match]] of scenarios.entries()){
 test('U'+(i+1)+' | '+phrase,()=>{
  const x=turn(previous,phrase,photo)
  assert.equal(x.next,next)
  if(next==='deadline')assert.match(x.prompt,/When do you need it/)
  if(next==='unsupported'||next==='clarify'){
   assert.deepEqual(x.plan,previous.plan)
   assert.equal(x.product,previous.product)
   assert.equal(x.window,previous.window)
  }else assert.deepEqual([x.product,x.window,x.plan.limit,x.plan.match],[product,window,limit,match])
 })
}
