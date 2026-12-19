// Pure policy regression cases. Passing means eligible for review, never a debit.
import test from 'node:test'
import assert from 'node:assert/strict'
import {checkOffer,quote,eligible} from './public/delivery.js'
import {instruction,compare} from './public/compare.js'

const seller = {store:'Orchard Demo',verified:true,validUntil:5100}
const registry = new Map([['orchard',seller],['orchard-new',{...seller,verified:false}]])
const offer = Object.freeze({seller:'orchard',store:seller.store,zone:'test-zone',inStock:true,
  expires:5000,etaMinutes:10,price:5800,delivery:200,amount:6000})
const decision = (change={},now=4999,window='asap') =>
  checkOffer({...offer,...change},window,registry,now,'test-zone')

test('store must match a currently verified seller, independently of listing price',()=>{
  assert.equal(decision(),null)
  for(const change of [{seller:'unlisted'},{seller:'orchard-new'},{store:'Meadow Demo'}])
    assert.equal(decision(change),'Seller not verified')
  assert.equal(decision({expires:5200},5100),'Seller not verified')
})
test('freshness and delivery deadlines are checked again at review time',()=>{
  assert.equal(decision({},5000),'Fresh quote required')
  assert.equal(decision({etaMinutes:11}),'Delivery time missing or too late')
  assert.equal(decision({etaMinutes:1440},4999,'day'),null)
  assert.equal(decision({etaMinutes:1441},4999,'day'),'Delivery time missing or too late')
  assert.equal(decision({},4999,''),'Ask when delivery is needed')
  for(const change of [{zone:'other'},{inStock:false}])
    assert.equal(decision(change),'Stock or delivery area unconfirmed')
})
test('all-in price must reconcile to integer paise including changed delivery fees',()=>{
  assert.equal(decision({delivery:0,amount:5800}),null)
  assert.equal(decision({delivery:201,amount:6001}),null)
  for(const change of [{delivery:201},{delivery:undefined},{price:5799},{amount:5999},{delivery:0.5,amount:5800.5}])
    assert.equal(decision(change),'Total unconfirmed')
})
test('a changed quote is distinguishable from the reviewed snapshot and can become ineligible',()=>{
  const item={sku:'usb1',price:5400,delivery:600,amount:6000}
  const reviewed=quote(item,'day')
  assert.deepEqual(reviewed,{sku:'usb1',seller:'lab-@demo',store:'Demo shop',amount:6000,window:'day',etaMinutes:60})
  assert.deepEqual(quote({...item},'day'),reviewed)
  assert.notDeepEqual(quote({...item,delivery:601,amount:6001},'day'),reviewed)
  assert.equal(quote({...item,available:false},'day'),null)
  assert.equal(quote(item,'asap'),null)
  assert.equal(quote({...item,sku:'unknown-demo'},'day'),null)
})
test('deadline and mandatory fees change ranking, with no automatic budget increase',()=>{
  const base={unit:'1x1000ml-toned-carton',product:'amul'}
  const inventory=[
    {...base,store:'Zepto',sku:'Zepto-amul',price:5100,delivery:900,amount:6000},
    {...base,store:'BigBasket',sku:'BigBasket-amul',price:5700,delivery:100,amount:5800}
  ]
  const select=(window,text)=>compare('amul',instruction(text),inventory.filter(row=>eligible(row,window))).map(row=>row.sku)
  assert.deepEqual(select('day','exact up to 60'),['BigBasket-amul','Zepto-amul'])
  assert.deepEqual(select('asap','exact up to 60'),['Zepto-amul'])
  assert.deepEqual(select('asap','exact under 60'),[])
  assert.deepEqual(select('day','exact under 60'),['BigBasket-amul'])
})
test('a cheaper substitute needs explicit permission, equal pack and a price baseline',()=>{
  const unit='1x1000ml-toned-carton'
  const source={unit,product:'amul',price:6000,delivery:0,amount:6000}
  const other={unit,product:'nandini',price:5400,delivery:500,amount:5900}
  const plan=instruction('find cheaper alternative')
  assert.deepEqual(compare('amul',instruction('find exact'),[source,other]),[source])
  assert.deepEqual(compare('amul',plan,[source,other]),[other])
  assert.deepEqual(compare('amul',plan,[other]),[])
  assert.deepEqual(compare('amul',plan,[source,{...other,unit:'500ml'}]),[])
  assert.deepEqual(compare('amul',plan,[source,{...other,delivery:600,amount:6000}]),[])
})
