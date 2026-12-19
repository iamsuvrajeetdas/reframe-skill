// Fictional local fixtures. Each failed case blocks a wallet release.
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeLedger} from './server.mjs'
import {makeLinkedAccount} from './linked-account.mjs'

function setup(t){
 const path=mkdtempSync(join(tmpdir(),'demo-linked-')),file=join(path,'test.sqlite')
 const wallet=randomUUID(),other=randomUUID()
 let now=100000000,calls=0,mode='ok'
 const clock=()=>now
 const ledger=makeLedger(file,clock)
 let db,accounts
 const credit=payload=>{
  calls++
  if(mode==='fake')return {ok:true,status:'paid',state:{loads:[payload]}}
  if(mode==='down')throw Error('simulated failure')
  const result=ledger.request('fund',payload)
  if(mode==='lost')throw Error('lost reply')
  return result
 }
 const restart=()=>{db?.close();db=new DatabaseSync(file);accounts=makeLinkedAccount({db,clock,credit})}
 restart()
 t.after(()=>{db.close();ledger.close();rmSync(path,{force:true,recursive:true})})
 const prepare=(kind,amount=0,id=randomUUID())=>accounts.prepare({wallet,id,kind,amount})
 const approve=(...args)=>accounts.approve(...args)
 const link=()=>{const a=approve(prepare('link'));assert.equal(a.status,'linked');return a.account}
 return {wallet,other,prepare,approve,link,get provider(){return accounts},restart,
 state:()=>ledger.request('state',{wallet}).state,calls:()=>calls,mode:m=>mode=m,tick:n=>now+=n}
}

test('blocker | link approval is owner-bound, single use, test-only and masked',t=>{
 const b=setup(t)
 const state=b.provider.state(b.wallet)
 assert.equal(state.linked,false)
 assert.equal(state.masked,'•••• 4242')
 assert.equal(b.prepare('fund',100),null)
 const ticket=b.prepare('link')
 assert.ok(Object.isFrozen(ticket))
 assert.equal(b.approve({...ticket,wallet:b.other}).ok,false)
 const account=b.link()
 assert.equal(account.linked,true)
 assert.equal(b.approve(ticket).ok,false)
 assert.equal(b.provider.state(b.other).linked,false)
 assert.equal(b.calls(),0)
})
test('blocker | stale, expired and altered approvals never trigger a credit',t=>{
 const b=setup(t)
 b.link()
 const stale=b.prepare('fund',100)
 const newer=b.prepare('fund',200)
 assert.equal(b.approve(stale).ok,false)
 for(const patch of [{amount:300},{wallet:b.other},{nonce:randomUUID()},{kind:'unlink'},{binding:randomUUID()}])
  assert.equal(b.approve({...newer,...patch}).ok,false)
 b.tick(30001)
 assert.equal(b.approve(newer).ok,false)
 assert.equal(b.calls(),0)
 assert.equal(b.state().balance,50000)
})
test('blocker | top-up conserves test credits once across restart, duplicate authorisation and status polls',t=>{
 const b=setup(t)
 b.link()
 const order=b.prepare('fund',7250)
 assert.equal(b.approve(order).status,'paid')
 b.restart()
 assert.equal(b.provider.status(b.wallet,order.id).status,'paid')
 assert.equal(b.provider.status(b.other,order.id).status,'unknown')
 assert.equal(b.prepare('fund',7250,order.id),null)
 b.approve(order)
 assert.equal(b.calls(),1)
 assert.deepEqual([b.state().balance,b.state().bank,b.state().loads.length],[57250,42750,1])
})
test('blocker | unlink revokes active consent, relinking rotates binding and never credits an old review',t=>{
 const b=setup(t)
 const initial=b.link(),old=b.prepare('fund',222)
 assert.equal(b.approve(b.prepare('unlink')).status,'unlinked')
 assert.equal(b.prepare('fund',222),null)
 assert.notEqual(b.link().binding,initial.binding)
 assert.equal(b.approve(old).ok,false)
 assert.equal(b.calls(),0)
})
test('blocker | pending issuer response blocks a second top-up and resolves once under the same ID',t=>{
 const b=setup(t)
 b.link()
 const order=b.prepare('fund',999)
 assert.equal(b.approve(order,{defer:true}).status,'pending')
 assert.equal(b.calls(),0)
 assert.equal(b.state().balance,50000)
 assert.equal(b.prepare('fund',999),null)
 b.restart()
 assert.equal(b.provider.state(b.wallet).pending.id,order.id)
 b.tick(5000)
 assert.equal(b.provider.status(b.wallet,order.id).status,'paid')
 assert.equal(b.provider.status(b.wallet,order.id).status,'paid')
 assert.equal(b.calls(),1)
})
test('blocker | failed and forged callback results cannot claim a confirmed load or dispatch twice',t=>{
 for(const mode of ['fake','down','lost']){
  const b=setup(t)
  b.link()
  b.mode(mode)
  const order=b.prepare('fund',1000)
  b.approve(order)
  b.restart()
  const status=b.provider.status(b.wallet,order.id).status
  if(mode==='lost')assert.equal(status,'paid')
  else assert.notEqual(status,'paid')
  assert.equal(b.calls(),1)
 }
})
test('blocker | reject private inputs, excess funding, invalid amounts and expired links',t=>{
 const b=setup(t)
 const link=b.link()
 for(const amount of [0,1.1,'10',null,50001,-1])assert.equal(b.prepare('fund',amount),null)
 assert.equal(b.provider.prepare({wallet:b.wallet,id:randomUUID(),kind:'fund',amount:10,pin:'fake'}),null)
 b.tick(link.expires)
 assert.equal(b.provider.state(b.wallet).linked,false)
 assert.equal(b.prepare('fund',500),null)
 assert.equal(b.calls(),0)
})

