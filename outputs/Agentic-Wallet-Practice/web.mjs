import {nativeReader} from './product-vision.mjs'
import {circleDemo} from './circle.mjs'
import {allowAuto,revokeAuto,autoState,delayMs,durationMs} from './autopay.mjs'
import {bankCheck,mayUseBank} from './local-bank.mjs'
import {makeLinkedAccount} from './linked-account.mjs'
import {recentDebit,repeatAccepted} from './recent-payment.mjs'
import {walletHealth} from './monitoring.mjs'
import {readPostingPair} from './postings.mjs'
import {lookupInvoice} from './invoice.mjs'
// One local owner per test database. HTTP is restricted to this computer.
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {makeLedger} from './server.mjs'
import {makeAuth} from './auth.mjs'
import {makeAudit} from './audit.mjs'
import {createBankPort} from './bank-port.mjs'
import {resolveMerchant,isDemoFixedAmount} from './public/merchant.js'
import {Issue} from './vision.mjs'

const mime={'.js':'application/javascript','.svg':'image/svg+xml','.html':'text/html','.css':'text/css'}
const age=600000
const bad=()=>{throw Error('Unable to verify')}
const check=condition=>{if(!condition)bad()}
const allowed=new Set(['prepare','propose','ask','status','state','forget'])
export function startWeb({file='bpay-local.sqlite',port=4287,clock=Date.now,reader=null}={}){
 const ledger=makeLedger(file,clock,undefined,{localBank:true})
 const db=new DatabaseSync(file)
 db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS owner(slot INTEGER PRIMARY KEY CHECK(slot=1), wallet TEXT UNIQUE)')
 const key=()=>db.prepare('SELECT wallet FROM owner WHERE slot=1').get()?.wallet
 const circle=circleDemo(db,clock)
 const audit=makeAudit(db)
 const bank=createBankPort()
 const accounts=makeLinkedAccount({db,clock,credit:payload=>ledger.request('fund',payload)})
 const bankOps=new Set(['fund','link','unlink'])
 const publicAccount=wallet=>{
  const {linked,bank,masked,expires,pending}=accounts.state(wallet)
  const record=bankCheck(db,wallet)
  const canLoad=linked&&mayUseBank(db,{wallet,kind:'fund',amount:0})
  return {linked,bank,masked,expires,pending,testOnly:true,canLoad,bankAvailable:record?.available??null}
 }
 let auth,origin,session,review,grant,attempts=0,windowStart=0
 function clear(){
  if(session){circle.revoke(session);revokeAuto(db,session.wallet,session.autoKey)}
  session=null;review=null;grant=null
 }
 const server=createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' https://api.open-meteo.com/v1/forecast; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; media-src 'self' blob:")
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=()')
  function send(code,obj){
   if(session&&obj?.state?.receipts)obj.allowance=autoState(db,session.wallet,session.autoKey,clock())
   res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
  const error=(code,msg)=>send(code,{error:msg,ok:false})
  function cookie(value,seconds){
   res.setHeader('Set-Cookie','bp'+server.address().port+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds)
  }
  function signIn(){
   clear()
   session={autoKey:randomUUID(),cookie:randomUUID(),tag:randomUUID(),expires:clock()+age,wallet:key()}
   cookie(session.cookie,age/1000)
   return send(200,{ok:true,expires:session.expires})
  }
  try{
   if(req.headers.host!==new URL(origin).host)return error(403,'Use the local wallet URL')
   const path=new URL(req.url,origin).pathname
   if(req.method==='GET'){
    const filename=path==='/'?'index.html':path.slice(1)
    if(!/^[a-zA-Z0-9_-]+\.(html|js|svg|css)$/.test(filename))return error(404,'Missing asset')
    const location=filename==='passkeys.js'?'./node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js':'./public/'+filename
    const body=await readFile(new URL(location,import.meta.url))
    res.writeHead(200,{'Content-Type':mime[extname(filename)]});return res.end(body)
   }
   if(req.method!=='POST'||req.headers.origin!==origin||!/^application\/json(;|$)/i.test(req.headers['content-type']||''))return error(403,'Same-origin JSON only')
   const valid=()=>session&&auth.enrolled()&&clock()<session.expires&&(req.headers.cookie||'').split(/; */).includes('bp'+server.address().port+'='+session.cookie)
   const maxBody=path==='/api/product-photo'&&valid()&&!session.localQR?800064:65536
   let text=''
   req.setEncoding('utf8')
   for await(const chunk of req){text+=chunk;if(text.length>maxBody)return error(413,'Request too large')}
   const data=JSON.parse(text)
   if(path==='/auth/state')return send(200,{enrolled:auth.enrolled(),lockedOut:!!key()&&!auth.enrolled(),expires:valid()?session.expires:0,localQR:valid()?session.localQR===true:false})
   if(path==='/auth/lock'){
    if(valid()){clear();audit.record('locked')}
    cookie('',0);return send(200,{ok:true})
   }
   if(path.startsWith('/auth/')){
    if(clock()-windowStart>=60000){attempts=0;windowStart=clock()}
    if(++attempts>48)return error(429,'Please wait one minute')
   }
   if(path==='/auth/new'){check(!key());return send(200,await auth.registration())}
   if(path==='/auth/enroll'){
    check(!key()&&await auth.register(data))
    db.prepare('INSERT INTO owner VALUES (1,?)').run(randomUUID())
    audit.record('enrolled')
    return signIn()
   }
   if(path==='/auth/login')return send(200,await auth.challenge('unlock'))
   if(path==='/auth/unlock'){
    check(await auth.verify(data,'unlock')&&key())
    audit.record('login');return signIn()
   }
   if(!valid())return error(401,'Unlock wallet')
   // QR-only transport is a session restriction. Replacing the session
   // invalidates all reviews and WebAuthn callbacks still in flight.
   if(path==='/api/local-mode'){
    check(Object.keys(data).length===1&&typeof data.enabled==='boolean')
    if(data.enabled)check(!accounts.state(session.wallet).pending&&!circle.state(session).linked)
    session={...session,localQR:data.enabled,tag:randomUUID(),offer:null,verifying:null}
    review=null;grant=null
    return send(200,{ok:true,localQR:session.localQR})
   }
   if(session.localQR){
    const safe=['/api/status','/api/state','/api/health','/auth/autopay','/api/autopay-enable','/api/autopay-revoke','/api/autopay-cancel','/api/auto-confirm','/api/prepare','/api/confirm','/auth/approve']
    if(!safe.includes(path)||(['/auth/approve','/api/prepare'].includes(path)&&
      (data.invoice!==undefined||!resolveMerchant(data.merchant))))
     return error(403,'Local QR mode allows demo merchants only')
   }
   const current=session
   const wallet=current.wallet
   if(path==='/api/circle-state')return send(200,circle.state(current))
   if(path==='/auth/circle'){
    check(!circle.state(current).linked&&!accounts.state(wallet).pending)
    grant=null;review=null;current.offer=null;current.verifying=null
    const purpose=JSON.stringify(['circle-test-only',current.tag,wallet,'INR',20000,300000,randomUUID()])
    current.circleApproval=purpose
    const options=await auth.challenge(purpose)
    check(valid()&&current===session&&current.circleApproval===purpose)
    return send(200,{options})
   }
   if(path==='/api/circle-link'){
    const purpose=current.circleApproval
    check(purpose&&data.assertion&&Object.keys(data).length===1)
    check(await auth.verify(data.assertion,purpose))
    check(valid()&&current===session&&current.circleApproval===purpose)
    current.circleApproval=null;grant=null;review=null
    revokeAuto(db,wallet,current.autoKey)
    return send(200,circle.link(current))
   }
   if(path==='/api/circle-revoke'){
    current.circleApproval=null
    return send(200,circle.revoke(current))
   }
   if(path==='/api/circle-prepare')return send(200,circle.prepare(current,data))
   if(path==='/api/circle-pay'){
    check(typeof data.id==='string'&&Object.keys(data).length===1)
    return send(200,circle.pay(current,data.id))
   }
   if(!['/api/health','/api/status','/api/state','/api/account','/api/ask'].includes(path)&&circle.state(current).linked)
    return error(403,'Disconnect the Circle demo before using wallet credits')
   if(path==='/api/product-photo'){
    check(Object.keys(data).length===1&&typeof data.data==='string'&&data.data.length<=800000)
    if(!reader)return send(200,{kind:'unavailable'})
    const now=clock()
    if(!current.photos||now-current.photos.since>=60000)current.photos={since:now,count:0}
    if(++current.photos.count>10)return error(429,'Photo limit reached')
    const result=await reader.identify(data.data)
    check(valid()&&current===session)
    return send(200,result)
   }
   if(path==='/auth/autopay'){
    review=null;grant=null;current.offer=null
    const {merchant,limit}=data
    const payee=resolveMerchant(merchant)?.name,now=clock()
    check(Object.keys(data).length===2&&payee&&Number.isSafeInteger(limit)&&limit>0&&limit<=20000)
    check(!accounts.state(wallet).pending&&!autoState(db,wallet,current.autoKey,now))
    const deadline=Math.min(current.expires,now+durationMs,
     (Math.floor((now+19800000)/86400000)+1)*86400000-19800000)
    check(deadline>now+delayMs)
    const expires=Math.min(now+30000,deadline)
    const purpose=JSON.stringify(['demo-autopay-v1',current.tag,wallet,merchant,payee,limit,'INR',deadline,expires])
    const options=await auth.challenge(purpose)
    check(valid()&&current===session)
    current.offer={merchant,payee,limit,deadline,expires,purpose}
    return send(200,{options,merchant,payee,limit,deadline,expires})
   }
   if(path==='/api/autopay-enable'){
    const offer=current.offer
    current.offer=null
    check(offer&&Object.keys(data).length===1&&data.assertion&&clock()<offer.expires)
    current.verifying=offer
    check(await auth.verify(data.assertion,offer.purpose))
    check(valid()&&current===session&&current.verifying===offer&&clock()<offer.expires)
    current.verifying=null
    check(resolveMerchant(offer.merchant)?.name===offer.payee&&!accounts.state(wallet).pending)
    const allowance=allowAuto(db,{wallet,session:current.autoKey,merchant:offer.merchant,limit:offer.limit,
     now:clock(),deadline:offer.deadline})
    audit.record('approved')
    return send(200,{ok:true,allowance})
   }
   if(path==='/api/autopay-revoke'){
    check(Object.keys(data).length===0)
    current.offer=null;current.verifying=null;review=null;grant=null
    revokeAuto(db,wallet,current.autoKey)
    return send(200,{ok:true,allowance:null})
   }
   if(path==='/api/autopay-cancel'){
    check(Object.keys(data).length===1&&typeof data.id==='string')
    if(review?.id===data.id){
     db.prepare('DELETE FROM auto_reviews WHERE wallet=? AND id=?').run(wallet,data.id)
     review=null;grant=null
    }
    return send(200,{ok:true})
   }
   if(path==='/api/auto-confirm'){
    const order=review
    check(Object.keys(data).length===1&&typeof data.id==='string')
    // Reads of old IDs cannot create fresh debits or cancel a different review.
    if(!order||order.id!==data.id||!order.automatic||!order.payee||order.repeatOf){
     const found=ledger.request('status',{wallet,id:data.id})
     if(found.status==='paid')found.pair=readPostingPair(db,wallet,data.id)
     else if(found.status!=='unknown')found.ok=false
     return send(200,found)
    }
    review=null;grant=null
    const eligible=clock()<order.expires&&resolveMerchant(order.merchant)?.name===order.payee&&
      !accounts.state(wallet).pending
    const outcome=eligible?
      ledger.request('auto-confirm',{...order,wallet,autoSession:current.autoKey}):
      {...ledger.request('state',{wallet}),ok:false,status:'declined',error:'Authorization no longer valid.'}
    if(outcome.status==='paid'){
     outcome.pair=readPostingPair(db,wallet,order.id)
     audit.record('paid')
    }else audit.record('declined')
    return send(200,outcome)
   }
   if(path==='/api/health'){
    const health=walletHealth(db,wallet,clock())
    return send(200,{audit:audit.summary(),health,reconciled:health.reconciled,bank:bank.readiness(),paused:health.paused})
   }
   if(path==='/api/account')return send(200,publicAccount(wallet))
   if(path==='/auth/approve'){
    current.offer=null;current.verifying=null;grant=null
    let order
    if(bankOps.has(data.merchant)){
     review=null
     check(Object.keys(data).every(k=>['id','amount','merchant'].includes(k)))
     const prepared=accounts.prepare({wallet,id:data.id,kind:data.merchant,amount:data.amount})
     check(prepared)
     order={id:prepared.id,merchant:prepared.kind,amount:prepared.amount,expires:prepared.expires,bankTicket:prepared}
    }else{
     check(review&&data.id===review.id&&data.merchant===review.merchant&&data.amount===review.amount&&review.amount<=20000)
     order=review
    }
    check(order.expires>clock()&&repeatAccepted(order,data))
    if(order.payee)check(resolveMerchant(order.merchant)?.name===order.payee)
    const purpose=JSON.stringify([current.tag,wallet,order.id,order.merchant,order.amount,'INR',order.sku,order.quote,order.expires,order.payee,order.invoice,order.repeatOf,order.bankTicket])
    const options=await auth.challenge(purpose)
    check(valid()&&session===current)
    grant={order,purpose}
    return send(200,{options,expires:order.expires})
   }
   if(['/api/confirm','/api/link','/api/unlink','/api/fund'].includes(path)){
    const funding=path==='/api/fund'
    const ticket=grant
    grant=null
    const decline=()=>{audit.record('declined');return send(200,{...ledger.request('state',{wallet}),status:'declined',ok:false,error:'Approval expired or not verified. Review again.'})}
    if(!ticket||data.id!==ticket.order.id||Object.keys(data).some(k=>k!=='id'&&k!=='assertion'))return decline()
    if(path!=='/api/'+(ticket.order.bankTicket?ticket.order.merchant:'confirm'))return decline()
    const {order,purpose}=ticket
    try{check(await auth.verify(data.assertion,purpose))}catch{audit.record('rejected');return decline()}
    if(!valid()||session!==current)return error(401,'Unlock wallet')
    if(clock()>=order.expires||(!order.bankTicket&&order!==review))return decline()
    if(order.payee&&resolveMerchant(order.merchant)?.name!==order.payee)return decline()
    audit.record('verified')
    review=null
    const before=ledger.request('state',{wallet}).state.version
    let outcome
    if(order.bankTicket){
     const result=accounts.approve(order.bankTicket)
     if(!funding)return send(200,{ok:result.ok,status:result.status,...publicAccount(wallet)})
     const status=ledger.request('status',{wallet,id:order.id})
     outcome={...status,status:result.status,ok:result.ok}
     if(result.status==='declined')outcome.error='Top-up declined. Check the test account and available balance.'
    }else outcome=ledger.request('confirm',{...order,wallet,approved:true})
    if(outcome.state.version>before)audit.record(funding?'funded':'paid')
    if(!outcome.ok)audit.record('declined')
    if(outcome.status==='paid')outcome.pair=readPostingPair(db,wallet,order.id)
    return send(200,outcome)
   }
   if(!path.startsWith('/api/')||!allowed.has(path.slice(5)))return error(404,'Unavailable in local demo')
   const op=path.slice(5)
   if(['prepare','propose','forget'].includes(op)){review=null;grant=null}
   let invoice,recipient
   if(op==='prepare'){
    if(data.invoice!==undefined){
     invoice=lookupInvoice(db,data.invoice,clock())
     check(invoice&&data.amount===undefined&&data.merchant===undefined)
     data.merchant=invoice.merchant
     data.amount=invoice.amount
    }
    recipient=resolveMerchant(data.merchant)
    check(recipient)
    if(data.fixed===true&&!invoice)check(isDemoFixedAmount(recipient.id,data.amount))
   }
   // A funding status read may only reconcile the original approved operation.
   const load=op==='status'&&!current.localQR?accounts.status(wallet,data.id):null
   const autoSession=op==='prepare'&&data.manual!==true?current.autoKey:undefined
   const out=ledger.request(op,{...data,wallet,autoSession})
   if(load&&['declined','pending'].includes(load.status)&&out.status!=='paid'){
    out.ok=false;out.status=load.status
   }
   if(op==='prepare'&&out.ok&&out.token){
    const {id,merchant,amount}=data
    review={id,merchant,amount,automatic:!!out.auto,payee:recipient.name,invoice:data.invoice,token:out.token,expires:Math.min(clock()+30000,invoice?.expires??Infinity)}
    const last=db.prepare('SELECT id,merchant,amount,at FROM events WHERE wallet=? AND merchant=? AND amount=? AND at IS NOT NULL ORDER BY at DESC,rowid DESC LIMIT 1').all(wallet,merchant,amount)
    const repeat=recentDebit(last,review,clock())
    if(repeat){review.repeatOf=repeat.id;out.recent=repeat;delete out.auto}
    out.recipient={...recipient,amount,expires:review.expires}
    delete out.token;out.prepared=true
   }
   if(op==='propose'&&out.review){
    review=structuredClone(out.review)
    delete out.review.token
   }
   if(op==='status'&&out.status==='paid')out.pair=readPostingPair(db,wallet,data.id)
   if(op==='status')audit.record(out.status==='paid'?'recovered':'pending')
   return send(200,out)
  }catch(e){
   if(e.code==='ENOENT')return error(404,'Missing asset')
   if(e instanceof Issue)return error(e.status,e.code)
   audit.record('rejected');return error(400,'Verification failed. Start again.')
  }
 })
 server.on('close',()=>{reader?.close?.();clear();db.close();ledger.close()})
 return server.listen(port,'127.0.0.1',()=>{
  origin='http://localhost:'+server.address().port
  auth=makeAuth({db,origin,clock})
  console.log('Local Agentic Wallet · fictional credits only · '+origin)
 })
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 process.umask(0o077)
 startWeb({reader:nativeReader(),port:Number(process.env.PORT||4287),file:process.env.DB_PATH||'bpay-local.sqlite'})
}
