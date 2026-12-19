import {instruction,knownProduct,labels,shoppingPhrases} from './compare.js'
import {deliveryWords} from './delivery.js'

// Parse catalogue search only. Ready means enough information to compare offers.
// Inventory, availability, seller checks and checkout belong to separate stages.
const productWords=/\b(amul taaza|nandini good ?life) (?:(?:homogenised|uht) )?(?:(?:toned )?milk )?(?:one|1) ?(?:litre|liter|ltr|l)\b(?: (?:carton|tetra pa(?:c?k)))?/g
const productPrompt='Which product? Say Amul Taaza or Nandini GoodLife with the size, or show the carton.'
const deadlinePrompt='When do you need it? ASAP or within a day?'
const clarifyPrompt='I could not apply that request. Please repeat the product, price limit or delivery deadline.'
function productId(value){
 if(typeof value!=='string')return null
 return Object.hasOwn(labels,value)?value:knownProduct(value)??null
}
// Narrow spoken aliases. Normalize corrections only at the start so two
// competing prices in one utterance still require clarification.
function spokenAliases(text){
 return text
  .replace(/^actually +/,'')
  .replace(/^(?:i need it|i need delivery|make it) +/,'')
  .replace(/^(?:change (?:my |the )?budget to|(?:my )?budget is) +/,'budget ')
  .replace(/\bthis one\b/g,'this')
  .replace(/\b(one|1|ek)[ -](litre|liter|ltr|l)\b/g,(_,n,u)=>(n==='ek'?'one':n)+' '+u)
  .replace(/\bek din (?:mein|me)\b/g,'ek din')
  .replace(/\b(?:das|10) (?:minute|minutes|min) (?:mein|me)\b/g,'ten minutes')
  .replace(/\b(?:24|chaubis) ghante (?:mein|me)\b/g,'24 hours')
  .replace(/\bdelivery (?=(?:in|within) (?:10|ten|one|a|24) )/g,'')
  .replace(/\biske jaisa(?: kuch)?\b/g,'similar')
  .replace(/\bsabse (?:sasta|sasti)\b/g,'cheapest')
  .replace(/\b(?:dikhao|dhundo)\b/g,'find')
  .replace(/\bmujhe yahi chahiye\b/g,'same')
  .replace(/\b(\d+(?:\.\d{1,2})?) (?:rupaye|rupees?) se kam(?: mein| me)?$/,'under $1')
}
// Longest supported phrase first, so a deadline is never interpreted as a price.
function splitDeadline(text){
 const parts=text.split(' ').filter(Boolean),rest=[],found=[]
 for(let i=0;i<parts.length;){
  let n=Math.min(7,parts.length-i),value
  while(n&&!value){value=deliveryWords(parts.slice(i,i+n).join(' '));if(!value)n--}
  if(value){found.push(value);i+=n}
  else rest.push(parts[i++])
 }
 return {found,rest:rest.join(' ')}
}

