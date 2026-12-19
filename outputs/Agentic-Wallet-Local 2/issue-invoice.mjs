// Run beside the demo server. Only the operator can access this CLI.
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync,mkdirSync} from 'node:fs'
import QRCode from 'qrcode'
import {setupInvoices,createInvoice} from './invoice.mjs'
import {resolveMerchant} from './public/merchant.js'
process.umask(0o077)
const [merchant,amountText]=process.argv.slice(2)
const parts=/^(\d{1,4})(?:\.(\d{1,2}))?$/.exec(amountText??'')
const amount=parts?Number(parts[1])*100+Number((parts[2]??'').padEnd(2,'0')):0
if(!resolveMerchant(merchant)||amount<1||amount>100000)throw Error('Use node issue-invoice.mjs cafe 73.25 or node issue-invoice.mjs auto-01 160')
const db=new DatabaseSync(process.env.DB_PATH||'bpay-local.sqlite')
try{
 setupInvoices(db)
 const {code,expires}=createInvoice(db,merchant,amount)
 const png=await QRCode.toBuffer(code,{width:512,margin:5,errorCorrectionLevel:'M'})
 mkdirSync('runs',{recursive:true})
 const filename='runs/bill-'+Date.now()+'.png'
 writeFileSync(filename,png,{flag:'wx'})
 console.log('Demo credits only ·',resolveMerchant(merchant).name,'₹'+(amount/100).toFixed(2),'· expires',new Date(expires).toLocaleTimeString(),'·',filename)
}finally{db.close()}
