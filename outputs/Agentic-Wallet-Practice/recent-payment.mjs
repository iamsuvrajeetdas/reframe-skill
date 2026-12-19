// Review an accidental new purchase independently of same-ID replay protection.
// The server supplies a wallet-scoped, newest-first list of confirmed payments.
export function recentDebit(receipts,order,now){
 if(order.invoice||!['auto-01','cafe'].includes(order.merchant))return null
 return receipts.find(r=>r.merchant===order.merchant&&r.amount===order.amount&&
  Number.isSafeInteger(r.at)&&now>=r.at&&now-r.at<120000)??null
}
export function repeatAccepted(order,attempt){
 return order.repeatOf===attempt.repeatOf
}
