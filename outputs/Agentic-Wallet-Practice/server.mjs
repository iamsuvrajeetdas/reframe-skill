import {setupAuto,offerAuto,canDebitAuto,debitAuto} from './autopay.mjs'
import {installBank,hasBank,bankCheck,openAccount,debitBank} from './local-bank.mjs'
import {setupPostings,postTransfer,readPostingPair,reconcileWallet} from './postings.mjs'
import {setupInvoices,lookupInvoice,consumeInvoice} from './invoice.mjs'
import {resolveMerchant} from './public/merchant.js'
import {makeMemory} from './memory.mjs'
import {makeShop,products} from './shop.mjs'
import {Issue,guard} from './vision.mjs'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

// Simulation only. The wallet UUID identifies a test session, not a bank customer.
const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x)
export function makeLedger(path = ':memory:', clock = Date.now,provider,{localBank=false}={}) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS operator_pause(id INTEGER PRIMARY KEY CHECK(id=1), paused INTEGER NOT NULL CHECK(paused IN (0,1)));
    INSERT OR IGNORE INTO operator_pause VALUES(1,0);
    CREATE TABLE IF NOT EXISTS sessions(wallet TEXT PRIMARY KEY, balance INTEGER NOT NULL CHECK(balance >= 0), bank INTEGER NOT NULL CHECK(bank >= 0), version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(wallet TEXT, id TEXT, merchant TEXT, amount INTEGER, at INTEGER, token TEXT, expires INTEGER, PRIMARY KEY(wallet,id));
    CREATE INDEX IF NOT EXISTS history ON events(wallet,at);`)
  setupInvoices(db)
  setupAuto(db)
  const run = (sql,...args) => db.prepare(sql).run(...args)
  const get = (sql,...args) => db.prepare(sql).get(...args)
  const memory=makeMemory(db,clock)
  const shop=makeShop(db,clock,provider)
  try{setupPostings(db);if(localBank)installBank(db)}catch(error){db.close();throw error}
  function request(op, input) {
    const automatic=op==='auto-confirm'
    if(automatic)op='confirm'
    const {wallet:w,id,merchant:m,amount:a,token,sku} = input ?? {}
    if (!uuid(w)) return {ok:false,error:'Invalid test wallet',status:'declined',state:null}
    db.exec('BEGIN IMMEDIATE')
    try {
      const now = clock()
      const midnight = Math.floor((now+19800000)/86400000)*86400000-19800000
      const strict=localBank||hasBank(db)
      const fresh=run('INSERT OR IGNORE INTO sessions VALUES(?,50000,50000,0)',w)
      if(strict&&fresh.changes)openAccount(db,w)
      const account = () => get('SELECT balance,bank,version FROM sessions WHERE wallet=?',w)
      const spent = get('SELECT COALESCE(SUM(amount),0) AS total FROM events WHERE wallet=? AND merchant IS NOT NULL AND at>=?',w,midnight).total
      function processRequest(){
        const fail = error => ({ok:false,error,status:'declined'})
        const paid = {ok:true,status:'paid'}
        // The stop decision and any debit share the same SQLite write lock.
        if(['prepare','propose','checkout','confirm','fund'].includes(op)&&get('SELECT paused FROM operator_pause WHERE id=1')?.paused!==0){
          if((op==='confirm'||op==='fund')&&uuid(id)&&get('SELECT 1 FROM events WHERE wallet=? AND id=? AND at IS NOT NULL',w,id))
            return {ok:false,status:'unknown',error:'Paused. Check original receipt.'}
          return fail('Wallet paused. Check status before retrying.')
        }
        // Guard the write itself under the same SQLite lock. Aggregate balances
        // alone would miss a credit recorded under the wrong merchant.
        if((op==='fund'||op==='confirm')&&!reconcileWallet(db,w).ok)
          throw Error('Wallet posting mismatch. Stop and reconcile.')
        if(op==='state'||op==='ask') return {ok:true}
        if(op==='forget'){memory.forget(w);shop.forget(w);return {ok:true}}
        if(op==='recall')return shop.recall(input)
        if(op==='checkout'||op==='propose'){
          const cart=shop.cart(op==='propose'?{wallet:w,...shop.propose(input)}:input)
          const product=products.find(x=>x.sku===cart.sku)
          if(cart.amount>account().balance||cart.amount+spent>30000)throw new Issue('funds_or_daily_limit',409)
          const previous=get('SELECT * FROM events WHERE wallet=? AND id=?',w,cart.id)
          if(previous&&!previous.token)throw new Issue('review_superseded',409)
          if(!previous){
            run('UPDATE events SET token=NULL WHERE wallet=? AND at IS NULL',w)
            run('INSERT INTO events(wallet,id,merchant,amount,token,expires) VALUES(?,?,?,?,?,?)',w,cart.id,'shop',cart.amount,randomUUID(),now+15000)
          }
          const approval=get('SELECT token,expires FROM events WHERE wallet=? AND id=?',w,cart.id)
          return {ok:true,review:{...cart,...approval,product,phoneRequired:cart.amount>20000}}
        }
        if(!uuid(id)) return fail('Invalid operation ID')
        const old = get('SELECT * FROM events WHERE wallet=? AND id=?',w,id)
        if(op==='status') {
          if(old?.at!=null&&strict&&!bankCheck(db,w))return {ok:false,status:'unknown',error:'Check local bank records'}
          if(old?.at!=null) return paid
          if(old && (!old.token || old.expires<=now)) return {ok:true,status:'declined'}
          return {ok:true,status:'unknown'}
        }
        if(!['prepare','confirm','fund'].includes(op)) return fail('Unknown action')
        if(!Number.isSafeInteger(a)||a<1||a>100000) return fail('Enter a valid positive amount in paise')
        const {balance,bank} = account()
        if(op==='fund') {
          if(old) return old.merchant===null && old.amount===a ? paid : fail('Operation ID already used')
          if(a>bank) return fail('Insufficient test bank funds')
          if(strict&&!debitBank(db,w,id,a,now))return fail('A linked test account and matching approval are required')
          run('UPDATE sessions SET bank=bank-?,balance=balance+?,version=version+1 WHERE wallet=?',a,a,w)
          run('INSERT INTO events(wallet,id,amount,at) VALUES(?,?,?,?)',w,id,a,now)
          postTransfer(db,w,id)
          if(strict&&!bankCheck(db,w))throw Error('Bank mismatch')
          return paid
        }
        if(automatic&&!resolveMerchant(m))return fail('Auto-pay only supports demo QR payments')
        if(m==='shop'){
          if(op!=='confirm'||input.approved!==true)return fail('Explicit shopping approval required')
          if(!shop.matches(input,old?.at!=null))return fail('Item, seller, delivery or total changed. Review again.')
        }else if(!resolveMerchant(m)) return fail('Unrecognised merchant')
        if(old && (old.merchant!==m||old.amount!==a)) return fail('Payment details changed. Start again.')
        const linked=get('SELECT ref FROM invoice_orders WHERE wallet=? AND id=?',w,id)?.ref
        if(old&&input.invoice!==linked)return fail('Bill reference changed')
        if(input.invoice!==undefined&&old?.at==null){
          const bill=lookupInvoice(db,input.invoice,now)
          if(!bill||bill.merchant!==m||bill.amount!==a)return fail('Bill unavailable or changed')
        }
        if(op==='confirm'){
          if(!old || !old.token || old.token!==token) return fail('Approval does not match this payment')
          if(old.at!=null) return paid
          if(old.expires<=now) return fail('Approval expired. Start again.')
          if(a>20000) return fail('Above ₹200 requires independent authorization. This demo cannot approve it.')
        } else if(old) {
          if(old.at!=null) return paid
          if(!old.token || old.expires<=now) return fail('Approval expired. Start again.')
          return {ok:true,token:old.token}
        }
        if(a>balance) return fail('Insufficient wallet balance')
        if(a+spent>30000) return fail('₹300 daily limit exceeded')
        if(op==='prepare'){
          const t = randomUUID()
          run('UPDATE events SET token=NULL WHERE wallet=? AND at IS NULL',w)
          run('INSERT INTO events(wallet,id,merchant,amount,token,expires) VALUES(?,?,?,?,?,?)',w,id,m,a,t,now+30000)
          if(input.invoice!==undefined)run('INSERT INTO invoice_orders VALUES(?,?,?)',w,id,input.invoice)
          const auto=input.autoSession?offerAuto(db,input,now):null
          return {ok:true,token:t,...(auto?{auto}:{})}
        }
        if(automatic&&!canDebitAuto(db,input,now))return fail('Auto-pay unavailable. Check the original receipt.')
        if(linked&&!consumeInvoice(db,linked,m,a,now))return fail('Bill already paid or expired')
        if(automatic)debitAuto(db,input,now)
        if(m==='shop')shop.reserve(input)
        run('UPDATE sessions SET balance=balance-?,version=version+1 WHERE wallet=?',a,w)
        run('UPDATE events SET at=? WHERE wallet=? AND id=?',now,w,id)
        postTransfer(db,w,id)
        return paid
      }
      const result = processRequest()
      // Check the same committed reference on fresh transfers, status and replay.
      if(result.status==='paid'&&!readPostingPair(db,w,id))throw Error('Missing demo posting')
      const receipts = db.prepare('SELECT e.id,e.merchant,e.amount,e.at,c.sku,ad.id autoPaid FROM events e LEFT JOIN auto_debits ad ON ad.wallet=e.wallet AND ad.id=e.id LEFT JOIN carts c ON c.wallet=e.wallet AND c.id=e.id WHERE e.wallet=? AND e.at IS NOT NULL AND e.merchant IS NOT NULL ORDER BY e.at DESC,e.rowid DESC LIMIT 100').all(w)
      const loads = db.prepare('SELECT id,amount,at FROM events WHERE wallet=? AND merchant IS NULL ORDER BY at DESC,rowid DESC LIMIT 100').all(w)
      if(op==='status'||op==='confirm'||op==='fund'){
        const entry=get('SELECT id,merchant,amount,at FROM events WHERE wallet=? AND id=? AND at IS NOT NULL',w,id)
        if(entry){
          const rows=entry.merchant?receipts:loads
          if(!rows.some(r=>r.id===id)){
            if(entry.merchant)entry.autoPaid=!!get('SELECT 1 FROM auto_debits WHERE wallet=? AND id=?',w,id)
            rows.push(entry)
          }
        }
      }
      // Keep ordinary receipt shapes stable without reading all past grants.
      for(const receipt of receipts){
        if(receipt.autoPaid)receipt.autoPaid=true
        else delete receipt.autoPaid
      }
      const daily=db.prepare('SELECT CAST((at+19800000)/86400000 AS INT) day,merchant,SUM(amount) amount FROM events WHERE wallet=? AND at>=? AND merchant IS NOT NULL GROUP BY day,merchant').all(w,midnight-86400000)
      const today=Math.floor((now+19800000)/86400000)
      result.state={...account(),spent:daily.reduce((s,r)=>s+(r.day===today?r.amount:0),0),receipts,loads,daily}
      if(op==='ask'){
        guard(typeof input.text==='string'&&input.text.length<=300,'bad_question')
        result.reply=memory.ask(w,input.text,result.state)
      }
      db.exec('COMMIT')
      return result
    } catch(e) { db.exec('ROLLBACK'); throw e }
  }
  async function dispatch(op,input){
    guard(uuid(input?.wallet),'invalid_wallet')
    if(op==='search')return shop.search(input)
    return request(op,input)
  }
  return {request,dispatch,close:()=>db.close()}
}
// Integration benchmark only. Never mount this harness in the web app.
export function startServer(provider){
  if(!process.send||process.env.PORT!=='0'||process.env.HOST!=='127.0.0.1'||!process.env.DB_PATH)throw Error('Only spawned benchmark workers may use the ephemeral test server')
  const ledger=makeLedger(process.env.DB_PATH || fileURLToPath(new URL('./demo.sqlite',import.meta.url)),Date.now,provider)
  const port=Number(process.env.PORT||4173)
  let requests=0,peak=0,nextLookup=0,looking=false
  const server=createServer(async(req,res)=>{
    peak=Math.max(peak,process.memoryUsage.rss());requests++
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; media-src 'self' blob:")
    res.setHeader('Referrer-Policy','no-referrer')
    const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
    const error=(code,message)=>json(code,{ok:false,error:message,state:null})
    try {
      const path=new URL(req.url,'http://localhost').pathname
      if(path==='/bench/metrics'&&process.env.BPAY_BENCH==='1') return json(200,{requests,peakSampledRSS:peak,...process.memoryUsage()})
      if(path.startsWith('/api/')){
        if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return error(400,'POST JSON required')
        if(req.headers.origin && !['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin)) return error(403,'Same origin only')
        const limit=['/api/search','/api/market'].includes(path)?1401000:8192
        req.setEncoding('utf8')
        let body=''
        for await(const chunk of req){body+=chunk;if(body.length>limit)return error(413,'Request too large')}
        let input
        try{input=JSON.parse(body)}catch{return error(400,'Invalid JSON')}
        if(path==='/api/search'&&!provider)return error(403,'Disabled')
        return json(200,await ledger.dispatch(path.slice(5),input))
      }
      return error(404,'No browser access to test worker')
    }catch(e){
      if(e instanceof Issue)return error(e.status,e.code)
      error(e.code==='ENOENT'?404:500,'Request failed')
    }
  }).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Agentic Wallet test credits only • http://localhost:'+port))
  server.on('close',ledger.close)
  return server
}
