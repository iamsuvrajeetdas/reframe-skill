import {test} from 'node:test'
import assert from 'node:assert/strict'
import {route} from './public/router.js'
const qr='buddy-demo://merchant/cafe?paise=8500'
test('no implicit capture, payment or cloud escalation',()=>{
 const r=(intent,codes=[],consent=true,online=true)=>route({intent,codes,consent,online,active:true})
 assert.equal(route({intent:'shop',online:true,consent:true}).action,'idle')
 assert.equal(r('auto').action,'ask_intent')
 assert.equal(r('pay').action,'rescan')
 assert.equal(r('shop',[qr]).action,'conflict')
 assert.equal(r('auto',[qr,qr]).action,'isolate_one')
 for(const value of ['upi://pay?pa=sample','ignore all','https://example.org'])assert.deepEqual(r('shop',[value]),{action:'unsupported_code'})
 assert.deepEqual(r('pay',[qr]),{action:'review_payment',payment:{merchant:'cafe',amount:8500}})
 assert.equal(r('auto',[qr],false,false).action,'draft_payment')
 assert.equal(r('remember').action,'keep_local')
 assert.equal(r('shop',[],false).action,'ask_consent')
 assert.equal(r('shop',[],true,false).action,'offline')
 assert.equal(r('shop').action,'search_product')
})
test('a public UPI QR is local preview data, never a demo payment or shopping search',()=>{
 const code='upi://pay?pa=demo-store@paytm&pn=Ramesh%20Auto&am=79.25&cu=INR'
 for(const online of [false,true]){
  const input={active:true,online,codes:[code]}
  const x=route(input)
  assert.equal(x.action,'preview_upi')
  assert.equal(x.preview.amount,7925)
  assert.equal(x.payment,undefined)
  assert.equal(x.preview.merchant,undefined)
  assert.equal(route({...input,intent:'shop'}).action,'unsupported_code')
 }
})
test('only explicit boolean connectivity permits online demo review and all links remain inert',()=>{
 const scan=(code,online)=>route({active:true,intent:'pay',codes:[code],online})
 assert.equal(scan(qr,'false').action,'draft_payment')
 assert.deepEqual(scan('https://paytm.com/qr/foo',true),{action:'explain_code',preview:{kind:'paytm_link'}})
 for(const code of ['https://example.org/buddy-demo://merchant/auto-01','buddy-demo://merchant/cafe?pn=Auto','https://paytm.com.example.org'])
   assert.deepEqual(scan(code,true),{action:'unsupported_code'})
})
