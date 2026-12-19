// Read-only recognition. A QR label is not verified seller identity.
// Return no raw address, URL, notes, transaction reference or executable action.
const unsafe = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\uFFFD]/u
// Recognize a conservative subset. Metadata never grants authority or changes the amount.
const supported=new Set(['pa','pn','am','cu','mc','tid','tr','tn','mode','orgid','purpose','sign','category','ver','mid','msid','mtid','qrmedium','qrcode','qrver','qrtype','qrts','qrid','aid','sid','storeid','merchantid','terminalid'])
const nested=/(?:%[0-9a-f]{2}|[?&#;]\s*[a-z0-9_.-]+\s*=|[a-z]+:\/\/|\bwww\.|\b(?:javascript|data|intent|upi|paytmmp):)/i
// An extra warning for common misleading claims. It cannot verify a payee.
// All external codes stay non-executable, including unfamiliar wording or scripts.
const suspect=/\b(?:(?:bank|upi|kyc|npci|paytm)\W+verified|verified\W+(?:merchant|by|account)|(?:share|enter|send|tell|give|type)\W+(?:your\W+)?(?:upi\W+)?(?:pin|otp|password)|(?:payment|transaction)\W+(?:successful|complete|received|approved)|(?:claim|get|collect|receive|scan\W+for)\W+(?:(?:a|your)\W+)?(?:refund|cashback|reward))\b/iu
const invalid = () => ({kind:'invalid_upi'})
const decode = value => decodeURIComponent(value.replaceAll('+',' '))

export function parseUPI(text) {
  if(typeof text!=='string') return null
  let s=text.trim()
  if(!/^(?:upi|paytm(?:mp)?)(?::|%3a)/i.test(s)){
    if(!/^https?:\/\//i.test(s)||s.length>8192) return null
    try {
      const url=new URL(s)
      if(!url.username&&!url.password&&/(^|\.)paytm\.(com|me|in)$/i.test(url.hostname))
        return {kind:'paytm_link'}
    } catch { /* Unrelated QR */ }
    return null
  }
  if(/^paytm/i.test(s)) return {kind:'paytm_link'}
  if(s.length>8192||unsafe.test(text)) return invalid()
  try {
    // Unwrap a whole encoded URI only. Split fields before decoding individual values.
    if(/^upi%3a/i.test(s)) s=decodeURIComponent(s)
    const match=/^upi:\/\/pay\/?\?([^#]+)$/i.exec(s)
    if(!match||unsafe.test(s))return invalid()
    const fields=new Map()
    for(const entry of match[1].split('&')){
      const i=entry.indexOf('=')
      if(i<1)return invalid()
      const key=decode(entry.slice(0,i)).toLowerCase()
      const value=decode(entry.slice(i+1))
      if(!supported.has(key)||fields.has(key)||unsafe.test(value)||nested.test(value))return invalid()
      fields.set(key,value)
    }
    const address=/^([a-z0-9][a-z0-9._-]{0,127})@([a-z0-9][a-z0-9.-]{0,63})$/i.exec(fields.get('pa')??'')
    if(!address||address[1].includes('..')||address[1].endsWith('.')||address[2].split('.').some(x=>!x||x.startsWith('-')||x.endsWith('-')))return invalid()
    if(fields.has('cu')&&!/^inr$/i.test(fields.get('cu')))return invalid()
    const name=(fields.get('pn')??'').normalize('NFC').trim().replace(/ +/g,' ')
    if(name.length>120||/[<>@₹=\\]|\b(?:INR|RS\.?)\s*\d|\b[a-z0-9-]+\.(?:com|org|in|net|me|io)\b/i.test(name.normalize('NFKC')))return invalid()
    for(const line of [name,fields.get('tn')??'']){
      if(suspect.test(line.normalize('NFKC')))return {kind:'misleading_upi'}
    }
    let amount=null
    if(fields.has('am')){
      const parts=/^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(fields.get('am'))
      if(!parts)return invalid()
      amount=Number(parts[1])*100+Number((parts[2]??'').padEnd(2,'0'))
      if(!Number.isSafeInteger(amount)||amount<=0)return invalid()
    }
    const prefix=address[1].length>1?address[1][0]:''
    return {kind:'upi',name,address:prefix+'***@'+address[2].toLowerCase(),amount}
  } catch { return invalid() }
}
