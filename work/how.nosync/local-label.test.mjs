import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {makeRecognizer} from './local-label.mjs'

const path=process.env.CARTON_REFERENCE || new URL('../../work/live.nosync/carton.png',import.meta.url)
const carton=await readFile(path).catch(e=>{if(e.code!=='ENOENT')throw e})
test('reference image only: resized recompressions match and altered subjects abstain',
  {skip:!carton && 'Provide CARTON_REFERENCE pointing to the reviewed carton PNG'},async t=>{
  const recognize=await makeRecognizer(carton)
  const image=()=>sharp(carton).flatten({background:'#fff'})
  const cover=await sharp({create:{width:230,height:455,channels:3,background:'white'}}).png().toBuffer()
  for(const [label,buffer,expected] of [
    ['normal',await image().jpeg({quality:78}).toBuffer(),'milk'],
    ['small',await image().resize(200).jpeg({quality:60}).toBuffer(),'milk'],
    ['mirrored',await image().flop().jpeg().toBuffer(),'unknown'],
    ['same sidebar, no carton',await image().composite([{input:cover,left:78,top:24}]).jpeg().toBuffer(),'unknown'],
    ['wrong hue',await image().modulate({hue:110}).jpeg().toBuffer(),'unknown']
  ]){
    const r=await recognize(buffer)
    t.diagnostic(label+' RMSE '+r.rmse.toFixed(2)+' in '+r.elapsedMs.toFixed(2)+' ms')
    assert.equal(r.category,expected)
    assert.equal(r.sku,expected==='milk'?'amul':null)
  }
})
test('invalid inputs abstain and bad reference fails',async()=>{
  await assert.rejects(makeRecognizer(Buffer.alloc(0)))
  const solid=async color=>sharp({create:{width:150,height:150,channels:3,background:color}}).jpeg().toBuffer()
  const recognize=await makeRecognizer(await solid('white'))
  for(const image of [null,Buffer.from([255,216,0]),await solid('navy')]){
    const result=await recognize(image)
    assert.equal(result.category,'unknown')
    assert.equal(result.sku,null)
  }
})
