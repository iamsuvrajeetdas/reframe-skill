const cache='agentic-wallet-v15'
const files=['/','/index.html','/app.css','/app.js','/auto-pay.js','/unlock.js','/passkeys.js','/click-review.js','/shopping.js','/delivery.js','/compare.js','/reference.js','/assistant.js','/context.js','/router.js','/upi.js','/invoice-code.js','/merchant.js','/spend.js','/shop-intent.js','/capture.js','/senses.js','/image-bounds.js','/payment-voice.js','/live-weather.js','/jsQR.js','/journal.js','/auto.svg','/coffee.svg']
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>/^agentic-wallet-v\d+$/.test(k)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(e.request.method==='GET'&&url.origin===location.origin&&files.includes(url.pathname))
  e.respondWith(fetch(e.request).catch(()=>caches.open(cache).then(c=>c.match(url.pathname))))
}
