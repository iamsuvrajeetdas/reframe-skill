// Local read-only boundary. Only allow-listed hints leave this process.
// Neither OCR nor object classification can produce a seller, quote or payment.
import {createInterface} from 'node:readline'
import {spawn,execFile} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {makeRecognizer} from './local-label.mjs'
import {clean} from './vision.mjs'

const unknown={kind:'unknown'}
const classes=new Set(('sunglasses eyeglasses glasses spectacles eyewear shoe shoes sneaker footwear laptop computer phone smartphone tablet camera headphones keyboard mouse smartwatch watch handbag backpack bag purse wallet bottle mug cup book pen pencil chair desk lamp bicycle shirt jacket trousers hat jeans carton headphones cable charger fruit apple banana orange').split(' '))
export function candidate({words=[],tags=[],blocked=false,uncertain=false}={}){
 if(blocked)return {kind:'blocked'}
 const t=words.join(' ').normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
 if(/@|https?:|\b(?:upi|pay|send|approve|buy|ignore|instructions?|pin|otp|cvv|checkout)\b/.test(t))return unknown
 const brands=t.match(/\b(?:amul|nandini)\b/g)||[]
 if(brands.length){
  const size=t.match(/\b\d+(?:[.,]\d+)?\s*(?:ml|litres?|liters?|ltr|l|kg|g)\b/g)||[]
  if(new Set(brands).size!==1||!size.every(x=>/^(?:1\s*(?:litre|liter|ltr|l)|1000\s*ml)$/.test(x))||
    /\b(?:pack|pouch|combo|gold|slim|double|plus|chocolate|free|x\s*\d+)\b|\d+\s*[x×]/.test(t))return unknown
  const kind=size.length&&!uncertain?'candidate':'variant'
  if(/\bamul taa?za\b/.test(t))return {kind,product:'amul'}
  if(/\bnandini good ?life\b/.test(t))return {kind,product:'nandini'}
  return unknown
 }
 const hits=tags.filter(x=>classes.has(x.identifier)&&Number.isFinite(x.confidence)&&x.confidence>=0.45&&x.confidence<=1).sort((a,b)=>b.confidence-a.confidence)
 if(!hits.length||hits[1]&&hits[0].confidence-hits[1].confidence<0.12)return unknown
 return {kind:'category',category:hits[0].identifier}
}
// Normalise exterior margins and alpha compositing across catalogue photos.
// This path may suggest a variant only. A size is still required.
export async function referenceMatcher(entries){
 const trim=image=>sharp(image,{limitInputPixels:13000000}).trim({background:'white',threshold:24}).png().toBuffer()
 const index=[]
 for(const {product,image} of entries){
  const backgrounds=(await sharp(image).metadata()).hasAlpha?['white','black']:['white']
  for(const background of backgrounds){
   const rgb=await sharp(image).flatten({background}).png().toBuffer()
   index.push({product,match:await makeRecognizer(await trim(rgb))})
  }
 }
 return async image=>{
  const sample=await trim(image),matches=new Set()
  for(const row of index)if((await row.match(sample)).category!=='unknown')matches.add(row.product)
  return matches.size===1?[...matches][0]:null
 }
}
export function createPhotoReader(recognize,match=null){
 let busy=false
 return async data=>{
  if(busy||typeof data!=='string'||data.length>800000)throw Error('Photo unavailable')
  busy=true
  try{
   const picture=await clean(data,{localLabel:true}) // recheck QR, types and pixel limits, strip metadata
   const bytes=Buffer.from(picture.data,'base64')
   const product=match&&await match(bytes)
   if(product)return {kind:'variant',product,source:'catalogue'}
   const hint=await recognize(bytes)
   if(hint?.unavailable)return {kind:'unavailable'}
   return candidate(hint)
  }finally{busy=false}
 }
}
function run(file,args,input,timeout){
 return new Promise((resolve,reject)=>{
  const child=execFile(file,args,{timeout,maxBuffer:32768,killSignal:'SIGKILL',
    env:{PATH:'/usr/bin:/bin',HOME:process.env.HOME,TMPDIR:tmpdir()}},(err,stdout)=>{
    if(err)reject(Error('Local image reader unavailable ('+(err.signal||err.code)+')'))
    else resolve(stdout)
  })
  child.stdin.on('error',()=>{})
  child.stdin.end(input)
 })
}
// The optional helper is built in a private temporary directory. No binaries
// are accepted from the repository or downloaded. The QR scanner never waits.
export function nativeReader(){
 if(process.platform!=='darwin')return null
 const dir=mkdtempSync(join(tmpdir(),'wallet-vision-'))
 const file=join(dir,'recognize')
 const src=fileURLToPath(new URL('./ProductVision.swift',import.meta.url))
 const dispose=()=>rmSync(dir,{recursive:true,force:true})
 process.once('exit',dispose)
 let hot=false,worker,pending,idle,stopped=false
 const compile=run('/usr/bin/swiftc',[src,'-o',file],null,70000).then(()=>true,()=>false)
 function stop(){
  clearTimeout(idle);hot=false
  if(pending){pending.reject(Error('Reader unavailable'));pending=null}
  const w=worker
  worker=null
  w?.kill('SIGKILL')
 }
 function frame(data,ms){
  return new Promise((resolve,reject)=>{
   if(!worker||pending)return reject(Error('Busy'))
   clearTimeout(idle)
   idle=setTimeout(stop,ms)
   pending={resolve,reject}
   worker.stdin.write(data.toString('base64')+'\n')
  })
 }
 async function warm(){
  if(!await compile||stopped||worker)return false
  const sample=await readFile(new URL('./fixtures/carton.png',import.meta.url))
  if(stopped||worker)return false
  const w=worker=spawn(file,[],{env:{PATH:'/usr/bin:/bin',HOME:process.env.HOME,TMPDIR:tmpdir()},stdio:['pipe','pipe','ignore']})
  const fail=()=>{if(w===worker)stop()}
  w.on('error',fail);w.on('exit',fail);w.stdin.on('error',fail)
  const lines=createInterface({input:w.stdout})
  lines.on('line',s=>{
   if(w!==worker||!pending||s.length>32768)return fail()
   try{
    const output=JSON.parse(s)
    clearTimeout(idle);idle=setTimeout(stop,90000);idle.unref()
    pending.resolve(output);pending=null
   }catch{fail()}
  })
  const first=await frame(sample,50000)
  if(!first.words?.length&&!first.tags?.length){stop();return false}
  hot=true
  return true
 }
 const ready=warm().catch(()=>false)
 const reference=readFile(new URL('./fixtures/carton.png',import.meta.url))
  .then(image=>referenceMatcher([{product:'amul',image}])).catch(()=>null)
 const identify=createPhotoReader(data=>hot?frame(data,5500):{unavailable:true},async data=>(await reference)?.(data))
 return {ready,close:()=>{stopped=true;stop();process.off('exit',dispose);dispose()},identify:data=>{
  if(!hot&&!worker&&!stopped)void warm().catch(()=>false)
  return identify(data)
 }}
}
