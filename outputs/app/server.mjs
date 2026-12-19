import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { extname, resolve, sep } from 'node:path'

// Simulation only. The wallet UUID identifies a test session, not a bank customer.
const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x)
const root = fileURLToPath(new URL('./public/', import.meta.url))
const types = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json','.ico':'image/x-icon','.wasm':'application/wasm','.woff2':'font/woff2'}
export function makeLedger(path = ':memory:', clock = Date.now) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS sessions(wallet TEXT PRIMARY KEY, balance INTEGER NOT NULL CHECK(balance >= 0), bank INTEGER NOT NULL CHECK(bank >= 0), version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(wallet TEXT, id TEXT, merchant TEXT, amount INTEGER, at INTEGER, token TEXT, expires INTEGER, PRIMARY KEY(wallet,id));
    CREATE INDEX IF NOT EXISTS history ON events(wallet,at);`)
  const run = (sql,...args) => db.prepare(sql).run(...args)
  const get = (sql,...args) => db.prepare(sql).get(...args)
  function request(op, input) {
    const {wallet:w,id,merchant:m,amount:a,token,phone} = input ?? {}
    if (!uuid(w)) return {ok:false,error:'Invalid test wallet',status:'declined',state:null}
    db.exec('BEGIN IMMEDIATE')
    try {
      const now = clock()
      const midnight = Math.floor((now+19800000)/86400000)*86400000-19800000
      run('INSERT OR IGNORE INTO sessions VALUES(?,50000,50000,0)',w)
      const account = () => get('SELECT balance,bank,version FROM sessions WHERE wallet=?',w)
      const spent = get('SELECT COALESCE(SUM(amount),0) AS total FROM events WHERE wallet=? AND merchant IS NOT NULL AND at>=?',w,midnight).total
      function processRequest(){
        const fail = error => ({ok:false,error,status:'declined'})
        const paid = {ok:true,status:'paid'}
        if(op==='state') return {ok:true}
        if(!uuid(id)) return fail('Invalid operation ID')
        const old = get('SELECT * FROM events WHERE wallet=? AND id=?',w,id)
        if(op==='status') return old?.at!=null ? paid : {ok:true,status:'unknown'}
        if(!['prepare','confirm','fund'].includes(op)) return fail('Unknown action')
        if(!Number.isSafeInteger(a)||a<1||a>100000) return fail('Enter a valid positive amount in paise')
        const {balance,bank} = account()
        if(op==='fund') {
          if(old) return old.merchant===null && old.amount===a ? paid : fail('Operation ID already used')
          if(a>bank) return fail('Insufficient test bank funds')
          run('UPDATE sessions SET bank=bank-?,balance=balance+?,version=version+1 WHERE wallet=?',a,a,w)
          run('INSERT INTO events(wallet,id,amount,at) VALUES(?,?,?,?)',w,id,a,now)
          return paid
        }
        if(!['auto-01','cafe'].includes(m)) return fail('Unrecognised merchant')
        if(old && (old.merchant!==m||old.amount!==a)) return fail('Payment details changed. Start again.')
        if(op==='confirm'){
          if(!old || !old.token || old.token!==token) return fail('Approval does not match this payment')
          if(old.at!=null) return paid
          if(old.expires<=now) return fail('Approval expired. Start again.')
          if(a>20000 && phone!==true) return fail('Review on phone required above ₹200')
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
          return {ok:true,token:t}
        }
        run('UPDATE sessions SET balance=balance-?,version=version+1 WHERE wallet=?',a,w)
        run('UPDATE events SET at=? WHERE wallet=? AND id=?',now,w,id)
        return paid
      }
      const result = processRequest()
      const receipts = db.prepare('SELECT id,merchant,amount,at FROM events WHERE wallet=? AND at IS NOT NULL AND merchant IS NOT NULL ORDER BY at DESC,rowid DESC').all(w)
      const loads = db.prepare('SELECT id,amount,at FROM events WHERE wallet=? AND merchant IS NULL ORDER BY at DESC,rowid DESC').all(w)
      result.state = {...account(),spent:receipts.reduce((s,r)=>s+(r.at>=midnight?r.amount:0),0),receipts,loads}
      db.exec('COMMIT')
      return result
    } catch(e) { db.exec('ROLLBACK'); throw e }
  }
  return {request,close:()=>db.close()}
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const ledger=makeLedger(process.env.DB_PATH || fileURLToPath(new URL('./demo.sqlite',import.meta.url)))
  const port=Number(process.env.PORT||4173)
  createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
    const error=(code,message)=>json(code,{ok:false,error:message,state:null})
    try {
      const path=new URL(req.url,'http://localhost').pathname
      if(path.startsWith('/api/')){
        if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return error(400,'POST JSON required')
        if(req.headers.origin && !['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin)) return error(403,'Same origin only')
        let body=''
        for await(const chunk of req){body+=chunk;if(body.length>8192)return error(413,'Request too large')}
        let input
        try{input=JSON.parse(body)}catch{return error(400,'Invalid JSON')}
        return json(200,ledger.request(path.slice(5),input))
      }
      const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)))
      const type=types[extname(file)]
      if(!file.startsWith(root)||!type||!['GET','HEAD'].includes(req.method))return error(404,'Not found')
      const data=await readFile(file)
      res.writeHead(200,{'Content-Type':type});res.end(data)
    }catch(e){error(e.code==='ENOENT'?404:500,'Request failed')}
  }).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('B Pay test credits only • http://localhost:'+port))
}
