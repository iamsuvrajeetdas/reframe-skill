import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const input=process.argv[2]?resolve(process.argv[2]):undefined
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
function run(command,args){
 const r=spawnSync(command,args,{stdio:'inherit',env:{...process.env,ITERATION:process.env.ITERATION||'submission'}})
 if(r.status!==0)process.exit(r.status||1)
}
if(['@simplewebauthn/server','@simplewebauthn/browser','sharp','qrcode','playwright'].some(x=>!existsSync('node_modules/'+x+'/package.json')))run('npm',['ci','--no-audit','--no-fund'])
run(process.execPath,['eval.mjs',...(input?[input]:[])])
run(process.execPath,['eval-voice.mjs'])
run(process.execPath,['browser-eval.mjs'])
run(process.execPath,['track-eval.mjs'])
run(process.execPath,['offline-eval.mjs'])
run(process.execPath,['qr-readiness.mjs'])
run(process.execPath,['autopay-eval.mjs'])
run(process.execPath,['circle-eval.mjs'])
