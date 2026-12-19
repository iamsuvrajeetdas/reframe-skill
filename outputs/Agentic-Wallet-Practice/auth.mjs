// Single-owner, loopback-only demo. Caller protects first enrollment and manages sessions.
// The operator invokes revoke locally and invalidates outstanding sessions separately.
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse
} from '@simplewebauthn/server'

const ttl = 60000
const challengeTTL = purpose => purpose==='unlock' ? 180000 : ttl
function requireThat(ok) { if (!ok) throw Error('Passkey request rejected') }

export function makeAuth({db,origin,clock=Date.now}) {
  const url = new URL(origin)
  const rpID = url.hostname
  requireThat(url.origin === origin && ['http:', 'https:'].includes(url.protocol) &&
    ['localhost','127.0.0.1','[::1]'].includes(rpID))
  db.exec(`CREATE TABLE IF NOT EXISTS demo_passkey(
    slot INTEGER PRIMARY KEY CHECK(slot=1), epoch INTEGER NOT NULL DEFAULT 0,
    origin TEXT, credential_id TEXT, public_key BLOB, counter INTEGER,
    pending TEXT, purpose TEXT, challenge TEXT, issued INTEGER
  );
  INSERT OR IGNORE INTO demo_passkey(slot) VALUES(1);`)
  const owner = db.prepare('SELECT epoch,credential_id,origin FROM demo_passkey WHERE slot=1')
  const enrolled = () => owner.get().credential_id != null
  const validPurpose = p => requireThat(typeof p==='string' && p.trim().length>0 && p.length<=4096 && !p.includes('\0'))
  function issue(snapshot,kind,purpose,options) {
    const result = db.prepare(`UPDATE demo_passkey SET epoch=epoch+1,
      pending=?, purpose=?, challenge=?, issued=?, origin=? WHERE slot=1 AND epoch=?`)
      .run(kind,purpose,options.challenge,clock(),origin,snapshot.epoch)
    requireThat(result.changes===1)
    return options
  }
  function consume(kind,purpose) {
    // Synchronous compare-and-swap, also across processes. Burn on every attempt.
    const row = db.prepare('SELECT * FROM demo_passkey WHERE slot=1').get()
    requireThat(row.challenge)
    const change = db.prepare(`UPDATE demo_passkey SET epoch=epoch+1,
      pending=NULL, purpose=NULL, challenge=NULL, issued=NULL WHERE slot=1 AND epoch=?`).run(row.epoch)
    const age=clock()-row.issued
    requireThat(change.changes===1 && row.origin===origin && row.pending===kind &&
      row.purpose===purpose && age>=0 && age<challengeTTL(purpose))
    return row
  }
  async function registration() {
    const snapshot = owner.get()
    requireThat(snapshot.credential_id==null)
    const options=await generateRegistrationOptions({
      rpName:'Agentic Wallet demo',rpID,userName:'Local demo owner',timeout:ttl,
      attestationType:'none',authenticatorSelection:{userVerification:'required',residentKey:'preferred'}
    })
    return issue(snapshot,'register','',options)
  }
  async function register(response) {
    const row=consume('register','')
    requireThat(row.credential_id==null)
    const check=await verifyRegistrationResponse({
      response,expectedChallenge:row.challenge,expectedOrigin:origin,expectedRPID:rpID,
      requireUserVerification:true
    })
    requireThat(check.verified && check.registrationInfo?.userVerified)
    const {id,publicKey,counter}=check.registrationInfo.credential
    const changed=db.prepare(`UPDATE demo_passkey SET epoch=epoch+1, credential_id=?, public_key=?, counter=?
      WHERE slot=1 AND epoch=? AND credential_id IS NULL`).run(id,publicKey,counter,row.epoch+1)
    requireThat(changed.changes===1)
    return true
  }
  async function challenge(purpose) {
    validPurpose(purpose)
    const snapshot=owner.get()
    requireThat(snapshot.credential_id && snapshot.origin===origin)
    const options=await generateAuthenticationOptions({rpID,timeout:challengeTTL(purpose),userVerification:'required',
      allowCredentials:[{id:snapshot.credential_id}]})
    if(purpose==='unlock')options.hints=['client-device']
    return issue(snapshot,'verify',purpose,options)
  }
  async function verify(response,purpose) {
    const row=consume('verify',purpose)
    validPurpose(purpose)
    requireThat(row.credential_id && response?.id===row.credential_id)
    const check=await verifyAuthenticationResponse({
      response,expectedChallenge:row.challenge,expectedOrigin:origin,expectedRPID:rpID,
      requireUserVerification:true,
      credential:{id:row.credential_id,publicKey:row.public_key,counter:row.counter}
    })
    requireThat(check.verified && check.authenticationInfo?.userVerified)
    const changed=db.prepare(`UPDATE demo_passkey SET epoch=epoch+1,counter=?
      WHERE slot=1 AND epoch=? AND credential_id=?`).run(check.authenticationInfo.newCounter,row.epoch+1,row.credential_id)
    requireThat(changed.changes===1)
    return true
  }
  function revoke(){
    db.prepare(`UPDATE demo_passkey SET epoch=epoch+1, origin=NULL, credential_id=NULL, public_key=NULL,
      counter=NULL, pending=NULL, purpose=NULL, challenge=NULL, issued=NULL WHERE slot=1`).run()
  }
  return {registration,register,challenge,verify,enrolled,revoke}
}
