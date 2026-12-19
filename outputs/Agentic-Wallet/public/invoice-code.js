// An invoice QR carries only an opaque lookup key. It cannot supply an
// account, amount, endpoint or payee label.
export function invoiceKey(text){
 if(typeof text!=='string'||text.length!==57)return null
 return /^buddy-demo:\/\/invoice\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.exec(text)?.[1]??null
}
