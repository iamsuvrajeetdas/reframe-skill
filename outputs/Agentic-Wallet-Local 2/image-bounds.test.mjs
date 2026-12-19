import {test} from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {readFile} from './public/senses.js'
for(const format of ['png','jpeg','webp']){
 test('major | '+format+' phone image requests a 1600px working bitmap',async()=>{
  const input=await sharp({create:{width:2048,height:1024,channels:3,background:'white'}})[format]().toBuffer()
  let options
  globalThis.createImageBitmap=async(f,o)=>{options=o;throw Error('simulated end of decode')}
  try{
   await readFile(new Blob([input]))
   assert.equal(options.resizeWidth,1600)
   assert.equal(options.resizeHeight,800)
  }finally{delete globalThis.createImageBitmap}
 })
 test('blocker | '+format+' oversized dimensions stop before browser decode',async()=>{
  const input=await sharp({create:{width:8300,height:24,channels:3,background:'white'}})[format]().toBuffer()
  let started=false
  globalThis.createImageBitmap=async()=>{started=true;throw Error()}
  try{
   assert.deepEqual(await readFile(new Blob([input])),{kind:'oversized'})
   assert.equal(started,false)
  }finally{delete globalThis.createImageBitmap}
 })
}
