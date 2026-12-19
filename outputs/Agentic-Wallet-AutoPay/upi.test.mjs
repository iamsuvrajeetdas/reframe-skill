import test from 'node:test'
import assert from 'node:assert/strict'
import {parseUPI} from './public/upi.js'

const base='upi://pay?pa=sample-shop@paytm'
const invalid={kind:'invalid_upi'}
test('static and Paytm UPI give only a masked, read-only preview',()=>{
 assert.deepEqual(parseUPI(base),{kind:'upi',address:'s***@paytm',name:'',amount:null})
 const x=parseUPI(base+'&pn=Test+Cafe&tr=order-example&cu=INR&mc=1234&tn=demo')
 assert.deepEqual(x,{kind:'upi',address:'s***@paytm',name:'Test Cafe',amount:null})
})
test('encoded keys, mixed case, Unicode and integer paise',()=>{
 assert.deepEqual(parseUPI(' UPI://PAY/?PA=sample%40PTY%45S&Pn=चाय%20घर&%61M=120.05&CU=inr '),
  {kind:'upi',address:'s***@ptyes',name:'चाय घर',amount:12005})
 for(const [am,paise] of [['9',900],['1.2',120],['0.01',1],['001.09',109],['9%2E50',950]])
  assert.equal(parseUPI(base+'&am='+am).amount,paise)
 assert.equal(parseUPI(encodeURIComponent(base+'&pn=Example%20Cafe&am=42')).amount,4200)
})
test('ambiguous amounts, currencies, addresses, duplicate keys and control characters fail closed',()=>{
 for(const amount of ['', '0','0.00','1.','1.234','1e4','-1','+2','NaN','1,000','1%20','999999999999999999'])
  assert.deepEqual(parseUPI(base+'&am='+amount),invalid)
 for(const s of ['upi://pay','upi://pay?am=9','upi://pay?pa=abc','upi://pay?pa=x@y@z','upi://unexpected?pa=abc@bank',
  base+'&PA=other@bank',base+'&am=3&%41M=9',base+'&cu=USD',base+'&pn=%ZZ',base+'&pn=%FF',base+'&pn=Test%0AName',
  base+'&pn=Test%00',base+'&pn=%E2%80%AE',base+'#am=9',base+'&pn=Name&pn=Other',base+'&pn=Test\tName',base+'&pn=%3Ctest%3E'])
  assert.deepEqual(parseUPI(s),invalid)
})
test('Paytm-only links stay unsupported, unrelated QR payloads remain separate',()=>{
 for(const link of ['paytmmp://cash_wallet?example=1','paytm://pay','https://p.paytm.me/abc','https://paytm.com/qr/abc','https://qr.paytm.in/abc'])
  assert.deepEqual(parseUPI(link),{kind:'paytm_link'})
 for(const other of [null,{},'','buddy-demo://merchant/cafe','https://paytm.com.example.org/','note upi://pay','https://example.org/?url=upi://pay'])
  assert.equal(parseUPI(other),null)
})
test('nested payment links, untrusted fields and misleading labels never create previews',()=>{
 for(const suffix of ['&url=https%3A%2F%2Fexample.org','&redirect=https://example.org','&verified=true',
  '&merchant=auto-01','&amount=200','&am=5&mam=500','&tn=notes%26am%3D900','&pn=Test%253Cname','&pn=upi%3A%2F%2Fpay',
  '&pn=demo%40otherbank','&pn=www.example.org','&pn=Paid%20%E2%82%B950','&pn=demo%26am%3D123','&tn=https://example.org'])
  assert.deepEqual(parseUPI(base+suffix),invalid)
 assert.equal(parseUPI(base+'&pn=Tea+%26+Coffee&mc=1234&mode=02&orgid=000000').name,'Tea & Coffee')
})
test('invalid address forms and unsafe monetary precision fail closed',()=>{
 for(const id of ['demo..test@bank','demo.@bank','demo@bank.','demo@bank.-store','demo@bank-'])
   assert.deepEqual(parseUPI('upi://pay?pa='+id),invalid)
 assert.deepEqual(parseUPI(base+'&am=90071992547409.91'),invalid)
})