export function shoppingTurn(previous={},words='',photoProduct=null){
 const prior={product:productId(previous?.product),plan:previous?.plan?{...previous.plan}:null,
   window:['asap','day'].includes(previous?.window)?previous.window:null}
 // Carry unresolved decisions across unrelated edits and invalid replies.
 if(previous?.needPriority)prior.needPriority=true
 if(previous?.needMatch)prior.needMatch=true
 const stop=(next='clarify',prompt=clarifyPrompt)=>({...prior,next,prompt})
 if(typeof words!=='string'||words.length>200)return stop()
 const text=words.normalize('NFKC').toLowerCase().replace(/[,!?।]/g,' ').replace(/\.$/,'').trim().replace(/\s+/g,' ')
 if(/\b(cancel|stop|forget it)\b|रद्द/.test(text))
   return {product:null,plan:null,window:null,next:'cancel',prompt:'Search cancelled.'}
 if(/\b(pay|send|buy|order|approve|confirm|checkout|purchase)\b/.test(text))
   return stop('unsupported','I can only compare products here. No order was placed.')
 if(/\b(not|never|without|avoid|except|or|no|nahi|instead|don’t|don't)\b|नहीं/.test(text))return stop()
 const photo=productId(photoProduct)
 if(photoProduct!=null&&!photo)return stop('unsupported','I could not match that photo. '+productPrompt)
 const {found,rest}=splitDeadline(spokenAliases(text))
 if(found.length>1)return stop('clarify',deadlinePrompt)
 const named=[...rest.matchAll(productWords)]
 const spoken=named.length?named[0][1]==='amul taaza'?'amul':'nandini':null
 if(named.length>1||photo&&spoken&&photo!==spoken)return stop('clarify',productPrompt)
 const product=spoken||photo||prior.product
 const window=found[0]||prior.window
 const raw=rest.replace(productWords,' ').replace(/\s+/g,' ').trim()
 // Remove only the competing ranking phrase. The normal parser must still
 // validate the remaining product constraints and the complete spending cap.
 const conflict=/\b(?:fastest(?: delivery)? and (?:the )?cheapest|cheapest and (?:the )?fastest(?: delivery)?)\b/
 const mixed=conflict.test(raw)
 const request=shoppingPhrases(raw.replace(conflict,' ').replace(/\s+/g,' ').trim())
 if(/\b(?:amul|nandini|ml|litres?|liters?|pouch|pack|kg|cartons?)\b/.test(request))
   return stop('clarify','I only know one-litre cartons of Amul Taaza and Nandini GoodLife. Please specify the product and size.')
 const cap=request.match(/\b(?:under|below|less than|up to|at most|within|budget(?: of)?|maximum|max)(?=\s|₹|\d|$)/)
 const head=cap?request.slice(0,cap.index):request
 const matchWords=head.match(/\b(similar|alternatives?|substitute|replacement|like this|exact|same|identical)\b/g)||[]
 const exact=matchWords.some(w=>['exact','same','identical'].includes(w))
 const similar=matchWords.some(w=>!['exact','same','identical'].includes(w))
 if(exact&&similar)return stop()
 const unknown=head.replace(/\b(at the lowest price|lowest price|fastest|to|like this|find|search|compare|please|me|show|something|this|the|a|an|for|cheapest|price|cheaper|similar|alternatives?|substitute|replacement|exact|same|identical|product|milk|it)\b/g,' ').trim()
 if(unknown)return stop('unsupported','No supported match for that request. '+productPrompt)
 const plan=instruction('find '+request)
 if(!plan)return stop()
 const switched=!!prior.product&&prior.product!==product
 const needsMatch=!matchWords.length&&(prior.needMatch||switched&&prior.plan?.match==='similar')
 if(!matchWords.length&&prior.plan&&!needsMatch)plan.match=prior.plan.match
 if(!cap&&prior.plan)plan.limit=prior.plan.limit
 if(prior.plan?.sort==='fastest'&&!/\b(?:cheapest|lowest)\b/.test(head))plan.sort='fastest'
 if(!exact&&!switched&&prior.plan?.cheaper)plan.cheaper=true
 const state={product,window,plan}
 if(needsMatch)state.needMatch=true
 if(mixed||prior.needPriority&&!/\b(?:cheapest|lowest|fastest)\b/.test(head))state.needPriority=true
 if(state.needMatch)return {...state,next:'clarify',prompt:'Do you want '+labels[product]+' itself or an alternative to it? Say exact or similar.'}
 if(state.needPriority)return {...state,next:'clarify',prompt:'Which matters more, cheapest or fastest?'}
 if(!product)return {...state,next:'product',prompt:productPrompt}
 if(!window)return {...state,next:'deadline',prompt:deadlinePrompt}
 const target=plan.match==='similar'?(plan.cheaper?'a cheaper alternative to ':'an alternative to '):''
 const limit=plan.limit<10000000?' up to ₹'+plan.limit/100:''
 return {...state,next:'ready',prompt:(plan.sort==='fastest'?'Checking the fastest demo delivery for ':'Checking demo offers for ')+target+labels[product]+limit+' within '+(window==='day'?'24 hours.':'ten minutes.')}
}
