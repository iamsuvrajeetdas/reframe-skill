import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
async function setup(t){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec('CREATE TABLE operator_pause(id INTEGER,paused INTEGER); INSERT INTO operator_pause VALUES(1,0)')
 let time=1800000000000
 const {circleDemo}=await import('./circle.mjs')
 const c=circleDemo(db,()=>time)
 const s={wallet:'owner',tag:'device',expires:time+600000}
 return {c,s,db,tick:n=>time+=n}
}
const bill={merchant:'cafe',amount:8500,fixed:true}
test('blocker | no delegation, personal or changed QR cannot pay',async t=>{
 const {c,s}=await setup(t)
 assert.throws(()=>c.prepare(s,bill))
 c.link(s)
 for(const wrong of [{...bill,merchant:'upi'},{...bill,amount:8501},{...bill,amount:-1},{...bill,verified:true}])assert.throws(()=>c.prepare(s,wrong))
 assert.equal(c.state(s).balance,50000)
})
test('blocker | issuer debit once and matching merchant credit',async t=>{
 const {c,s,db}=await setup(t);c.link(s)
 const q=c.prepare(s,bill)
 assert.equal(c.pay(s,q.id).balance,41500)
 assert.equal(c.pay(s,q.id).balance,41500)
 assert.equal(c.state(s).remaining,11500)
 assert.equal(db.prepare('select sum(amount) v from circle_transfers').get().v,8500)
 assert.throws(()=>c.prepare(s,bill))
 assert.throws(()=>c.prepare(s,{merchant:'auto-01',amount:12000,fixed:false}))
})
test('blocker | revoke, expiry and wrong device fail closed',async t=>{
 const {c,s,tick}=await setup(t);c.link(s)
 const q=c.prepare(s,bill)
 assert.throws(()=>c.pay({...s,tag:'other'},q.id))
 c.revoke(s);assert.throws(()=>c.pay(s,q.id))
 c.link(s);const next=c.prepare(s,bill);tick(300001)
 assert.throws(()=>c.pay(s,next.id))
 assert.equal(c.state(s).balance,50000)
})
test('blocker | stopped issuer rejects an open review',async t=>{
 const {c,s,db}=await setup(t);c.link(s)
 const q=c.prepare(s,bill);db.exec('update operator_pause set paused=1')
 assert.throws(()=>c.pay(s,q.id))
 assert.equal(c.state(s).balance,50000)
})
