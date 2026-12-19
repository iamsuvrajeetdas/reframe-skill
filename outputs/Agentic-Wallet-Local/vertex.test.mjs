import test from 'node:test'
import assert from 'node:assert/strict'
import {vertexOptions} from './vertex.mjs'
import {discover} from './gemini.mjs'
const model='gemini-3.6-flash'
const expected='https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent'
const fake={project:'demo-123',model,execFile:async()=>({stdout:'sample.token\n'}),fetch:async()=>{throw Error('Unexpected dispatch')}}
const input={mime:'image/jpeg',data:'YQ==',budget:15000}
test('regional ADC discovery isolates images from Google Search and replaces headers',async()=>{
  const calls=[],commands=[]
  const options=await vertexOptions({...fake,execFile:async(...args)=>{
    commands.push(args)
    return {stdout:'sample.token\n'}
  },fetch:async(url,init)=>{
    calls.push({url,init})
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:calls.length===1?'"milk"':'Check the pack size.'}]},
      groundingMetadata:{webSearchQueries:['milk'],groundingChunks:[{web:{uri:'https://example.com/milk'}}]}}]})
  }})
  assert.equal(commands.length,1)
  assert.deepEqual(commands[0].slice(0,2),['gcloud',['auth','application-default','print-access-token']])
  assert.equal(commands[0][2].shell,false)
  assert.equal(commands[0][2].env.CLOUDSDK_CORE_DISABLE_PROMPTS,'1')
  const result=await discover(input,options)
  assert.equal(result.category,'milk')
  assert.doesNotMatch(JSON.stringify({options,result}),/sample.token/)
  assert.equal(calls.length,2)
  for (const {url,init} of calls) {
    assert.equal(url,'https://us-central1-aiplatform.googleapis.com/v1/projects/demo-123/locations/us-central1/publishers/google/models/'+model+':generateContent')
    assert.equal(init.redirect,'error')
    assert.deepEqual(init.headers,{'Content-Type':'application/json',Authorization:'Bearer sample.token','X-Goog-User-Project':'demo-123'})
    assert.doesNotMatch(init.body,/15000|sample.token/)
  }
  const [vision,search]=calls.map(c=>JSON.parse(c.init.body))
  assert.equal(vision.contents[0].parts[1].inlineData.data,input.data)
  assert.equal(vision.tools,undefined)
  assert.deepEqual(search.tools,[{googleSearch:{}}])
  assert.doesNotMatch(calls[1].init.body,/inlineData|YQ==/)
})
test('global endpoint accepts only the expected upstream URL and tool',async()=>{
  const calls=[]
  const opts=await vertexOptions({...fake,region:'global',fetch:async url=>calls.push(url)})
  const init={method:'POST',body:'{}'}
  await assert.rejects(opts.fetch(expected+'?key=x',init),/Unexpected/)
  await assert.rejects(opts.fetch('https://example.org/',init),/Unexpected/)
  await assert.rejects(opts.fetch(expected,{...init,body:'{"tools":[{"other":{}}]}'}),/Unexpected/)
  await opts.fetch(expected,init)
  assert.deepEqual(calls,['https://aiplatform.googleapis.com/v1/projects/demo-123/locations/global/publishers/google/models/'+model+':generateContent'])
})
test('reject invalid configuration and pre-cancel before invoking gcloud',async()=>{
  let commands=0
  for (const override of [{project:'a/../bad'},{region:'us-central1.bad.org'},{model:'gemini-../'},{signal:AbortSignal.abort()}])
    await assert.rejects(vertexOptions({...fake,...override,execFile:async()=>{commands++}}))
  assert.equal(commands,0)
})
test('redacts token, CLI and network errors',async()=>{
  for(const execFile of [async()=>{throw Error('sample.token')},async()=>({stdout:'sample.token\nother'})])
    await assert.rejects(vertexOptions({...fake,execFile}),{message:'Vertex application default credentials unavailable'})
  const opts=await vertexOptions({...fake,fetch:async()=>{throw Error('sample.token')}})
  await assert.rejects(opts.fetch(expected,{method:'POST',body:'{}'}),{message:'Vertex request failed'})
})
