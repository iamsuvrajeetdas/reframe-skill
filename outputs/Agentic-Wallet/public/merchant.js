// Offline demo directory. Only these active domestic merchant accounts exist.
// Input is an opaque merchant ID from the strict demo QR parser. Ignore any
// proposed payee name, verification or account status in scanned content.
// In production, replace this lookup with authenticated provider resolution.
// Require a current active domestic merchant account and bind its verified
// identity to the amount shown for consent. Recheck before settlement.
export function resolveMerchant(merchantId) {
  switch (merchantId) {
    case 'auto-01': return {id:'auto-01', name:'Ramesh Auto'}
    case 'cafe': return {id:'cafe', name:'Station Café'}
    default: return null
  }
}

// Only the printed café sample embeds a trusted fixed total. Other fixed
// prices require a one-use, server-issued demo invoice.
export function isDemoFixedAmount(merchantId, amount) {
  return merchantId === 'cafe' && amount === 8500
}
