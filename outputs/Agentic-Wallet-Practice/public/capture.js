import {dimensions} from './image-bounds.js'
// Headless companion adapter. The caller owns the short-lived capture and
// explicitly presents the image for user consent. No provider keys on device.
import {decoder} from './senses.js'
import {route} from './router.js'
export async function classifyFrame(blob,options){
 if(options?.active!==true)return route()
 const dims=await dimensions(blob)
 if(!dims||blob.size>8000000||!dims[0]||!dims[1]||Math.max(...dims)>8192||dims[0]*dims[1]>16000000)throw Error('Unsupported photo')
 const scaleDown=Math.min(1,1600/Math.max(...dims))
 const source=await createImageBitmap(blob,scaleDown===1?{}:{
  resizeWidth:Math.max(1,Math.round(dims[0]*scaleDown)),resizeHeight:Math.max(1,Math.round(dims[1]*scaleDown))
 })
 try{
  const code=decoder()(source,true)
  const decision=route({...options,codes:code===undefined?[]:code===''?['','']:[code]})
  if(decision.action!=='search_product')return decision
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,768/Math.max(source.width,source.height))
  canvas.width=Math.max(1,Math.round(source.width*scale))
  canvas.height=Math.max(1,Math.round(source.height*scale))
  const ctx=canvas.getContext('2d')
  // JPEG has no alpha. Use the same background as the server thumbnail path.
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  return {...decision,data:canvas.toDataURL('image/jpeg',.93).split(',')[1]}
 }finally{source.close()}
}

// One reference composition only. Reject ambiguous images instead of guessing.
export async function matchCarton(data){
 const {reference}=await import('./reference.js')
 const source=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/jpeg'}))
 try{
  if(Math.abs(source.width/source.height-1)>.03)return null
  const canvas=document.createElement('canvas');canvas.width=canvas.height=16
  const ctx=canvas.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(source,0,0,16,16)
  const px=ctx.getImageData(0,0,16,16).data,ref=atob(reference)
  let d=0
  for(let i=0;i<ref.length;i++)d+=(ref.charCodeAt(i)-px[i+Math.floor(i/3)])**2
  return Math.sqrt(d/ref.length)<12?'amul':null
 }finally{source.close()}
}
