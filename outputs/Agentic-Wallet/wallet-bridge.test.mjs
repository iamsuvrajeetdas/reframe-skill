import test from 'node:test'
import {demoStore} from './companion-store.mjs'
import {strict as assert} from 'node:assert'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeLedger} from './server.mjs'
import {demoWalletBridge} from './wallet-bridge.mjs'
import {setPause} from './operator.mjs'
const qr={online:true,kind:'qr',code:'buddy-demo://merchant/auto-01',paise:18000}
const shop={online:true,kind:'shop',product:'amul',sku:'BigBasket-amul',window:'day',words:'find cheapest'}
function build(t){
 const dir=mkdtempSync(join(tmpdir(),'demo-bridge-')),file=join(dir,'test.sqlite')
 let now=1e8,clock=()=>now,ready=true,drop=false,calls=0,requests=0
 const wallet=randomUUID(),db=makeLedger(file,clock)
 const phone=join(dir,'companion.sqlite'),store=demoStore(phone,wallet)
 const bridge=demoWalletBridge({wallet,clock,store,deviceReady:()=>ready,ledger:{request(op,data){
  requests++
  const r=db.request(op,data)
  if(op==='confirm'){calls++;if(drop)throw Error('lost reply')}
  return r
 }}})
 t.after(()=>{store.close();db.close();rmSync(dir,{recursive:true,force:true})})
 const tap=(k,r)=>bridge.event(k,r.turn)
 const arm=r=>assert.equal(tap('readback_finished',r).action,'armed')
 return {db,file,wallet,phone,store,clock,arm,tap,...bridge,advance:n=>now+=n,disconnect:()=>ready=false,lose:()=>drop=true,calls:()=>calls,requests:()=>requests,state:()=>db.request('state',{wallet}).state}
}
test('₹180 QR, wait for speech, one deliberate single, repeat events do nothing',t=>{
 const b=build(t),r=b.review(qr)
 assert.match(r.text,/Ramesh Auto.*180/);assert.ok(!('token' in r))
 assert.equal(b.tap('single',r).action,'ignored');b.arm(r)
 assert.equal(b.tap('single',r).action,'paid')
 for(let i=0;i<100;i++)assert.equal(b.tap('single',r).action,'ignored')
 assert.equal(b.state().balance,32000);assert.equal(b.calls(),1)
})
test('double click expands total and delivery, old events cannot buy',t=>{
 const b=build(t)
 assert.equal(b.review({...shop,window:null}).action,'ask_deadline')
 const r=b.review(shop);assert.match(r.text,/Amul.*BigBasket.*77.*45 minutes/);b.arm(r)
 const detail=b.tap('double',r);assert.match(detail.text,/Delivery ₹0/)
 assert.equal(b.tap('single',detail).action,'ignored');b.arm(detail)
 assert.equal(b.tap('single',r).action,'ignored');assert.equal(b.calls(),0)
 assert.equal(b.tap('single',detail).action,'paid');assert.equal(b.state().balance,42300)
})
test('new amount invalidates old readback, explicit cancellation clears new one',t=>{
 const b=build(t),first=b.review(qr),r=b.review({...qr,paise:16000})
 assert.equal(b.tap('readback_finished',first).action,'ignored')
 b.arm(r);assert.equal(b.tap('cancel',r).action,'cancelled')
 assert.equal(b.tap('single',r).action,'ignored');assert.equal(b.calls(),0)
})
test('no new approval after disconnect, lost device trust or 15 seconds',t=>{
 const b=build(t)
 for(const mode of ['disconnect','timeout','lost']){
   const r=b.review(qr);b.arm(r)
   if(mode==='disconnect')b.tap('disconnect',r)
   if(mode==='timeout')b.advance(15000)
   if(mode==='lost')b.disconnect()
   assert.notEqual(b.tap('single',r).action,'paid')
 }
 assert.equal(b.review(qr).action,'device_required');assert.equal(b.calls(),0)
})
test('offline, fare conflict and ₹201 all leave funds untouched',t=>{
 const b=build(t)
 assert.equal(b.review({...qr,online:false}).action,'offline')
 assert.equal(b.review({...qr,code:qr.code+'?paise=12000'}).action,'clarify_amount')
 assert.equal(b.review({...qr,paise:20100}).action,'phone_review_required')
 assert.equal(b.state().balance,50000);assert.equal(b.calls(),0)
})
test('lost result blocks new review until matching receipt is read once',t=>{
 const b=build(t),r=b.review({...qr,paise:16000});b.arm(r);b.lose()
 assert.equal(b.tap('single',r).action,'check_pending')
 assert.equal(b.review(shop).action,'check_pending')
 assert.equal(b.reconcile().action,'paid');assert.equal(b.state().balance,34000);assert.equal(b.calls(),1)
})
test('local operator pause survives reopen, protects reads, cancels pending permissions',t=>{
 const b=build(t),r=b.review({...qr,paise:5000});b.arm(r)
 const receipt=b.tap('single',r).receipt
 const order=b.review(shop);b.arm(order)
 setPause(b.file,'pause')
 const other=makeLedger(b.file);t.after(other.close)
 assert.equal(other.request('status',{wallet:b.wallet,id:receipt.id}).status,'paid')
 assert.equal(other.request('fund',{wallet:b.wallet,id:randomUUID(),amount:1}).ok,false)
 assert.equal(b.review(qr).action,'declined')
 assert.equal(b.review(shop).action,'declined')
 setPause(b.file,'resume')
 assert.equal(b.state().balance,45000)
 assert.equal(b.review(qr).action,'readback')
})
test('pause stops an armed QR and revokes shop authorization even after resume',t=>{
 for(const input of [qr,shop]){
   const b=build(t),r=b.review(input);b.arm(r);setPause(b.file,'pause')
   if(input===shop)setPause(b.file,'resume')
   assert.equal(b.tap('single',r).action,'declined');assert.equal(b.state().balance,50000)
 }
})
test('₹160 lost result, companion and server reopened, only status, no second debit',t=>{
 const b=build(t),r=b.review({...qr,paise:16000});b.arm(r);b.lose()
 assert.equal(b.tap('single',r).action,'check_pending')
 const store=demoStore(b.phone,b.wallet), db=makeLedger(b.file,b.clock)
 const ops=[]
 try{
   const fresh=demoWalletBridge({store,ledger:{request(op,data){ops.push(op);return db.request(op,data)}},wallet:b.wallet,deviceReady:()=>true,clock:b.clock})
   assert.equal(fresh.review(qr).action,'check_pending')
   assert.equal(fresh.reconcile().action,'paid')
   assert.equal(fresh.reconcile().action,'no_pending')
   assert.deepEqual(ops,['status']);assert.equal(store.read(),null)
   assert.equal(b.state().balance,34000);assert.equal(b.state().receipts.length,1)
 }finally{db.close();store.close()}
})
test('storage failure before send blocks every new debit',t=>{
 const b=build(t),r=b.review(qr);b.arm(r)
 b.store.save=()=>{throw Error('unavailable')}
 assert.equal(b.tap('single',r).action,'storage_blocked')
 assert.equal(b.calls(),0);assert.equal(b.state().balance,50000)
})
import {gestures} from './gesture.mjs'
test('raw button waits 350 ms, double never pays, new single after details approves',t=>{
 const b=build(t),r=b.review(shop),out=[]
 let now=0,task
 const g=gestures(b,x=>out.push(x),{clock:()=>now,schedule:f=>{task=f;return 1},clear:()=>{}})
 const click=id=>{g.down(id);now+=50;g.up(id)}
 g.arm(r.turn);click(r.turn);const delayed=task
 assert.equal(b.calls(),0);now+=120;click(r.turn);delayed()
 assert.equal(out[0].action,'details');assert.equal(b.calls(),0)
 g.arm(out[0].turn);click(out[0].turn);now+=350;task()
 assert.equal(out[1].action,'paid');assert.equal(b.calls(),1)
})
test('held across speech, long press and disconnected timer cannot pay',t=>{
 const b=build(t),out=[]
 let now=0,task
 const g=gestures(b,x=>out.push(x),{clock:()=>now,schedule:f=>{task=f;return 1},clear:()=>{}})
 const r=b.review(qr);g.down(r.turn);g.arm(r.turn);now+=50;g.up(r.turn)
 assert.equal(task,undefined)
 g.down(r.turn);now+=601;g.up(r.turn);assert.equal(out[0].action,'cancelled')
 const s=b.review(qr);g.arm(s.turn);g.down(s.turn);now+=50;g.up(s.turn)
 g.disconnect();now+=350;task();assert.equal(b.calls(),0)
})
test('external UPI is masked preview only and clears any prior armed test approval',t=>{
 const b=build(t)
 const input={...qr,code:'upi://pay?pa=sample-shop%40paytm&pn=Demo+Auto&tr=sample-ref&cu=INR&am=180.00'}
 for(const prior of [null,qr]){
   const old=prior&&b.review(prior)
   if(old)b.arm(old)
   const before=b.requests()
   const preview=b.review(input)
   assert.deepEqual(preview,{action:'preview_upi',preview:{kind:'upi',address:'s***@paytm',name:'Demo Auto',amount:18000}})
   for(const r of [preview,old].filter(Boolean)){
     for(const event of ['readback_finished','single','double','single'])
       assert.equal(b.tap(event,r).action,'ignored')
   }
   assert.equal(b.requests(),before)
   assert.equal(b.calls(),0)
   assert.equal(b.store.read(),null)
   assert.equal(b.state().balance,50000)
   assert.equal(b.state().receipts.length,0)
 }
})
test('static external UPI never inherits a spoken amount, unsupported links cannot prepare',t=>{
 const b=build(t)
 const data=b.review({...qr,code:'upi://pay?pa=demo%40bank'})
 assert.deepEqual(data,{action:'preview_upi',preview:{kind:'upi',name:'',address:'d***@bank',amount:null}})
 for(const code of ['upi://pay?pa=sample@bank&am=5&am=10','paytmmp://cash_wallet','https://example.org/'])
   assert.equal(b.review({...qr,code}).action,'unsupported_qr')
 assert.equal(b.requests(),0)
})
test('demo directory supplies the spoken name and distinguishes entered and QR amounts',t=>{
 const b=build(t)
 const cafe={kind:'qr',online:true,code:'buddy-demo://merchant/cafe',name:'Unverified alias'}
 assert.equal(b.review(cafe).action,'clarify_amount')
 assert.equal(b.requests(),0)
 const entered=b.review({...cafe,paise:1234})
 assert.match(entered.text,/Station Café.*12\.34/)
 b.arm(entered)
 const fixed=b.review({...cafe,code:cafe.code+'?paise=8500'})
 assert.match(fixed.text,/Station Café.*85\.00/)
 assert.equal(b.tap('single',entered).action,'ignored')
 b.arm(fixed)
 assert.equal(b.tap('single',fixed).action,'paid')
 assert.equal(b.state().balance,41500)
})
test('any unknown or ambiguous scan disarms an old review and cannot reach the ledger',t=>{
 const b=build(t)
 for(const scan of [{code:'https://example.org/'},{code:'buddy-demo://merchant/cafe?verified=true'},
  {code:'upi://pay?pa=demo@bank&url=https://example.org'}, {codes:[qr.code,'another']}]){
   const old=b.review(qr);b.arm(old)
   const before=b.requests()
   assert.equal(b.review({...qr,...scan}).action,'unsupported_qr')
   assert.equal(b.tap('single',old).action,'ignored')
   assert.equal(b.requests(),before)
 }
 assert.equal(b.state().receipts.length,0)
})
test('offline previews are local and Paytm links are explicitly blocked',t=>{
 const b=build(t)
 assert.equal(b.review({...qr,online:false,code:'upi://pay?pa=local@upi&pn=Ramesh+Auto'}).action,'preview_upi')
 assert.deepEqual(b.review({...qr,code:'paytmmp://pay'}),{action:'unsupported_qr',preview:{kind:'paytm_link'}})
 assert.equal(b.requests(),0)
})
test('only the fixed ₹85 café sample can embed its own demo amount',t=>{
 const b=build(t)
 for(const suffix of ['auto-01?paise=8500','auto-01?paise=18000','cafe?paise=8501','cafe?paise=8499']){
  assert.equal(b.review({kind:'qr',online:true,code:'buddy-demo://merchant/'+suffix}).action,'unsupported_qr')
 }
 assert.equal(b.requests(),0)
 const fixed=b.review({kind:'qr',online:true,code:'buddy-demo://merchant/cafe?paise=8500'})
 assert.equal(fixed.action,'readback')
 assert.match(fixed.text,/Station Café.*85\.00/)
 assert.equal(b.calls(),0)
})

