// Exercise both command-first fallback and deliberate re-entry into review.
export async function checkSend({check,p,el,wait,click,action,calls,upiImage}){
 await click('labTab');await el('voice').uncheck();await click('walletTab')
 const file=async code=>el('scanFile').setInputFiles({name:'example.png',mimeType:'image/png',buffer:await upiImage(code)})
 const ask=async words=>{
  await click('ask');await el('query').fill(words);await action();await wait('title','Scan a QR')
 }
 await check('command first keeps one amount only for this scan',{lang:'en',paise:375},[true,1,0,true],async()=>{
  const n=calls.length
  await ask('send 3 rupees and 75 paise')
  await file('buddy-demo://merchant/auto-01')
  await wait('action','Send ₹3.75')
  const name=await el('title').innerText()==='Ramesh Auto'
  await click('close')
  await ask('send money')
  await file('buddy-demo://merchant/auto-01')
  await el('amount').waitFor()
  const clean=(await el('amount').inputValue())===''
  await click('close')
  return [name,calls.slice(n).filter(x=>x==='/api/prepare').length,calls.slice(n).filter(x=>x==='/api/confirm').length,clean]
 })
 await check('Hinglish fixed total mismatch before approval',{lang:'mix',paise:100},[true,0],async()=>{
  const n=calls.length
  await ask('ek rupaye bhej do')
  await file('buddy-demo://merchant/cafe?paise=8500')
  await wait('title','Payment stopped')
  const result=[(await el('hint').innerText()).includes('differs'),calls.length-n]
  await click('close');return result
 })
 await check('voice-like amount via typed fallback',{lang:'hi',amount:4},[true,0],async()=>{
  const n=calls.length
  await click('auto')
  await el('amount').fill('चार रुपये भेज दो');await action()
  await wait('action','Send ₹4')
  const name=await el('title').innerText()==='Ramesh Auto'
  await click('close')
  return [name,calls.slice(n).filter(x=>x==='/api/confirm').length]
 })
}
export async function checkRepeat({check,el,wait,click,action,calls}){
 await click('labTab');await el('voice').uncheck();await click('walletTab')
 const start=async()=>{
  await click('auto');await el('amount').fill('0.50');await action()
  await wait('title','Recently paid')
 }
 await check('fresh repeat defaults to receipt, distinct order requires new consent',{previousPaise:50,windowSec:120},[true,true,true,0],async()=>{
  const n=calls.length
  await start()
  const receipt=(await el('action').innerText())==='Check receipt'
  await action();await wait('title','Payment details')
  const matched=(await el('info').innerText()).includes('₹0.50')
  await action()
  await start();await click('back');await wait('action','Send ₹0.50')
  const same=await el('title').innerText()==='Ramesh Auto'
  await click('close')
  return [receipt,matched,same,calls.slice(n).filter(x=>x==='/auth/approve'||x==='/api/confirm').length]
 })
}
