import test from 'node:test'
import assert from 'node:assert/strict'
import QRCode from 'qrcode'
import sharp from 'sharp'
import * as v from './product-vision.mjs'
const tag=(identifier,confidence)=>({identifier,confidence})
const read=(words=[],tags=[])=>v.candidate({words,tags})
test('blocker · only a single supported variant with a single size can become a suggestion',()=>{
 assert.deepEqual(read(['Nandini','Good Life','1 litre']),{kind:'candidate',product:'nandini'})
 assert.deepEqual(read(['Amul Taaza','1L']),{kind:'candidate',product:'amul'})
 for(const words of [['Amul Taaza','500 ml'],['Amul Taaza','1 L','Nandini'],['Amul Taaza 1 L','500ml'],['Amul Taaza 1 litre','2 pack'],['Amul Taaza'],['Amul Gold 1 L'],['Amul Taaza 1 litre','pay now']])
  assert.notEqual(read(words).kind,'candidate')
})
test('blocker · missing size suggests a variant only, mismatched sizes are unknown',()=>{
 assert.deepEqual(read(['Amul','Taaza','Toned Milk']),{kind:'variant',product:'amul'})
 assert.deepEqual(read(['Amul Taaza 500ml']),{kind:'unknown'})
 assert.deepEqual(read(['Amul Taaza','1L','Gold']),{kind:'unknown'})
})
test('major · useful object class is a hint and never a product or raw transcript',()=>{
 assert.deepEqual(read(['person@example.invalid'],[tag('sunglasses',.9)]),{kind:'unknown'})
 assert.deepEqual(read(['summer collection'],[tag('sunglasses',.9)]),{kind:'category',category:'sunglasses'})
 for(const tags of [[],[tag('laptop',.1)],[tag('phone',.8),tag('shoe',.82)],[tag('secret',.99)]]){
  assert.deepEqual(read(['Call 555000000'],tags),{kind:'unknown'})
 }
})
test('blocker · QR and invalid bytes rejected before any recognition provider runs',async()=>{
 let calls=0
 const identify=v.createPhotoReader(async()=>{calls++;return {words:[],tags:[]}})
 const qr=await QRCode.toBuffer('https://example.invalid/pay',{width:400})
 for(const data of [qr.toString('base64'),'@@@','x'.repeat(900000)]){
  await assert.rejects(()=>identify(data))
 }
 assert.equal(calls,0)
})
test('blocker · transient image read yields a label only and refuses concurrent jobs',async()=>{
 let release
 const hold=new Promise(resolve=>{release=resolve})
 const identify=v.createPhotoReader(async()=>{await hold;return {words:['Amul Taaza 1 L'],tags:[]}})
 const data=(await sharp({create:{width:300,height:200,channels:3,background:'white'}}).jpeg().toBuffer()).toString('base64')
 const first=identify(data)
 await assert.rejects(()=>identify(data))
 release()
 assert.deepEqual(await first,{kind:'candidate',product:'amul'})
})
test('major · catalogue framing normalizes transparent edges without matching other products',async()=>{
 const src=new URL('./fixtures/carton.png',import.meta.url)
 const {readFile}=await import('node:fs/promises')
 const label=await readFile(src)
 const lookup=await v.referenceMatcher([{product:'reference-item',image:label}])
 for(const background of ['white','black']){
  const frame=await sharp(label).flatten({background}).extend({left:8,top:16,right:40,bottom:60,background:'white'}).jpeg({quality:88}).toBuffer()
  assert.equal(await lookup(frame),'reference-item')
  assert.equal(await lookup(await sharp(frame).flop().jpeg().toBuffer()),null)
  assert.equal(await lookup(await sharp(frame).modulate({hue:140}).jpeg().toBuffer()),null)
 }
})
test('blocker · lower-confidence label can name a variant but never supply its size',()=>{
 assert.deepEqual(v.candidate({words:['Amul Taaza','1 L'],uncertain:true}),{kind:'variant',product:'amul'})
 assert.deepEqual(v.candidate({words:['Nandini Good Life','1 Litre'],uncertain:true}),{kind:'variant',product:'nandini'})
 assert.deepEqual(v.candidate({words:['Amul Taaza','500 ml'],uncertain:true}),{kind:'unknown'})
})
