import {quote,storesFor} from './delivery.js'
import {parseFare} from './senses.js'
// Runs in the companion. All money is integer paise. These are dated shelf-price
// examples, never quotes from a seller. Zero delivery applies to test credits only.
export const labels={amul:'Amul Taaza toned milk 1 L carton',nandini:'Nandini GoodLife toned milk 1 L carton'}
export const listings=[
 ['amul','BigBasket',7700,'https://www.bigbasket.com/pd/306926/amul-homogenised-toned-milk-1-l-carton/'],
 ['amul','Zepto',8000,'https://www.zepto.com/pn/unknown28mar/pvid/84eae511-5edb-4a22-875e-5aa94976c2d6'],
 ['nandini','BigBasket',6400,'https://www.bigbasket.com/pd/100285703/nandini-goodlife-toned-milk-1-l-carton/'],
 ['nandini','Zepto',8000,'https://www.zepto.com/pn/Nandini-Goodlife-Toned-Milk-UHT-Tetra-Pack-Brick/pvid/b76a82b8-8c7d-4b3a-aa17-754fa3bfc0d4']
].map(([product,store,price,url])=>({sku:store+'-'+product,category:'cartons',product,name:labels[product],store,price,delivery:0,amount:price,url,unit:'1x1000ml-toned-carton'}))
// Delivery speed is a preference, not permission to assume a deadline.
// Normalize it before parsing a trailing budget, including "under 70 with ...".
export function shoppingPhrases(text){
 const words=text
  .replace(/\b(?:can|could|would) you(?: please)?\b/g,'')
  .replace(/\b(?:where can i|what about|i want|which store can|across (?:different |all )?(?:platforms|stores)|deliver kaun karega)\b/g,'')
  .replace(/\b(?:look for|get me)\b/g,'find')
  .replace(/\b(?:objects?|items?|things?|products?|options?)\b/g,'product')
  .replace(/\b(?:at |for )?(?:the )?(?:lowest|best) price\b/g,'cheapest')
  .replace(/\bfor less$/,'cheapest')
  .replace(/\b(?:mujhe|chahiye)\b/g,'')
  .replace(/\b(?:isko|iska|yeh?)\b/g,'this')
  .replace(/\byahi\b/g,'same')
  .replace(/\bsabse kam (?:daam|price)(?: mein)?\b/g,'cheapest')
  .replace(/\b(?:sabse jaldi|as quickly as possible|as fast as possible)\b/g,'fastest')
  .replace(/\s+/g,' ').trim()
 const speed=/\b(?:(?:with|for) )?(?:the )?(?:fastest|earliest|quickest|soonest)(?: (?:possible )?(?:delivery|arrival))?\b/g
 if(!speed.test(words))return words
 return ('fastest '+words.replace(speed,' ').replace(/\bof (?=this product\b)/g,'').replace(/\b(?:deliver|delivered)\b/g,' ')).replace(/\s+/g,' ').trim()
}
export function instruction(text){
 const t=shoppingPhrases(String(text??'').normalize('NFKC').toLowerCase()).replace(/(under|below|within|up to)(?=₹|[0-9])/g,'$1 ').trim()
 if(!t||t.length>200||/\b(cancel|stop|pay|buy|order|purchase|checkout|confirm|send|approve|kharid|premium|only|instead of|except|avoid|exclude|without|don't|not|never|mat|nahi)\b|रद्द|नहीं/.test(t))return null
 const fastest=/\bfastest\b/.test(t)
 if(fastest&&/\b(?:cheapest|lowest|sasta|sasti)\b/.test(t))return null
 const similar=/\b(similar|alternative[s]?|like this|close(?:st)?(?: product| match)?|jaisa|jaisi|replacement|substitute)\b|जैसा|जैसी|विकल्प/.test(t)
 const exact=/\b(exact|same|identical|yahi)\b|यही/.test(t)
 if(exact&&similar)return null
 if(!similar&&!exact&&!fastest&&!/\b(find|search|compare|lowest|cheapest|price|cheaper|sasta|sasti|dhundo|dikhao)\b|सस्ता|ढूंढ|कीमत/.test(t))return null
 const cap=t.match(/\b(under|below|less than|up to|at most|within|budget(?: of)?|maximum|max)\s+(.+)$/)
 const rest=cap?t.slice(0,cap.index):t
 if(/₹|\d|\b(under|below|less than|up to|at most|within|budget|maximum|max|rs|inr|rupees|excluding|delivery|free|only on|from zepto|from bigbasket)\b/.test(rest))return null
 // Unknown product attributes and merchant preferences must not disappear
 // when callers use this lower-level parser without the conversation helper.
 const leftover=rest.replace(/\b(find|search|compare|lowest|cheapest|price|cheaper|fastest|similar|alternatives?|like this|close|closest|match|jaisa|jaisi|replacement|substitute|exact|same|identical|this|the|a|an|at|to|for|product|something|it|me|please|milk|show|but|iske|sasta|sasti|dhundo|dikhao)\b/g,' ').replace(/यही|सबसे|सस्ता|ढूंढो?|कीमत|जैसा|जैसी|विकल्प/g,' ').trim()
 if(leftover)return null
 const amount=cap?parseFare(cap[2]):10000000
 if(!amount||cap&&/\b(no|actually|sorry|correction|instead)\b/.test(cap[2]))return null
 const limit=amount-Number(cap&&['under','below','less than'].includes(cap[1])||false)
 if(limit<1||limit>10000000)return null
 return {...(fastest?{sort:'fastest'}:{}),match:similar?'similar':'exact',limit,cheaper:/\bcheaper\b/.test(t)}
}
export function compare(product,plan,inventory=listings,window=plan?.window){
 const speed=plan?.sort==='fastest'
 if(plan?.sort!==undefined&&!speed)return []
 if(speed&&!window)return []
 if(plan?.window!==undefined&&plan.window!==window)return []
 if(!Object.hasOwn(labels,product)||!['similar','exact'].includes(plan?.match)||!Number.isSafeInteger(plan.limit))return []
 // The same directory supplies ETA on the companion and in the server's
 // recheck. Never sort by an ETA asserted on an untrusted inventory row.
 const etas=new Map()
 if(window!==undefined){
  for(const row of inventory){
   const verified=quote(row,window)
   if(verified)etas.set(row,verified.etaMinutes)
  }
 }
 const rows=inventory.filter(x=>(window===undefined||etas.has(x))&&x.unit==='1x1000ml-toned-carton'&&x.available!==false&&
  Number.isSafeInteger(x.price)&&x.price>0&&Number.isSafeInteger(x.delivery)&&x.delivery>=0&&x.amount===x.price+x.delivery)
 const baseline=Math.min(...rows.filter(x=>x.product===product).map(x=>x.amount))
 return rows.filter(x=>(plan.match==='exact')===(x.product===product)&&x.amount<=plan.limit&&
   !(plan.match==='similar'&&plan.cheaper&&(!Number.isFinite(baseline)||x.amount>=baseline)))
  .sort((a,b)=>(speed?etas.get(a)-etas.get(b):0)||a.amount-b.amount||a.store.localeCompare(b.store))
}
export function googleURL(label,plan){
 const url=new URL('https://www.google.com/search')
 url.searchParams.set('q',(plan.match==='exact'?'"'+label+'" lowest price India':'similar alternatives to '+label+' India')+
 (plan.limit<10000000?' up to INR '+(plan.limit/100).toFixed(2):''))
 if(plan.window){
  const sources=storesFor(plan.window).map(x=>'site:'+x).join(' OR ')
  url.searchParams.set('q',url.searchParams.get('q')+(plan.window==='asap'?' delivery within 10 minutes ':' delivery within 24 hours ')+'('+sources+')')
 }
 url.searchParams.set('tbm','shop')
 return url.href
}
export function safeName(label){
 return typeof label==='string'&&label.length>=3&&label.length<=96&&/^[\p{L}\p{M}\d .()+-]+$/u.test(label)&&!/(?:\d[ -]?){10}|https?|\b(pin|otp|password|ignore|instructions|pay|bank|upi)\b/i.test(label)
}

// Search snippets are leads. A model's match claim never becomes a checkout SKU.
export function rankLeads(leads,plan){
 return leads.filter(x=>x.match===plan.match&&x.price<=plan.limit&&Number.isSafeInteger(x.price)&&x.price>0)
   .sort((a,b)=>a.price-b.price)
}

// Short aliases are intentionally narrow. Do not infer pack type from a brand.
export function knownProduct(label){
 const s=label.toLowerCase().trim().replace(/\s+/g,' ')
 const m=/^(amul taaza|nandini good ?life) (?:homogenised |uht )?(?:toned milk )?1\s*(?:l|litre|liter|ltr) (?:carton|tetra pa(?:c?k))$/.exec(s)
 if(m)return m[1]==='amul taaza'?'amul':'nandini'
}
// Conservatively require visible model/variant tokens for a candidate exact match.
export function containsProduct(label,name){
 const tokens=s=>s.toLowerCase().replace(/(\d)\s+(ml|l|kg|g|gb|tb)\b/g,'$1$2').match(/[\p{L}\p{M}\d]+/gu)||[]
 const want=tokens(label),got=tokens(name)
 return want.length>=2&&want.every(t=>got.includes(t))&&got.filter(t=>/\d/.test(t)).every(t=>want.includes(t))
}
