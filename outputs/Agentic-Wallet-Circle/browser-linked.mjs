// Real local application and WebAuthn virtual authenticator. No real account input.
export async function bankFlow({check,click,el,action,wait,p}){
 const request=(path,fields={})=>p.evaluate(async([path,fields])=>{
  const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(fields)})
  const body=await r.json()
  return {code:r.status,ok:body.ok,linked:body.linked,status:body.status,masked:body.masked}
 },[path,fields])
 const randomId=()=>p.evaluate(()=>crypto.randomUUID())
 const cannotLoad=async()=> (await request('/auth/approve',{merchant:'fund',id:await randomId(),amount:5000})).code===400
 await check('Unlinked top-up blocked',{testOnly:true},true,cannotLoad)
 await check('Link needs passkey and leaves wallet unchanged',{scope:'test account'},[false,false,'₹263'],async()=>{
  const forged=await request('/api/link',{id:await randomId(),assertion:{}})
  return [forged.ok,(await request('/api/account')).linked,await el('balance').innerText()]
 })
 await check('Review test bank, cancel with no consent',{},false,async()=>{
  await click('add');await wait('action','Link test bank');await click('close')
  return (await request('/api/account')).linked
 })
 await check('Link with separate passkey before adding credits',{},[true,'•••• 4242','₹263'],async()=>{
  await click('add');await wait('action','Link test bank');await action();await wait('title','Add credits')
  const a=await request('/api/account')
  return [a.linked,a.masked,await el('balance').innerText()]
 })
 await check('Reject oversized top-up before consent',{paise:50001},400,async()=>
  (await request('/auth/approve',{merchant:'fund',id:await randomId(),amount:50001})).code)
 await check('top up',{rupees:50},'₹313',async()=>{
  await el('amount').fill('50');await action();await action();await wait('title','Credits added');await action()
  return wait('balance','₹313')
 })
 await check('Unlink by passkey and prevent new loads without affecting wallet',{},[false,true,'₹313'],async()=>{
  await click('add');await wait('back','Unlink');await click('back');await wait('action','Confirm unlink');await action()
  await wait('title','Test bank unlinked');await action()
  return [(await request('/api/account')).linked,await cannotLoad(),await el('balance').innerText()]
 })
}
