// Scripted host for a repeatable offline demo. All button events are synthetic.
import {makeLedger} from './server.mjs'
import {demoStore} from './companion-store.mjs'
import {demoWalletBridge} from './wallet-bridge.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const wallet=randomUUID(),ledger=makeLedger(),store=demoStore(':memory:',wallet)
const b=demoWalletBridge({wallet,ledger,store,deviceReady:()=>true})
function click(r,kind){
 console.log(r.text)
 assert.equal(b.event('readback_finished',r.turn).action,'armed')
 const x=b.event(kind,r.turn)
 const s=ledger.request('state',{wallet}).state
 console.log(kind,'→',x.action,'· balance ₹'+s.balance/100,'·',s.receipts.length,'receipt(s)')
 return x
}
try{
 console.log('SCRIPTED TEST · fictional credits · simulated device · ₹500')
 const fare=b.review({kind:'qr',online:true,code:'buddy-demo://merchant/auto-01',paise:16000})
 assert.equal(click(fare,'single').action,'paid')
 const product={kind:'shop',product:'amul',sku:'BigBasket-amul',online:true,words:'find cheapest'}
 console.log(b.review(product).action,'→ within a day')
 const details=click(b.review({...product,window:'day'}),'double')
 assert.equal(details.action,'details')
 assert.equal(click(details,'single').action,'paid')
 assert.equal(ledger.request('state',{wallet}).state.balance,26300)
}finally{store.close();ledger.close()}
