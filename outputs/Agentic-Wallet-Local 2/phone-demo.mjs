// A separate owner and ledger, on loopback only. No ADB calls in manual mode.
import {spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {lstatSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'

const port=4288, endpoint='tcp:'+port
const file=fileURLToPath(new URL('./bpay-phone.sqlite',import.meta.url))
const manual='In desktop Chrome, forward your trusted USB phone’s port 4288 to localhost:4288, then open http://localhost:4288 on the phone.'
const usage='Usage: node phone-demo.mjs [--usb]'
const deviceError='Use one authorised USB phone you trust, or follow the manual steps in PHONE.md.'
function checkFiles(){
 for(const suffix of ['','-wal','-shm','-journal']){
  const info=lstatSync(file+suffix,{throwIfNoEntry:false})
  if(info&&(!info.isFile()||info.nlink!==1))throw Error('Phone database must use its own local files.')
 }
}

function runADB(args){
 const env={...process.env}
 for(const key of ['ADB_SERVER_SOCKET','ANDROID_ADB_SERVER_ADDRESS','ANDROID_ADB_SERVER_PORT','ANDROID_SERIAL'])delete env[key]
 const r=spawnSync('adb',args,{env,encoding:'utf8',timeout:5000,maxBuffer:65536,stdio:['ignore','pipe','pipe']})
 if(r.error?.code==='ENOENT')throw Error('ADB missing. Run node phone-demo.mjs for manual Chrome forwarding.')
 if(r.error||r.status!==0)throw Error('ADB command failed. '+deviceError)
 return r.stdout
}
const lines=raw=>raw.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
function usbPlan(adb){
 // Require an authenticated physical USB transport. Pin all future actions to
 // that transport ID even if another phone is later attached. Never log IDs.
 const [header,...devices]=lines(adb(['devices','-l']))
 const fields=devices[0]?.split(/\s+/)
 const transport=fields?.find(s=>/^transport_id:[1-9][0-9]*$/.test(s))
 if(header!=='List of devices attached'||devices.length!==1||fields?.[1]!=='device'||!transport)
  throw Error(deviceError)
 const serial=fields[0]
 if(serial==='unknown'||adb(['-d','get-serialno']).trim()!==serial)throw Error(deviceError)
 const device=(...args)=>adb(['-t',transport.split(':')[1],...args]).trim()
 const same=()=>device('get-serialno')===serial
 const mappings=()=>lines(device('reverse','--list')).map(line=>line.split(/\s+/).slice(-2))
 function available(){
  if(!same())throw Error(deviceError)
  if(mappings().some(pair=>pair.includes(endpoint)))throw Error('Port 4288 already in use by another mapping. Nothing changed.')
 }
 available()
 return ()=>{
  // Bind only after the server has acquired the expected loopback port.
  available()
  device('reverse','--no-rebind',endpoint,endpoint)
  return ()=>{
   if(!same())return false
   const rows=mappings().filter(([remote])=>remote===endpoint)
   if(!rows.length)return true
   if(rows.length!==1||rows[0][1]!==endpoint)return false
   device('reverse','--remove',endpoint)
   return true
  }
 }
}

export async function launchPhoneDemo(args,{adb=runADB,host=process,startWeb,log=console.log}={}){
 if(args.length>1||args.length===1&&args[0]!=='--usb')throw Error(usage)
 checkFiles()
 const attach=args[0]==='--usb'?usbPlan(adb):null
 const start=startWeb??(await import('./web.mjs')).startWeb
 const server=start({port,file})
 const signals=['SIGHUP','SIGINT','SIGTERM','exit']
 let detach,stopped=false
 function stop(){
  if(stopped)return
  stopped=true
  for(const signal of signals)host.off(signal,stop)
  if(detach){
   let cleared=false
   try{cleared=detach()}catch{ /* The phone may already be disconnected. */ }
   if(!cleared)log('Could not verify USB cleanup. Inspect the original phone’s mapping as described in PHONE.md.')
  }
  if(server.listening)server.close()
  server.closeAllConnections?.()
 }
 for(const signal of signals)host.once(signal,stop)
 server.once('close',stop)
 try{
  await once(server,'listening')
  const address=server.address()
  if(stopped||address?.address!=='127.0.0.1'||address.port!==port)throw Error('Phone server must use local port 4288.')
  if(attach)detach=attach()
  log(attach?'Open http://localhost:4288 in Chrome on the trusted USB phone. Press Ctrl+C here to stop.':manual)
  return stop
 }catch(error){stop();throw error}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 process.umask(0o077)
 try{await launchPhoneDemo(process.argv.slice(2))}
 catch(error){
  console.error(error.code==='EADDRINUSE'?'Phone demo port 4288 is already in use.':error.message)
  process.exitCode=1
 }
}