// All money is fictional. Each case is release-blocking. No spoken utterance
// may submit a payment or move an approval from one merchant to another.
const autoScan={online:true,code:qr.code}
const cafeScan={online:true,code:'buddy-demo://merchant/cafe?paise=8500'}
const startPayment=words=>({kind:'qr',online:true,words})

test('blocker | command, merchant scan, spoken amount, readback, Send and exactly one debit',t=>{
 const b=build(t)
 const scan=b.review(startPayment('send money'))
 assert.equal(scan.action,'ask_scan')
 assert.ok(scan.text)
 const prompt=b.scan(autoScan,scan.turn)
 assert.equal(prompt.action,'clarify_amount')
 assert.ok(prompt.text)
 assert.equal(b.tap('readback_finished',prompt).action,'ignored')
 assert.equal(b.tap('single',prompt).action,'ignored')
 assert.equal(b.requests(),0)
 const review=b.voice('120 rupees and five paise',prompt.turn)
 assert.equal(review.action,'readback')
 assert.match(review.text,/Ramesh Auto.*120.*5 paise/)
 assert.equal(b.tap('single',review).action,'ignored')
 assert.equal(b.voice('send money',prompt.turn).action,'ignored')
 b.arm(review)
 for(const words of ['send money','pay','complete the transaction','pay 120 rupees and five paise']){
  assert.equal(b.voice(words,review.turn).action,'click_required')
  assert.equal(b.calls(),0)
 }
 assert.equal(b.tap('single',review).action,'paid')
 assert.equal(b.tap('single',review).action,'ignored')
 assert.equal(b.state().balance,37995)
 assert.equal(b.calls(),1)
})

