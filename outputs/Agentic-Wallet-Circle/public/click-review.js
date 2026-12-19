// Browser click is emitted after pointer release and supports keyboard activation.
// Consume click pairs here, never attach a second dblclick or payment listener.
export function reviewClicks({action,details,valid,confirm,explain,expired,
  page=document,clock=()=>performance.now(),schedule=setTimeout,clear=clearTimeout}){
  let phase='ready',timer=null,epoch=0,release=0
  function disarm(){
    epoch++
    if(timer!==null)clear(timer)
    timer=null
  }
  function cancel(){
    disarm()
    phase='closed'
    for(const [target,event,fn] of handlers)target.removeEventListener(event,fn,true)
  }
  function check(){
    if(phase==='closed')return false
    if(page.hidden){cancel();return false}
    if(valid())return true
    cancel();expired();return false
  }
  function reset(){
    if(phase==='pending'||phase==='second'){disarm();phase='ready'}
  }
  function down(event){
    if(event.type==='keydown'&&event.repeat&&event.target===action){
      event.preventDefault();reset();return
    }
    if(phase!=='pending')return
    const activation=event.type!=='keydown'||event.key==='Enter'||event.key===' '
    if(event.target!==action||!activation){reset();return}
    // A second press during the waiting period must prevent the first payment
    // even if the second release comes later than 350 ms.
    disarm();phase='second'
  }
  function expand(){
    if(phase==='reading'||!check())return
    disarm();phase='reading'
    const current=epoch
    explain(()=>{
      if(current!==epoch||phase!=='reading'||!check())return
      phase='ready'
    })
  }
  function click(event){
    if(!check()||phase==='reading')return
    if(phase==='pending'||phase==='second')return expand()
    if(event.detail>1)return expand()
    phase='pending';release=clock()
    const current=++epoch
    timer=schedule(()=>{
      if(current!==epoch||phase!=='pending'||!check())return
      const delay=clock()-release
      cancel()
      if(delay<350||delay>650)return expired()
      confirm()
    },350)
  }
  function visibility(){if(page.hidden)cancel()}
  const handlers=[[page,'visibilitychange',visibility],[page,'pointerdown',down],
    [page,'keydown',down],[page,'pointercancel',reset],[action,'click',click],[details,'click',expand]]
  for(const [target,event,fn] of handlers)target.addEventListener(event,fn,true)
  return cancel
}
