// Local operator only. Never expose this as a wallet API.
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {existsSync} from 'node:fs'
export function setPause(file,command){
 if(!existsSync(file)||!['pause','resume'].includes(command))throw Error('Select an existing test database and pause or resume')
 const db=new DatabaseSync(file)
 try{
   db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE')
   const changes=db.prepare('UPDATE operator_pause SET paused=? WHERE id=1').run(Number(command==='pause')).changes
   if(changes!==1)throw Error('Missing operator policy')
   if(command==='pause')db.exec('UPDATE events SET token=NULL WHERE at IS NULL')
   db.exec('COMMIT')
 }finally{db.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 setPause(process.argv[2],process.argv[3])
 console.log('Local test wallet command completed',process.argv[3])
}
