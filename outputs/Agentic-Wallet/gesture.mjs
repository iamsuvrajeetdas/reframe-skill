// One recognizer per device. Consume raw button edges OR host-classified
// gestures, never both. Times are measured on the companion's monotonic clock.
export function gestures(bridge,emit,{clock=()=>performance.now(),schedule=setTimeout,clear=clearTimeout}={}){
 let turn=null,pressed=null,timer=null,stamp=0,second=false,epoch=0
 function reset(){
  epoch++
  if(timer!==null)clear(timer)
  turn=null;pressed=null;timer=null;second=false
 }
 function send(kind){
  const id=turn
  reset()
  if(id)emit(bridge.event(kind,id))
 }
 return {
  arm(id){
   const response=bridge.event('readback_finished',id)
   if(response.action==='armed'){reset();turn=id}
   return response
  },
  down(id){
   if(!turn||turn!==id||pressed!==null)return
   pressed=clock()
   if(timer!==null){
     clear(timer);timer=null;epoch++
     if(pressed-stamp>350)return send('cancel')
     second=true
   }
  },
  up(id){
   if(!turn||turn!==id||pressed===null)return
   const now=clock()
   if(now-pressed<25||now-pressed>600)return send('cancel')
   pressed=null
   if(second)return send('double')
   stamp=now
   const current=++epoch
   timer=schedule(()=>{
     if(current!==epoch)return
     const elapsed=clock()-stamp
     send(elapsed>=350&&elapsed<=650?'single':'cancel')
   },350)
  },
  disconnect(){send('disconnect')},
  cancel(){send('cancel')}
 }
}
