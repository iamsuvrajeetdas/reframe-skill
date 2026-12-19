// Private wallet questions are answered against the saved snapshot only.
export function answer(input,d,hi=false,now=Date.now()){
 const q=input.toLowerCase().trim(),s=d.state,p=d.pending
 const m=a=>'₹'+(a/100).toLocaleString('en-IN')
 const day=t=>Math.floor((t+19800000)/86400000)
 const choose=(a,b)=>hi?b:a
 if(!s)return choose('Balance unavailable.','बैलेंस उपलब्ध नहीं है।')
 const when=new Date(d.syncedAt).toLocaleString(hi?'hi-IN':'en-IN',{hour:'numeric',minute:'2-digit',day:'numeric',month:'short'})
 const pending=p?choose(' Pending: '+m(p.amount)+'.',' लंबित राशि '+m(p.amount)+'।'):''
 if(/pin|otp|password|पासवर्ड|पिन|ओटीपी/.test(q))return choose('Please keep private codes out of wallet questions.','कृपया निजी कोड साझा न करें।')
 const past=/yesterday|कल|\bkal\b/.test(q)
 if(!past&&/balance|remaining|left|bacha|bache|बचा|बाकी|बैलेंस/.test(q)){
  const estimate=p&&p.merchant!=='fund'?choose(' Estimated remaining '+m(s.balance-p.amount)+'.',' अनुमानित शेष '+m(s.balance-p.amount)+'।'):''
  return choose('Last confirmed '+m(s.balance)+' at '+when+'.',when+' पर बैलेंस '+m(s.balance)+' था।')+pending+estimate
 }
 if(/spend|spent|paid|fare|auto|coffee|café|cafe|kharch|diya|दिए|दिया|ऑटो|खर्च|कॉफी|yesterday|कल/.test(q)){
  const kind=/auto|ऑटो/.test(q)?'auto-01':/coffee|cafe|café|कॉफी/.test(q)?'cafe':null
  const rows=s.receipts.filter(r=>day(r.at)===day(now)-Number(past)&&(!kind||kind===r.merchant))
  if(rows.length){
   const total=m(rows.reduce((sum,r)=>sum+r.amount,0))
   return choose('Recorded payments: '+total+' across '+rows.length+' transaction(s).',rows.length+' भुगतान में कुल '+total+' खर्च हुए।')+pending
  }
  return choose('I have no matching payments on record.','ऐसा कोई भुगतान दर्ज नहीं है।')+pending
 }
 return choose('Ask about your balance, auto fares or café spending.','बैलेंस, ऑटो किराया या कॉफी का खर्च पूछें।')
}
