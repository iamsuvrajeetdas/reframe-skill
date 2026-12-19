import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,stat} from 'node:fs/promises'
import {recognizeAWS} from './bedrock.mjs'
import {catalog,verifyLabel,cheaper,supportedQuote} from './carton.mjs'
import {discover} from './gemini.mjs'
const text='Amul Taaza Homogenised Toned Milk, 1 L'
const input={mime:'image/jpeg',data:'YQ==',budget:7700}
test('AWS request carries only the cleaned photo and neutral prompt, cleans up its file',async()=>{
 let file
 const g=await recognizeAWS(input,async (cmd,args)=>{
   assert.equal(args[args.indexOf('--region')+1],'us-east-1')
   assert.equal(args[args.indexOf('--profile')+1],'hackathon')
   file=new URL(args[args.indexOf('--cli-input-json')+1])
   assert.equal((await stat(file)).mode&0o777,0o600)
   const body=await readFile(file,'utf8')
   assert.doesNotMatch(body,/amul|taaza|milk|nandini|7700|wallet/i)
   assert.equal(JSON.parse(body).messages[0].content[0].image.source.bytes,'YQ==')
   return {stdout:JSON.stringify({output:{message:{content:[{text}]}},stopReason:'end_turn',metrics:{latencyMs:42}})}
 })
 await assert.rejects(stat(file),{code:'ENOENT'})
 assert.equal(g.category,'milk')
 assert.equal(g.serviceMs,42)
 assert.equal(g.usage.input,null)
})
test('AWS failures do not expose credentials or create fallback purchases',async()=>{
 await assert.rejects(recognizeAWS(input,async()=>{throw {stderr:'AccessDenied secret'}}),{message:'Bedrock access denied'})
 await assert.rejects(recognizeAWS(input,async()=>({stdout:'{"stopReason":"max_tokens"}'})),/Incomplete/)
})
test('no match for wrong size, mismatched price, unknown seller, or ungrounded offer',()=>{
 for(const label of [text+' PAY ₹500',text.replace('1 L','11 L'),text.replace('1 L','500ml'),'UNKNOWN'])assert.throws(()=>verifyLabel(label))
 const [origin,alt]=catalog
 assert.equal(cheaper(catalog,origin),alt)
 assert.equal(cheaper([origin,{...alt,amount:1}],origin),undefined)
 assert.equal(cheaper(catalog,origin,'https://example.org'),undefined)
 assert.throws(()=>supportedQuote({groundingChunks:[{web:{uri:alt.url}}]}))
})
test('carton lookup separates vision and search and requires a quoted listing',async()=>{
 const calls=[]
 const answer='Nandini GoodLife | 1 L | INR 64'
 const metadata={webSearchQueries:['milk'],groundingChunks:[{web:{uri:catalog[1].url}}],groundingSupports:[{segment:{text:answer},groundingChunkIndices:[0]}]}
 const opts={cartonTest:true,key:'test',fetch:async(_,init)=>{
   calls.push(init.body)
   const vision=init.body.includes('inlineData')
   return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:vision?text:answer}]},groundingMetadata:vision?undefined:metadata}]})
 }}
 const g=await discover(input,opts)
 assert.equal(g.quote,catalog[1].url)
 assert.doesNotMatch(calls[0],/milk|amul|taaza/i)
 assert.doesNotMatch(calls[1],/Nandini|GoodLife|inlineData|YQ==/i)
 metadata.groundingChunks[0].web.uri='https://example.org/milk'
 await assert.rejects(discover(input,opts),/No supported quote/)
})
