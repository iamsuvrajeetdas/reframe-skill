import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {makeAudit} from './audit.mjs'

function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  return {db,...makeAudit(db)}
}
test('audit stores only allowlisted event names and daily counts',t=>{
  const {db,record,summary}=setup(t)
  const events=['login','rejected','paid','declined','pending','recovered','locked','funded','approved','verified','enrolled']
  assert.deepEqual(Object.keys(summary().today),events)
  for(const name of events)assert.equal(record(name),true)
  for(const other of [undefined,null,{},['login'],{event:'paid'},'unknown','paid extra','Paid'])assert.equal(record(other),false)
  assert.equal(record('paid'),true)
  const {today,totals}=makeAudit(db).summary()
  assert.equal(today.paid,2)
  assert.deepEqual(today,totals)
  assert.equal(Object.values(today).reduce((a,b)=>a+b,0),12)
  const rows=db.prepare('SELECT * FROM audit_daily').all()
  assert.equal(rows.length,11)
  assert.deepEqual(Object.keys(rows[0]),['day','event','count'])
})
test('audit switches days at IST midnight without losing previous totals',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-19T18:29:59Z')})
  const {record,summary}=setup(t)
  record('pending')
  assert.equal(summary().day,'2026-12-19')
  t.mock.timers.tick(1000)
  record('recovered')
  const s=summary()
  assert.equal(s.day,'2026-12-20')
  assert.equal(s.today.pending,0)
  assert.equal(s.totals.pending,1)
  assert.equal(s.today.recovered,1)
  assert.equal(s.totals.recovered,1)
})
