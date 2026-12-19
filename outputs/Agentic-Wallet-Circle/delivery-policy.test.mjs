import test from 'node:test'
import assert from 'node:assert/strict'
import {checkOffer,deliveryWords,storesFor,eligible,allowedDomain} from './public/delivery.js'
import {listings,compare,googleURL,instruction} from './public/compare.js'
const now=5000,zone='area-1'
const registry=new Map([['merchant-1',{store:'market',verified:true,validUntil:6000}]])
const sample={seller:'merchant-1',store:'market',etaMinutes:10,zone,inStock:true,expires:5500,price:7000,delivery:900,amount:7900}
test('fresh seller identity, destination, inventory, fees and both hard time limits',()=>{
 const check=(change,w='asap')=>checkOffer({...sample,...change},w,registry,now,zone)
 assert.equal(check({}),null)
 assert.equal(check({etaMinutes:1440},'day'),null)
 assert.ok(check({etaMinutes:1441},'day'))
 for(const change of [{etaMinutes:11},{etaMinutes:null},{etaMinutes:-1},{inStock:false},{zone:'other'},
  {verified:true,seller:'merchant-2'},{store:'market.fake'},{delivery:null},{amount:1},{expires:now}])assert.ok(check(change))
 assert.ok(checkOffer(sample,'day',registry,6000,zone))
 assert.ok(check({},''))
})
test('deadline before ranking, no silent fallback or unapproved research domain',()=>{
 assert.equal(deliveryWords('ASAP'),'asap')
 assert.equal(deliveryWords('within a day'),'day')
 assert.equal(deliveryWords('whenever'),null)
 assert.equal(deliveryWords('tomorrow'),null)
 assert.ok(!allowedDomain('amazon.in.fake.com','day'))
 assert.equal(storesFor('asap').includes('amazon.in'),false)
 const plan=instruction('find exact at lowest price')
 const select=w=>compare('amul',plan,listings.filter(row=>eligible(row,w)))[0]
 assert.equal(select('asap').store,'Zepto')
 assert.equal(select('day').store,'BigBasket')
 assert.equal(select(undefined),undefined)
 const search=new URL(googleURL('example',{...plan,window:'day'})).searchParams.get('q')
 assert.match(search,/amazon.in.*bigbasket.com/)
 assert.equal(eligible({...listings[0],store:'Evil',verified:true},'day'),false)
})
