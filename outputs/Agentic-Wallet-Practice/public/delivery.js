// The merchant registry below contains test identities only. No live seller
// can acquire trusted status by returning a search result or a brand name.
export const windows=Object.freeze({asap:10,day:1440})
export function storesFor(window){
 if(window==='asap')return ['zepto.com','blinkit.com','swiggy.com','bigbasket.com']
 if(window==='day')return ['amazon.in','bigbasket.com','zepto.com','blinkit.com','swiggy.com']
 return []
}
export function deliveryWords(text){
 const t=String(text).trim().toLowerCase().replace(/[.!?।]+$/,'')
 if(/^(asap|a s a p|as soon as possible|right now|immediately|abhi|अभी|जल्दी|तुरंत|(?:in |within )?(?:10|ten|दस) (?:minutes?|mins?|मिनट))$/.test(t))return 'asap'
 if(/^(?:in |within |within the next )?(?:a day|one day|1 day|24 hours?|twenty four hours?|ek din|एक दिन|२४ घंटे|24 घंटे)$/.test(t))return 'day'
 return null
}
export function allowedDomain(host,window){
 return typeof host==='string'&&storesFor(window).includes(host.toLowerCase().replace(/^www\./,''))
}
export function checkOffer(offer,window,registry,now,zone){
 const max=Object.hasOwn(windows,window)?windows[window]:null
 if(!max)return 'Ask when delivery is needed'
 const merchant=registry.get(offer.seller)
 if(!merchant||merchant.verified!==true||merchant.store!==offer.store||
    !Number.isFinite(merchant.validUntil)||merchant.validUntil<=now)return 'Seller not verified'
 if(!zone||offer.zone!==zone||offer.inStock!==true)return 'Stock or delivery area unconfirmed'
 if(!Number.isFinite(offer.expires)||offer.expires<=now)return 'Fresh quote required'
 if(!Number.isSafeInteger(offer.etaMinutes)||offer.etaMinutes<1||offer.etaMinutes>max)return 'Delivery time missing or too late'
 if(!Number.isSafeInteger(offer.price)||offer.price<=0||!Number.isSafeInteger(offer.delivery)||offer.delivery<0||
    !Number.isSafeInteger(offer.amount)||offer.price+offer.delivery!==offer.amount)return 'Total unconfirmed'
 return null
}
const demos=new Map([
 ['BigBasket-@demo',{store:'BigBasket',verified:true,minutes:45,validUntil:Number.MAX_SAFE_INTEGER}],
 ['Zepto-@demo',{store:'Zepto',verified:true,minutes:8,validUntil:Number.MAX_SAFE_INTEGER}],
 ['lab-@demo',{store:'Demo shop',verified:true,minutes:60,validUntil:Number.MAX_SAFE_INTEGER}]
])
const catalog=new Map(['usb1','usb2','bag1','bag2','milk1'].map(s=>[s,'lab-@demo']))
for(const id of ['amul','nandini'])catalog.set(id,'BigBasket-@demo')
for(const platform of ['BigBasket','Zepto'])for(const id of ['amul','nandini'])catalog.set(platform+'-'+id,platform+'-@demo')
export function quote(row,window){
 const seller=catalog.get(row?.sku),m=demos.get(seller)
 if(!m||row.available===false||(seller!=='lab-@demo'&&m.store!==row.store)||(row.store&&m.store!==row.store))return null
 const o={seller,store:m.store,etaMinutes:m.minutes,inStock:true,zone:'demo',expires:Number.MAX_SAFE_INTEGER,price:row.price,delivery:row.delivery,amount:row.amount}
 if(checkOffer(o,window,demos,Date.now(),'demo'))return null
 return {window,seller,etaMinutes:m.minutes,amount:row.amount,sku:row.sku,store:m.store}
}
export function eligible(row,window){return quote(row,window)!==null}