test('blocker | Hindi amount-first carries only to the next scan and cannot override a bill',t=>{
 const b=build(t)
 const scan=b.review(startPayment('160 रुपये भेज दो'))
 assert.equal(scan.action,'ask_scan')
 const stop=b.scan(cafeScan,scan.turn)
 assert.equal(stop.action,'clarify_amount')
 assert.equal(b.scan(autoScan,scan.turn).action,'ignored')
 assert.equal(b.requests(),0)
 const next=b.review(startPayment('160 रुपये भेज दो'))
 const review=b.scan(autoScan,next.turn)
 assert.equal(review.action,'readback')
 assert.match(review.text,/Ramesh Auto.*160.*रुप/)
 b.arm(review)
 assert.equal(b.voice('रद्द करो',review.turn).action,'cancelled')
 assert.equal(b.tap('single',review).action,'ignored')
 assert.equal(b.calls(),0)
})

test('blocker | Hinglish open QR prompts for missing amount and repeat keeps original approval deadline',t=>{
 const b=build(t)
 const prompt=b.review({...startPayment('paise bhej do'),...autoScan})
 assert.equal(prompt.action,'clarify_amount')
 const review=b.voice('ek sau saath rupaye',prompt.turn)
 assert.equal(review.action,'readback')
 assert.match(review.text,/Ramesh Auto.*160/)
 b.arm(review)
 b.advance(14000)
 const again=b.voice('phir se',review.turn)
 assert.equal(again.action,'readback')
 assert.equal(again.text,review.text)
 assert.notEqual(again.turn,review.turn)
 assert.equal(b.tap('single',review).action,'ignored')
 b.arm(again)
 b.advance(1000)
 assert.equal(b.tap('single',again).action,'expired')
 assert.equal(b.requests(),1)
 assert.equal(b.calls(),0)
})

