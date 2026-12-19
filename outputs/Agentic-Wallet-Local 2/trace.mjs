// Per-run instrumentation. Never log input images, prompts, keys or approval tokens.
import {AsyncLocalStorage} from 'node:async_hooks'
const traces=new AsyncLocalStorage()
const mem=()=>{const {rss,heapUsed,external}=process.memoryUsage();return {rss,heapUsed,external}}
export const trace=(record,fn)=>traces.run(record,fn)
export function phase(name){
 const log=traces.getStore()
 if(!log)return ()=>{}
 const before=mem(),t=performance.now()
 let peak=before.rss
 const sample=setInterval(()=>{peak=Math.max(peak,process.memoryUsage.rss())},4)
 return ()=>{clearInterval(sample);const ms=performance.now()-t,after=mem()
 log.push({name,ms,before,after,sampledPeakRSS:Math.max(peak,after.rss)})}
}
export async function timed(name,fn){const done=phase(name);try{return await fn()}finally{done()}}
