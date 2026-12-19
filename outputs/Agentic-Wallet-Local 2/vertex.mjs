// Create once per discovery. The ADC bearer token remains inside the closure.
// https://cloud.google.com/vertex-ai/generative-ai/docs/grounding/grounding-with-google-search
import {execFile as runFile} from 'node:child_process'
import {promisify} from 'node:util'

export async function vertexOptions({
  project,region='us-central1',model=process.env.GEMINI_MODEL || 'gemini-3.6-flash',
  signal,fetch:dispatch=globalThis.fetch,execFile=promisify(runFile)
}={}) {
  if (typeof project !== 'string' || !/^(?:[a-z][a-z0-9-]{4,28}[a-z0-9]|[0-9]{6,20})$/.test(project))
    throw Error('Invalid Vertex project')
  if (typeof region !== 'string' || !/^(?:global|[a-z]{2,20}-[a-z]{2,20}[1-9][0-9]?)$/.test(region))
    throw Error('Invalid Vertex location')
  if (typeof model !== 'string' || !/^gemini-[a-z0-9][a-z0-9.-]{0,90}$/.test(model))
    throw Error('Invalid Vertex model')
  const host = region==='global' ? 'aiplatform.googleapis.com' : region+'-aiplatform.googleapis.com'
  const endpoint = 'https://'+host+'/v1/projects/'+project+'/locations/'+region+'/publishers/google/models/'+model+':generateContent'
  const expected = 'https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent'
  let token
  try {
    signal?.throwIfAborted()
    const result = await execFile('gcloud',['auth','application-default','print-access-token'],{
      timeout:8000,maxBuffer:65536,signal,shell:false,encoding:'utf8',
      env:{...process.env,CLOUDSDK_CORE_DISABLE_PROMPTS:'1'}
    })
    token = result.stdout.trim()
    if (!/^[A-Za-z0-9._~+/-]+=*$/.test(token)) throw Error()
  } catch {
    throw Error(signal?.aborted ? 'Vertex request cancelled' : 'Vertex application default credentials unavailable')
  }
  return {
    model,key:'vertex-adc',
    async fetch(url,init) {
      if (url!==expected || init?.method!=='POST') throw Error('Unexpected Vertex request')
      let body
      try { body=JSON.parse(init.body) } catch { throw Error('Invalid Vertex request') }
      if (body?.tools) {
        if (JSON.stringify(body.tools)!=='[{"google_search":{}}]') throw Error('Unexpected Vertex tool')
        body.tools=[{googleSearch:{}}]
      }
      try {
        const active = signal && init.signal ? AbortSignal.any([signal,init.signal]) : signal ?? init.signal
        active?.throwIfAborted()
        return await dispatch(endpoint,{
          method:'POST',redirect:'error',signal:active,
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,'X-Goog-User-Project':project},
          body:JSON.stringify(body)
        })
      } catch { throw Error('Vertex request failed') }
    }
  }
}