test('blocker | duplicate approved load ticket returns the existing result without new issuer work',t=>{
 const b=setup(t)
 b.link()
 const t1=b.prepare('fund',1200)
 const submitted=b.approve(t1)
 assert.equal(submitted.status,'paid')
 assert.equal(b.approve(t1).status,'paid')
 assert.equal(b.approve({...t1,amount:2400}).status,'declined')
 assert.equal(b.calls(),1)
 assert.equal(b.state().balance,51200)
})
test('blocker | expired deferred top-up and wrong owner checks cannot release wallet credit',t=>{
 const b=setup(t)
 b.link()
 const request=b.prepare('fund',2500)
 assert.equal(b.approve(request,{defer:true}).status,'pending')
 b.tick(5000)
 assert.equal(b.provider.status(b.other,request.id).status,'unknown')
 assert.equal(b.approve(request).status,'pending')
 b.tick(25000)
 assert.equal(b.provider.status(b.wallet,request.id).status,'declined')
 assert.equal(b.provider.state(b.wallet).pending,null)
 assert.equal(b.state().balance,50000)
 assert.equal(b.calls(),0)
})
test('blocker | ledger declines insufficient funds and leaves a stable terminal result',t=>{
 const b=setup(t)
 b.link()
 assert.equal(b.approve(b.prepare('fund',50000)).status,'paid')
 const over=b.prepare('fund',1)
 assert.equal(b.approve(over).status,'declined')
 b.restart()
 assert.equal(b.provider.status(b.wallet,over.id).status,'declined')
 assert.equal(b.provider.state(b.wallet).pending,null)
 assert.equal(b.state().bank,0)
 assert.equal(b.state().balance,100000)
 assert.equal(b.calls(),2)
})
test('blocker | concurrent status during callback observes a durable pending record on a second connection',t=>{
 const dir=mkdtempSync(join(tmpdir(),'issuer-race-')),file=join(dir,'test.sqlite')
 const ledger=makeLedger(file),a=new DatabaseSync(file),b=new DatabaseSync(file)
 t.after(()=>{a.close();b.close();ledger.close();rmSync(dir,{recursive:true,force:true})})
 const wallet=randomUUID()
 let calls=0,observed
 const other=makeLinkedAccount({db:b,credit:()=>{calls++;throw Error('second callback')}})
 const first=makeLinkedAccount({db:a,credit:payload=>{
   calls++
   observed=other.status(wallet,payload.id).status
   return ledger.request('fund',payload)
 }})
 first.approve(first.prepare({wallet,id:randomUUID(),kind:'link',amount:0}))
 const r=first.prepare({wallet,id:randomUUID(),kind:'fund',amount:1450})
 assert.equal(first.approve(r).status,'paid')
 assert.equal(observed,'pending')
 assert.equal(other.status(wallet,r.id).status,'paid')
 assert.equal(calls,1)
})
test('blocker | loss before top-up submission safely releases the original reservation at expiry',t=>{
 const b=setup(t)
 b.link()
 const load=b.prepare('fund',7345)
 b.tick(29999)
 assert.equal(b.provider.status(b.wallet,load.id).status,'unknown')
 b.tick(1)
 b.restart()
 assert.equal(b.provider.status(b.wallet,load.id).status,'declined')
 assert.equal(b.approve(load).ok,false)
 assert.equal(b.provider.status(b.other,load.id).status,'unknown')
 assert.equal(b.calls(),0)
 assert.equal(b.state().balance,50000)
 assert.ok(b.prepare('fund',7345))
})
