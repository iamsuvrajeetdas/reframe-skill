import {resolveMerchant} from './merchant.js'
import {parseUPI} from './upi.js'
// Portable policy core. A glasses SDK could supply scan results instead of pixels.
// It has no network, wallet access, camera loop or authority to execute a payment.
export function parseQR(text){
 if(typeof text!=='string'||text.length>64)return null
 const m=/^buddy-demo:\/\/merchant\/(auto-01|cafe)(?:\?paise=([1-9]\d{0,11}))?$/.exec(text)
 return m&&resolveMerchant(m[1])?{merchant:m[1],amount:m[2]?Number(m[2]):null}:null
}
export function route({codes=[],intent='auto',consent=false,online=false,active=false}={}){
 if(active!==true)return {action:'idle'}
 if(!Array.isArray(codes)||codes.length>1)return {action:'isolate_one'}
 if(codes.length){
  const payment=parseQR(codes[0])
  if(!payment){
   const preview=(intent==='pay'||intent==='auto')&&parseUPI(codes[0])
   if(preview)return {action:preview.kind==='upi'?'preview_upi':'explain_code',preview}
   return {action:'unsupported_code'}
  }
  if(intent!=='auto'&&intent!=='pay')return {action:'conflict'}
  return {action:online===true?'review_payment':'draft_payment',payment}
 }
 if(intent==='pay')return {action:'rescan'}
 if(intent==='remember')return {action:'keep_local'}
 if(intent!=='shop')return {action:'ask_intent'}
 if(online!==true)return {action:'offline'}
 return {action:consent===true?'search_product':'ask_consent'}
}
