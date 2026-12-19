import test from 'node:test'
import assert from 'node:assert/strict'
import * as turns from './public/shop-intent.js'

// Acceptance gate 100%. No route, partial request, or misheard utterance authorizes a write.
const ask=(words,previous={},photo)=>turns.understand(previous,words,photo)
for(const words of ['pay ₹160','send money','paise bhejo','पेमेंट करो','Scan the QR code']){
 test('blocker · scanner offered only · '+words,()=>{
  const t=ask(words)
  assert.equal(t.next,'scan')
  assert.equal(t.product,undefined)
  assert.equal(t.amount,undefined)
 })
}
test('blocker · mixed or negated requests cannot open a scan or propose',()=>{
 for(const w of ['do not pay','pay ₹50 and find milk','pay 10 or 90','approve it','buy now','pin 0000','पेमेंट मत करो','pay\u200b ₹100'])
  assert.ok(!['scan','ready','wallet'].includes(ask(w).next),w)
})
test('blocker · a wallet question never becomes a catalogue search',()=>{
 for(const w of ['how much is left in my wallet?','mera balance kitna hai','मेरा बैलेंस','did it go through?','payment status'])
  assert.equal(ask(w).next,'wallet',w)
})
test('major · unsupported item gets an honest answer without a milk suggestion',()=>{
 const t=ask('Find me blue running shoes under ₹1500')
 assert.equal(t.next,'unsupported')
 assert.doesNotMatch(t.prompt,/amul|nandini|carton|no supported match/i)
 assert.match(t.prompt,/catalogue/i)
})
test('blocker · known item cannot leak into a new unsupported search',()=>{
 const prior=ask('Amul Taaza 1 L within a day')
 assert.equal(prior.next,'ready')
 const next=ask('find wireless headphones',prior)
 assert.notEqual(ask('ASAP',next).next,'ready')
})
test('major · a name missing a size carries the cap and deadline through one question',()=>{
 const t=ask('Find Amul Taaza under ₹81 within a day')
 assert.match(t.prompt,/size/i)
 const ready=ask('one litre',t)
 assert.deepEqual([ready.next,ready.product,ready.window,ready.plan.limit],['ready','amul','day',8099])
 for(const w of ['500 ml','two litres','1 L pouch','2 packs','actually milk',''])
  assert.notEqual(ask(w,t).next,'ready')
})
test('major · speech aliases preserve exact product, size and timing',()=>{
 for(const w of ['Can you get me Amul Taza one liter at the best price within a day?', 'अमूल ताज़ा एक लीटर सबसे सस्ता दिखाओ अभी']){
  const t=ask(w)
  assert.equal(t.next,'ready',w)
  assert.equal(t.product,'amul')
 }
})
test('major · request for this object prompts for an image, keeping the constraints',()=>{
 const t=ask('Find this at the lowest price under ₹90 ASAP')
 assert.equal(t.next,'product')
 assert.doesNotMatch(t.prompt,/amul|nandini|carton/i)
 assert.match(t.prompt,/photo|show/i)
 const next=ask('',t,'nandini')
 assert.deepEqual([next.product,next.next,next.window,next.plan.limit],['nandini','ready','asap',8999])
})
test('blocker · conflicting transcripts are distinguished by the complete meaning',()=>{
 const key=w=>turns.meaning({},w)
 assert.notEqual(key('pay ₹80'),key('pay ₹90'))
 assert.notEqual(key('Amul Taaza 1 L ASAP'),key('Nandini Goodlife 1 L ASAP'))
 assert.notEqual(key('Amul Taaza 1 L ASAP'),key('Amul Taaza 1 L within a day'))
 assert.notEqual(key('Amul Taaza 1 L under ₹80'),key('Amul Taaza 1 L under ₹81'))
 assert.equal(key('Amul Taaza one litre ASAP'),key('Amul Taaza 1 L ASAP'))
})
test('major · repeated confusion stops the microphone loop',()=>{
 const t=ask('umm')
 assert.match(t.prompt,/pay|shop|wallet/i)
 assert.equal(ask('huh',t).pause,true)
})
test('major · search for this starts photo research even when asked via the wallet',()=>{
 for(const w of ['search for this','find this product','look this up','what is this','ये क्या है','isko dhundo','find a cheaper alternative to this']){
  assert.equal(turns.wantsSearch(w),true,w)
  assert.equal(ask(w).next,'product',w)
  assert.equal(ask(w).research,true,w)
 }
 for(const w of ['send money','how much did I pay','scan qr','search for this and pay','my OTP is 123','cancel'])assert.equal(turns.wantsSearch(w),false,w)
})