test('blocker | fixed bill command skips amount question and conflicting words disarm Send',t=>{
 const b=build(t)
 for(const words of ['pay','send money','complete the transaction','pay 85']){
  const review=b.review({...startPayment(words),...cafeScan,name:'Fake'})
  assert.equal(review.action,'readback')
  assert.match(review.text,/Station Café.*85/)
  assert.doesNotMatch(review.text,/Fake/)
  b.arm(review)
  assert.equal(b.voice('pay 75',review.turn).action,'clarify_amount')
  assert.equal(b.tap('single',review).action,'ignored')
 }
 assert.equal(b.calls(),0)
})
test('blocker | unsafe, ambiguous or contradictory spoken instructions never produce a review',t=>{
 const b=build(t)
 for(const input of [
  {...autoScan,paise:1000,words:'pay 20'},
  {...cafeScan,words:'pay 84'},
  ...['do not pay','pay 10 or 100','pay 10 to someone else','cancel','send money to another account','',null].map(words=>({...cafeScan,words}))
 ]){
  const r=b.review({kind:'qr',...input})
  assert.notEqual(r.action,'readback')
  assert.equal(b.tap('single',r).action,'ignored')
 }
 assert.equal(b.requests(),0)
 const armed=b.review(qr)
 b.arm(armed)
 b.voice('do not send this',armed.turn)
 assert.equal(b.tap('single',armed).action,'ignored')
 assert.equal(b.calls(),0)
})
test('blocker | a new, expired or disconnected scan cannot inherit the previous voice amount',t=>{
 const b=build(t)
 const a=b.review(startPayment('pay 85'))
 const next=b.review(startPayment('pay'))
 assert.equal(b.scan(autoScan,a.turn).action,'ignored')
 const prompt=b.scan(autoScan,next.turn)
 assert.equal(prompt.action,'clarify_amount')
 b.advance(30001)
 assert.equal(b.voice('85',prompt.turn).action,'expired')
 const offline=b.review(startPayment('pay 85'))
 assert.equal(b.scan({...autoScan,online:false},offline.turn).action,'offline')
 const other=b.review(startPayment('pay 85'))
 b.disconnect()
 assert.equal(b.scan(autoScan,other.turn).action,'cancelled')
 assert.equal(b.requests(),0)
})
test('blocker | voice cannot upgrade external or multiple codes to payment, even with matching amount',t=>{
 const b=build(t)
 for(const [input,expected] of [
  [{code:'upi://pay?pa=mock@bank&pn=Station+Caf%C3%A9&am=85'},'preview_upi'],
  [{code:'https://example.org'},'unsupported_qr'],
  [{code:qr.code,codes:[qr.code,cafeScan.code]},'unsupported_qr']
 ]){
  const start=b.review(startPayment('pay 85'))
  const result=b.scan({...input,online:true},start.turn)
  assert.equal(result.action,expected)
  assert.equal(b.voice('pay',start.turn).action,'ignored')
  assert.equal(b.tap('single',result).action,'ignored')
 }
 assert.equal(b.requests(),0)
})

