import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {labelPrompt,verifyLabel} from './carton.mjs'
export const modelId='amazon.nova-lite-v1:0'
export async function recognizeAWS({data,mime,signal},invoke=promisify(execFile),record=()=>{}){
 if(mime!=='image/jpeg'||!data||data.length>1400000)throw Error('Expected cleaned JPEG')
 signal?.throwIfAborted()
 const dir=await mkdtemp(join(tmpdir(),'bpay-img-'))
 const file=join(dir,'request.json')
 try{
  await writeFile(file,JSON.stringify({modelId,messages:[{role:'user',content:[
    {image:{format:'jpeg',source:{bytes:data}}},{text:labelPrompt}
  ]}],inferenceConfig:{maxTokens:80,temperature:0}}),{mode:0o600})
  const measure=process.platform==='darwin'
  const cmd=['aws','bedrock-runtime','converse','--profile','hackathon','--region','us-east-1',
    '--cli-input-json','file://'+file,'--cli-binary-format','base64','--output','json','--no-cli-pager']
  const env={...process.env,AWS_MAX_ATTEMPTS:'1',AWS_IGNORE_CONFIGURED_ENDPOINT_URLS:'true'}
  for(const k of ['AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_SESSION_TOKEN','AWS_PROFILE'])delete env[k]
  const {stdout,stderr}=await invoke(measure?'/usr/bin/time':cmd[0],measure?['-l',...cmd]:cmd.slice(1),{env,signal,timeout:16500,maxBuffer:131072})
   .catch(e=>{throw Error(e.stderr?.includes('AccessDenied')?'Bedrock access denied':e.stderr?.includes('ValidationException')?'Bedrock validation failed':'Bedrock unavailable')})
  const response=JSON.parse(stdout)
  const label=response.output?.message?.content?.[0]?.text?.trim()
  const cliPeakRSS=Number(stderr?.match(/(\d+)\s+maximum resident set size/)?.[1])||null
  const {inputTokens,outputTokens}=response.usage||{}
  record({cliPeakRSS,serviceMs:response.metrics?.latencyMs??null,usage:{input:inputTokens??null,output:outputTokens??null},observed:typeof label==='string'?label.slice(0,180):null})
  if(response.stopReason!=='end_turn')throw Error('Incomplete recognition')
  return {category:verifyLabel(label),label,model:modelId,sources:[],queries:0,cliPeakRSS,
    usage:{input:inputTokens??null,output:outputTokens??null},serviceMs:response.metrics?.latencyMs??null}
 }finally{await rm(dir,{recursive:true,force:true})}
}
