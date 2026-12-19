import {timed} from './trace.mjs'
import {route} from './public/router.js'
import sharp from 'sharp'
import jsQR from './decoder.cjs'
import {createHash} from 'node:crypto'
import {discover} from './gemini.mjs'

sharp.cache(false)
const fingerprint = b=>createHash('sha256').update(b).digest('hex')
export class Issue extends Error {
  constructor(code,status=400){super(code);this.code=code;this.status=status}
}
export const guard=(ok,code,status)=>{if(!ok)throw new Issue(code,status)}
// Deterministic synthetic test inputs, never matched to user images by guesswork.
const samples={
  cable:'<path d="M52 50C20 235 245 235 200 50" stroke="#262e3b" stroke-width="12" fill="none"/><path fill="#555" d="M37 25h30v45H37zM185 25h30v45h-30z"/>',
  milk:'<path d="M70 64L92 27H164L186 64V230H70Z" fill="#a5dbf8"/><text x="89" y="140" font-size="30">Milk</text>',
  bag:'<rect x="45" y="32" rx="35" width="165" height="205" fill="#15704d"/><rect x="56" y="140" width="143" height="70" rx="12" fill="#18553f"/>'
}
export async function fixture(kind){
  guard(Object.hasOwn(samples,kind),'unknown_sample')
  return sharp(Buffer.from('<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" fill="white"/>'+samples[kind]+'</svg>')).png().toBuffer()
}
const pool=new Map()
export async function clean(data,{localLabel=false}={}){
  guard(typeof data==='string'&&data.length>24&&data.length<=1400000&&/^[A-Za-z0-9+/]+={0,2}$/.test(data),'bad_image')
  const input=Buffer.from(data,'base64')
  guard(input.length<=1048576 && (input.subarray(0,3).toString('hex')==='ffd8ff'||input.subarray(0,8).toString('hex')==='89504e470d0a1a0a'),'jpeg_or_png_only')
  try{
    const img=sharp(input,{limitInputPixels:13000000,failOn:'error'})
    const meta=await img.metadata()
    guard(['jpeg','png'].includes(meta.format)&&!meta.pages,'unsupported_image')
    const pixels=await timed('decode and resize',()=>img.rotate().resize(768,768,{fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true}))
    const {width,height}=pixels.info
    const qr=await timed('local QR exclusion',()=>jsQR(new Uint8ClampedArray(pixels.data),width,height))
    const decision=route({active:true,intent:'shop',consent:true,online:true,codes:qr?[qr.data]:[]})
    guard(decision.action==='search_product','qr_stays_local')
    const jpeg=await timed('strip metadata and encode',()=>sharp(pixels.data,{raw:{width,height,channels:4}}).jpeg({quality:localLabel?95:78}).toBuffer())
    return {mime:'image/jpeg',data:jpeg.toString('base64'),bytes:jpeg.length,hash:fingerprint(jpeg)}
  }catch(e){if(e instanceof Issue)throw e;throw new Issue('decode_failed')}
}
export async function vision(input,provider=discover){
  const start=performance.now()
  const pic=await clean(input.data)
  const prepMs=performance.now()-start
  let result
  if(input.mode==='fixture'){
    if(!pool.size)await Promise.all(Object.keys(samples).map(async k=>{
      const x=await clean((await fixture(k)).toString('base64'));pool.set(x.hash,k)
    }))
    result={category:pool.get(pic.hash)||'unknown',sources:[],queries:0,usage:{input:0,output:0}}
  }else{
    guard(input.mode==='gemini'&&input.consent===true,'explicit_image_consent_required',403)
    try{
      result=await provider({data:pic.data,mime:pic.mime,budget:input.budget,signal:AbortSignal.timeout(18000)})
    }catch{throw new Issue('provider_unavailable_no_purchase',502)}
  }
  guard(['cable','milk','bag'].includes(result?.category),'unrecognised_product',422)
  return {category:result.category,mode:input.mode,sources:result.sources,queries:result.queries,usage:result.usage,
    trace:{bytes:pic.bytes,prepMs,totalMs:performance.now()-start,provider:result.latencyMs??null}}
}
