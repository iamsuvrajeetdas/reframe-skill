import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveMerchant} from './public/merchant.js'

test('only exact active demo merchant IDs resolve to directory names',()=>{
  assert.deepEqual(resolveMerchant('auto-01'),{id:'auto-01',name:'Ramesh Auto'})
  assert.deepEqual(resolveMerchant('cafe'),{id:'cafe',name:'Station Café'})
  for (const id of ['auto-02','CAFE',' cafe','cafe ','','personal',null,undefined,1])
    assert.equal(resolveMerchant(id),null)
})
test('raw payment payloads and self-declared merchant status are never accepted',()=>{
  for (const payload of ['upi://pay?pa=person@example','person@example','buddy-demo://merchant/cafe',
    'cafe?active=true',{id:'cafe',active:true,domestic:true},['auto-01']])
    assert.equal(resolveMerchant(payload),null)
})
test('a modified result does not change the next directory lookup',()=>{
  const row=resolveMerchant('auto-01')
  row.name='Somebody Else'
  assert.equal(resolveMerchant('auto-01').name,'Ramesh Auto')
})
