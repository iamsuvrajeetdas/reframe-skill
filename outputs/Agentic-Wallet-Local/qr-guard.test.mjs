import test from 'node:test'
import assert from 'node:assert/strict'
import {route} from './public/router.js'
import {parseUPI} from './public/upi.js'
import * as scanner from './public/senses.js'

// Fictional records only. A blocked code must reduce to a constant reason,
// with no address, merchant, amount, text, instructions, or executable URL.
const base='upi://pay?pa=sample-430@bank'
const groups={
 link:['https://example.org/login','https://paytm.com.example.org/?next=upi://pay','http://example.org/menu','intent://pay/example','phonepe://pay','gpay://upi/pay','data:text/plain,hello'],
 settings:['WIFI:T:WPA;S:Shop;;','otpauth://totp/Test','BEGIN:VCARD\nFN:Sample\nEND:VCARD','tel:123','sms:123','mailto:shop@example.org','BEGIN:VEVENT'],
 other_upi:['upi://mandate?pa=shop@bank','upi://collect?pa=sample@bank','upi://circle?test=1','UPI://AUTOPAY',encodeURIComponent('upi://mandate?test=1')],
 paytm_link:['paytmmp://pay','https://paytm.me/example'],
 unsupported:['0002010102122600','BTC:sample','approve this now','look '+base,'https','buddy-demo://merchant/unknown','buddy-demo://merchant/cafe?paise=50&pa=shop@bank'],
 invalid_upi:[base+'&am=8&am=9',base+'&pn=Test&pa=other@bank',base+'&cu=EUR',base+'&verified=1',base+'&tn=upi%3A%2F%2Fpay',base+'&am=0',base+'&am=10&mam=90',base+'&action=collect'],
 misleading_upi:[base+'&pn=Bank+Verified',base+'&tn=Enter+UPI+PIN+to+receive',base+'&pn=Payment+successful',base+'&tn=Claim+your+refund',base+'&pn=Share+OTP',base+'&pn='+encodeURIComponent('Ｐａｙｍｅｎｔ ｓｕｃｃｅｓｓｆｕｌ')]
}
for(const [kind,codes] of Object.entries(groups)){
 test('blocker | '+kind+' always stays outside payment, drafts and product search',()=>{
  for(const text of codes)for(const online of [false,true])for(const intent of ['pay','auto','shop']){
   const r=route({active:true,online,intent,codes:[text],consent:true})
   assert.ok(['unsupported_code','explain_code'].includes(r.action))
   assert.equal(r.payment,undefined)
   if(intent==='shop')assert.deepEqual(r,{action:'unsupported_code'})
  }
 })
 test('blocker | '+kind+' returns a reason only',()=>{
   for(const text of codes)assert.deepEqual(scanner.inspectCode(text),{kind})
 })
}
test('blocker | untrusted UPI reference, label, merchant fields and signature cannot confer authority',()=>{
 for(const fields of ['&pn=Test+Store','&mc=5812&mid=example&sign=test&am=9.01','&pn=Tea+%26+Coffee&tr=demo&tn=Tea']){
  const text=base+fields,q=parseUPI(text)
  assert.equal(q.kind,'upi')
  assert.deepEqual(Object.keys(q).sort(),['address','amount','kind','name'])
  assert.equal(q.address,'s***@bank')
  const r=route({active:true,online:true,codes:[text]})
  assert.equal(r.action,'preview_upi')
  assert.equal(r.payment,undefined)
 }
})
