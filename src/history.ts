import type { DateRange, Period } from './contracts'
import './history.css'

const iso = (date: Date) => [String(date.getFullYear()).padStart(4,'0'),
  String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
const local = (value: string) => new Date(value + 'T00:00:00')
const monthTitle = new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'})
const dayTitle = new Intl.DateTimeFormat('en-US',{dateStyle:'long'})
function monthOf(date:Date, offset=0) {
  const month = new Date(date)
  month.setMonth(month.getMonth()+offset,1)
  return month
}

export function rangePicker(apply:(range:DateRange)=>void) {
  const panel = document.querySelector<HTMLDialogElement>('#history')!
  const from = panel.querySelector<HTMLInputElement>('#range-from')!
  const through = panel.querySelector<HTMLInputElement>('#range-through')!
  const info = panel.querySelector<HTMLElement>('#range-info')!
  const submit = panel.querySelector<HTMLButtonElement>('#apply-range')!
  const earlier = panel.querySelector<HTMLButtonElement>('#earlier')!
  const later = panel.querySelector<HTMLButtonElement>('#later')!
  const panes = panel.querySelectorAll<HTMLElement>('.range-months section')
  const shortcuts = panel.querySelectorAll<HTMLButtonElement>('[data-span]')
  let today = new Date()
  let right = monthOf(today)
  let choosingEnd = false

  function preset(span:string){
    if(span==='previous'){
      const year=today.getFullYear()-1
      return [new Date(year,0,1),new Date(year,11,31)] as const
    }
    const start=new Date(today)
    start.setDate(start.getDate()+1-Number(span))
    return [start,today] as const
  }

  function highlight(){
    const a = from.value, b = through.value
    const error = !a || !b ? 'Enter both dates.' :
      a > from.max || b > through.max ? 'Choose dates up to today.' :
      a > b ? 'The end date must be on or after the start.' : ''
    submit.disabled = !!error
    for(const button of shortcuts){
      const [first,last]=preset(button.dataset.span!)
      button.setAttribute('aria-pressed',String(a===iso(first) && b===iso(last)))
    }
    info.classList.toggle('invalid',!!error)
    const days = 1 + Math.round((through.valueAsNumber - from.valueAsNumber)/86400000)
    info.textContent = error || (choosingEnd ? 'Choose the end date, or apply for one day.' :
      days === 1 ? '1 day' : days.toLocaleString('en-US') + ' days, including both dates')
    panel.querySelectorAll<HTMLButtonElement>('button[data-date]').forEach(button=>{
      const day = button.dataset.date!
      button.classList.toggle('within',day > a && day < b)
      button.setAttribute('aria-pressed',String(day === a || day === b))
    })
  }

  function draw(){
    earlier.disabled = right.getFullYear() === 1 && right.getMonth() <= 1
    later.disabled = right >= monthOf(today)
    panes.forEach((pane,i)=>{
      const month = monthOf(right,i-1)
      const heading = document.createElement('h3')
      heading.textContent = monthTitle.format(month)
      const grid = document.createElement('div')
      for (const label of ['Mo','Tu','We','Th','Fr','Sa','Su']) {
        const header = document.createElement('span')
        header.textContent = label
        grid.append(header)
      }
      const day = new Date(month)
      while(day.getMonth()===month.getMonth()){
        const cell = document.createElement('button')
        cell.type='button'
        cell.textContent=String(day.getDate())
        if(day.getDate() === 1)cell.style.gridColumnStart=String(1+(day.getDay()+6)%7)
        const key=iso(day)
        cell.dataset.date=key
        cell.setAttribute('aria-label',dayTitle.format(day))
        if(key===from.max)cell.setAttribute('aria-current','date')
        cell.disabled=day>today
        cell.onclick=()=>{
          if(!choosingEnd) from.value=through.value=key
          else if(key<from.value) {through.value=from.value;from.value=key}
          else through.value=key
          choosingEnd=!choosingEnd
          highlight()
        }
        grid.append(cell)
        day.setDate(day.getDate()+1)
      }
      pane.replaceChildren(heading,grid)
    })
    highlight()
  }

  function reveal(value:string, first=false){
    const date=local(value)
    const latest=monthOf(today)
    right=monthOf(date,first?1:0)
    if(right>latest)right=latest
    if(right.getFullYear()===1 && right.getMonth()===0) right=monthOf(right,1)
    draw()
  }
  function setRange(start:Date,end:Date){
    choosingEnd=false
    from.value=iso(start)
    through.value=iso(end)
    reveal(through.value)
  }
  earlier.onclick=()=>{right=monthOf(right,-1);draw()}
  later.onclick=()=>{right=monthOf(right,1);draw()}
  for(const field of [from,through]){
    field.oninput=()=>{
      choosingEnd=false
      if(field.validity.valid) reveal(field.value,field===from)
      else highlight()
    }
  }
  for(const button of shortcuts){
    button.onclick=()=>setRange(...preset(button.dataset.span!))
  }
  panel.querySelector<HTMLFormElement>('form')!.onsubmit=e=>{
    e.preventDefault()
    if(submit.disabled)return
    panel.close()
    apply({from:from.value,through:through.value})
  }
  for(const button of panel.querySelectorAll<HTMLButtonElement>('#cancel-range,#history-close'))button.onclick=()=>panel.close()
  panel.onclick=e=>{if(e.target===panel)panel.close()}

  return function open(period:Period,previous?:DateRange){
    today=new Date()
    today.setHours(0,0,0,0)
    from.max=through.max=iso(today)
    if(previous) setRange(local(previous.from),local(previous.through))
    else {
      const start=new Date(today)
      if(period==='year')start.setMonth(0,1)
      if(period==='month')start.setDate(1)
      if(period==='week')start.setDate(start.getDate()-(start.getDay()+6)%7)
      setRange(start,today)
    }
    panel.showModal()
  }
}
