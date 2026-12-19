import test from 'node:test'
import assert from 'node:assert/strict'
import {answer} from './public/assistant.js'
test('offline and mixed-language wallet questions',()=>{
 const now=Date.now()
 const d={state:{balance:34000,receipts:[{at:now,amount:16000,merchant:'auto-01'}]},pending:{amount:8500,merchant:'cafe'},syncedAt:now}
 assert.match(answer('Kitna bacha?',d),/₹255/)
 assert.match(answer('ऑटो पर कितना खर्च हुआ',d,true),/₹160/)
 assert.match(answer('Yesterday?',d),/no matching/)
 assert.doesNotMatch(answer('PIN 4321',d),/4321/)
})
