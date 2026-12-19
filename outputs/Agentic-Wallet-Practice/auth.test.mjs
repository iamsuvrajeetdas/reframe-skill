import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {makeAuth} from './auth.mjs'
const origin='http://localhost:4173'
function setup(t){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 let now=1000000
 const auth=makeAuth({db,origin,clock:()=>now})
 const pending=()=>db.prepare('SELECT challenge FROM demo_passkey').get().challenge
 // A synthetic identifier exercises option generation only. No fabricated success assertions.
 const seed=()=>db.prepare("UPDATE demo_passkey SET origin=?,credential_id='dGVzdA'").run(origin)
 return {db,auth,pending,seed,tick:n=>now+=n}
}
test('registration requires local origin and user verification, consumes attempted response once',async t=>{
 const {db,auth,pending}=setup(t)
 assert.throws(()=>makeAuth({db,origin:'https://example.org'}))
 assert.equal(auth.enrolled(),false)
 await assert.rejects(auth.challenge('login'))
 const r=await auth.registration()
 assert.equal(r.rp.id,'localhost')
 assert.equal(r.authenticatorSelection.userVerification,'required')
 assert.equal(pending(),r.challenge)
 await assert.rejects(auth.register({}))
 assert.equal(pending(),null)
 assert.equal(auth.enrolled(),false)
})
test('single owner, purpose binding, one use, expiry and operator revocation',async t=>{
 const {auth,seed,pending,tick}=setup(t)
 seed()
 assert.equal(auth.enrolled(),true)
 await assert.rejects(auth.registration())
 await assert.rejects(auth.challenge(''))
 const a=await auth.challenge('review-1')
 assert.equal(a.userVerification,'required')
 assert.equal(a.allowCredentials[0].id,'dGVzdA')
 await assert.rejects(auth.verify({},'review-2'),/rejected/)
 assert.equal(pending(),null)
 await assert.rejects(auth.verify({},'review-1'))
 const b=await auth.challenge('login')
 assert.notEqual(b.challenge,a.challenge)
 tick(60000)
 await assert.rejects(auth.verify({id:'dGVzdA'},'login'),/rejected/)
 assert.equal(pending(),null)
 await auth.challenge('login')
 auth.revoke()
 assert.equal(auth.enrolled(),false)
 assert.equal(pending(),null)
 await assert.rejects(auth.verify({},'login'))
 assert.ok((await auth.registration()).challenge)
})
test('blocker | a slow device handoff can take 3 minutes only for wallet unlock',async t=>{
 const {auth,seed}=setup(t)
 seed()
 const unlock=await auth.challenge('unlock')
 assert.equal(unlock.timeout,180000)
 assert.equal(unlock.userVerification,'required')
 assert.deepEqual(unlock.hints,['client-device'])
 assert.equal((await auth.challenge('payment')).timeout,60000)
})
