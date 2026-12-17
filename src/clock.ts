// A local calendar and an analog clock, opened from the notification area.
export function desktopClock(){
  const el=(id:string)=>document.getElementById(id)!
  const button=el('clock'), panel=el('calendar')
  const dial=el('dial'), days=el('days')
  const timeOptions:Intl.DateTimeFormatOptions={hour:'2-digit',minute:'2-digit',hourCycle:'h23'}
  const clockFormat=new Intl.DateTimeFormat([],timeOptions)
  const seconds=new Intl.DateTimeFormat([],{...timeOptions,second:'2-digit'})
  const longDate=new Intl.DateTimeFormat('en-GB',{dateStyle:'full'})
  const monthLabel=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric'})
  const shortDate=new Intl.DateTimeFormat('de-CH',{day:'2-digit',month:'2-digit',year:'numeric'})
  let month=new Date(), lastDate=''
  let timer:number|undefined

  function drawMonth(){
    days.replaceChildren()
    const now=new Date()
    el('month-title').textContent=monthLabel.format(month)
    el('today').textContent=longDate.format(now)
    for(const label of ['Mo','Tu','We','Th','Fr','Sa','Su']){
      const cell=document.createElement('strong')
      cell.textContent=label
      days.append(cell)
    }
    const first=new Date(month.getFullYear(),month.getMonth(),1)
    const start=1-(first.getDay()+6)%7
    for(let i=0;i<42;i++){
      const day=new Date(month.getFullYear(),month.getMonth(),start+i)
      const cell=document.createElement('span')
      cell.textContent=String(day.getDate())
      if(day.getMonth()!==month.getMonth())cell.className='outside'
      if(day.toDateString()===now.toDateString())cell.setAttribute('aria-current','date')
      days.append(cell)
    }
  }
  function tick(){
    window.clearTimeout(timer)
    const now=new Date()
    el('time').textContent=clockFormat.format(now)
    if(lastDate!==now.toDateString()){
      lastDate=now.toDateString()
      el('date').textContent=shortDate.format(now)
      button.title=longDate.format(now)
      if(!panel.hidden)drawMonth()
    }
    if(!panel.hidden){
      const sec=now.getSeconds(), min=now.getMinutes()+sec/60
      dial.style.setProperty('--hour',String(now.getHours()*30+min*.5)+'deg')
      dial.style.setProperty('--minute',String(min*6)+'deg')
      dial.style.setProperty('--second',String(sec*6)+'deg')
      el('local-clock').textContent=seconds.format(now)
    }
    timer=window.setTimeout(tick,(panel.hidden?60000-now.getSeconds()*1000:1000)-now.getMilliseconds()+12)
  }
  const hide=()=>{
    if(panel.hidden)return
    panel.hidden=true
    button.setAttribute('aria-expanded','false')
    tick()
  }
  const move=(by:number)=>{
    month=new Date(month.getFullYear(),month.getMonth()+by,1)
    drawMonth()
  }
  el('back-month').onclick=()=>move(-1)
  el('next-month').onclick=()=>move(1)
  el('today').onclick=()=>{month=new Date();drawMonth()}
  button.onclick=()=>{
    if(!panel.hidden)return hide()
    panel.hidden=false
    month=new Date()
    button.setAttribute('aria-expanded','true')
    drawMonth()
    tick()
  }
  for(let i=1;i<=12;i++){
    const mark=document.createElement('span')
    mark.textContent=String(i)
    const angle=i*Math.PI/6
    mark.style.left=(50+38*Math.sin(angle))+'%'
    mark.style.top=(50-38*Math.cos(angle))+'%'
    dial.append(mark)
  }
  tick()
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
  return {hide,hidden:()=>panel.hidden}
}