test('blocker | voice amount before capture is bound to one fresh camera turn',t=>{
 const b=build(t)
 const scan=b.review(startPayment('send money'))
 const withAmount=b.voice('85',scan.turn)
 assert.equal(withAmount.action,'ask_scan')
 assert.notEqual(withAmount.turn,scan.turn)
 assert.equal(b.scan(autoScan,scan.turn).action,'ignored')
 const review=b.scan(autoScan,withAmount.turn)
 assert.match(review.text,/Ramesh Auto.*85/)
 b.arm(review)
 const paid=b.tap('single',review)
 assert.equal(paid.action,'paid')
 assert.match(paid.text,/Demo.*Ramesh Auto.*85/)
 assert.equal(b.calls(),1)
})
test('blocker | a contradictory command before capture clears the stale amount',t=>{
 const b=build(t)
 for(const words of ['pay 75','pay 75 or 85','do not pay 85']){
  const scan=b.review(startPayment('pay 85'))
  b.voice(words,scan.turn)
  assert.equal(b.scan(autoScan,scan.turn).action,'ignored')
 }
 assert.equal(b.requests(),0)
})
test('blocker | interrupted amount prompt or rescan disarms an outstanding review',t=>{
 const b=build(t)
 const prompt=b.review({...startPayment('pay'),...autoScan})
 assert.equal(b.tap('disconnect',prompt).action,'cancelled')
 assert.equal(b.voice('50',prompt.turn).action,'ignored')
 const next=b.review({...startPayment('pay'),...autoScan})
 assert.equal(b.voice('50',next.turn,{online:false}).action,'offline')
 assert.equal(b.requests(),0)
 const reviewed=b.review({...startPayment('pay 50'),...autoScan})
 b.arm(reviewed)
 assert.equal(b.scan({online:true,code:'https://example.org'},reviewed.turn).action,'cancelled')
 assert.equal(b.tap('single',reviewed).action,'ignored')
 assert.equal(b.calls(),0)
})
test('blocker | lost result speaks pending, never success, then reconciles the original reference',t=>{
 const b=build(t)
 const review=b.review({...startPayment('pay 85'),...cafeScan})
 b.arm(review)
 b.lose()
 const pending=b.tap('single',review)
 assert.equal(pending.action,'check_pending')
 assert.match(pending.text,/pending/i)
 assert.doesNotMatch(pending.text,/complete/i)
 assert.equal(b.voice('send money',review.turn).action,'check_pending')
 assert.equal(b.reconcile().action,'paid')
 assert.equal(b.calls(),1)
})
