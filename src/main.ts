import { mountDuck } from './duck'
import { version } from '../package.json'
import './style.css'
import { rangePicker } from './history'
import { desktopClock } from './clock'
import { createIcons, RefreshCw, CalendarDays, CircleHelp, X, ArrowUpRight, Minus, Square, ChevronLeft, ChevronRight, SlidersHorizontal, Power } from 'lucide'
import type { Bridge, DateRange, Period, Report, Usage, WindowAction } from './contracts'
import { compare, factors, lagoonMood, lagoonThresholds, equivalent, vessels, volume, type Scope } from './estimates'
import { makeStage } from './stage'
import { showSplash } from './splash'
import { makeReef } from './reef'
import { makeSky } from './sky'
import { makeDebug } from './debug'
import { flood } from './flood'
import { pollution } from './materials'

declare global {
  interface Window { waterly: Bridge }
}
const get = <T extends HTMLElement=HTMLElement>(id:string) => document.getElementById(id) as T
const controls = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-period]'))
const modal = document.querySelector('dialog')!
const scopeInput = get<HTMLSelectElement>('scope')
const refresh = get<HTMLButtonElement>('refresh')
const format = (n:number) => n.toLocaleString('en-US')
let period: Period = 'month', selected=0
let report: Report | undefined
let custom: DateRange | undefined
let requestId=0
let retry:(()=>void)|undefined
const openRange=rangePicker(range=>choosePeriod('custom',range))
let scope: Scope = 'combined'
const saved = localStorage.getItem('waterly-scope')
if (saved==='direct' || saved==='low') scope=saved
scopeInput.value=scope
let stage: ReturnType<typeof makeStage> | undefined
let reef: ReturnType<typeof makeReef> | undefined
let sky: ReturnType<typeof makeSky> | undefined
let preview:number|null=null, murk:number|null=null, mood=0
const systemNight=matchMedia('(prefers-color-scheme: dark)')
let night=localStorage.getItem('waterly-night')===null ? systemNight.matches : localStorage.getItem('waterly-night')==='true'
document.documentElement.dataset.night=String(night)
const finishSplash=showSplash()
const splashReady=new Promise<void>(resolve=>window.setTimeout(resolve,1650))
let duckMood:ReturnType<typeof mountDuck>|undefined
const menu=get('start-menu')
const calendar=desktopClock()
const desk=get('desktop')
let lagoonOnly=false
let peekLagoon=false
function showLagoon(value:boolean){
  lagoonOnly=value
  peekLagoon=false
  document.body.classList.toggle('lagoon',value)
  desk.setAttribute('aria-pressed',String(value))
  const label=value?'Show water use':'Show lagoon'
  desk.title=label
  desk.setAttribute('aria-label',label)
  menu.querySelector('[data-launch="lagoon"]')!.textContent=label
}
const orb=get('orb')
const debug=makeDebug({
  change(liters,level){preview=liters;murk=level;update()},
  replay:()=>void wash(),
  toggleNight
})
get('preview').onclick=debug.toggle
const peek=get('peek')
let peekTimer:number|undefined
let displayedWater=0
function hidePeek(){
  clearTimeout(peekTimer)
  peek.hidden=true
}
function previewVessel(button:HTMLButtonElement,i:number){
  hidePeek()
  peekTimer=window.setTimeout(()=>{
    if(!menu.hidden || document.querySelector('dialog[open]') || !calendar.hidden() || !stage)return
    const vessel=vessels[i]
    const comp=compare(displayedWater,vessel)
    stage.thumbnail(peek.querySelector('canvas')!,comp)
    peek.querySelector('.peek-title')!.textContent=vessel.name+' · '+vessel.capacity
    peek.querySelector('.peek-result')!.textContent=equivalent(comp.count,vessel)
    peek.hidden=false
    const rect=button.getBoundingClientRect()
    peek.style.left=Math.max(6,Math.min(innerWidth-peek.offsetWidth-6,rect.left+rect.width/2-peek.offsetWidth/2))+'px'
  },320)
}
const choices=vessels.map((v,i)=>{
  const b=document.createElement('button')
  b.innerHTML='<img alt="">'
  b.setAttribute('aria-pressed',String(i===0))
  b.setAttribute('aria-label',v.name+', '+v.capacity)
  b.onpointerenter=()=>previewVessel(b,i)
  b.onfocus=()=>{if(b.matches(':focus-visible'))previewVessel(b,i)}
  b.onblur=b.onpointerleave=hidePeek
  const shortcut=document.createElement('button')
  shortcut.innerHTML='<img alt=""><span>'+v.name+'<small>'+v.capacity+'</small></span>'
  shortcut.onclick=()=>{showMenu(false);b.click();b.focus()}
  get('shortcuts').append(shortcut)
  b.onclick=()=>{
    showLagoon(false)
    calendar.hide()
    hidePeek()
    choices[selected].setAttribute('aria-pressed','false')
    selected=i
    b.setAttribute('aria-pressed','true')
    update()
  }
  b.onpointermove=e=>b.style.setProperty('--pointer',e.clientX-b.getBoundingClientRect().left+'px')
  get('vessels').append(b)
  return b
})
createIcons({icons:{RefreshCw,CalendarDays,CircleHelp,X,ArrowUpRight,Minus,Square,ChevronLeft,ChevronRight,SlidersHorizontal,Power}})

function toggleNight(){
  night=!night
  localStorage.setItem('waterly-night',String(night))
  update()
}
systemNight.addEventListener('change',()=>{
  if(localStorage.getItem('waterly-night')===null){night=systemNight.matches;update()}
})
function atmosphere(liters:number,actual:number,months:number) {
  const thresholds=lagoonThresholds(months)
  const automatic=lagoonMood(liters,thresholds)
  if(pipTimer!==undefined && (murk??automatic)!==mood){
    clearTimeout(pipTimer)
    pipTimer=undefined
  }
  mood=murk??automatic
  pollution.value=mood
  duckMood?.(mood)
  document.documentElement.dataset.night=String(night)
  get('night').setAttribute('aria-pressed',String(night))
  get('night').title=get('theme-label').textContent=night?'Switch to day':'Switch to night'
  sky?.setAtmosphere(mood,night)
  reef?.setAtmosphere(mood,night)
  const sad=mood>=.67
  get('pip').dataset.mood=sad?'duck-sad':mood>0?'duck-worried':'duck'
  get('condition').textContent=mood>.94?'Storm warning':sad?'Murky water':mood>0?'Clouding over':'Clear water'
  if(pipTimer===undefined) get('remark').textContent=mood>.94?'I’m heading for shelter.':sad?'Where did the reef go?':
    mood>.35?'It’s getting hard to see.':mood>0?'A little hazy out here.':'I can see the bottom!'
  get('preview').hidden=preview===null && murk===null
  get('weather-limits').textContent='For this selection, the water stays clear through '+volume(thresholds.clear)+' L and reaches full storm strength at '+volume(thresholds.storm)+' L.'
  debug.sync(actual,automatic,night,thresholds)
}
let pipTimer:number|undefined, remarkIndex=0
document.querySelector<HTMLButtonElement>('.duck-pond')!.onclick=()=>{
  const remarks=mood>.65?['I’m keeping close to shore.','Can you still see my feet?','Waiting for the clouds to lift…']:
    mood>0?['The fish are swimming lower.','I’ve lost sight of the pebbles.','A little foggy down here.']:
    ['I counted two dolphins!','I’m paddling as fast as I can.','Race you to the reef!','I left my towel on the beach.']
  const tip=get('remark')
  tip.textContent=remarks[remarkIndex++ % remarks.length]
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) tip.parentElement!.animate(
    [{transform:'translateX(-5px)',opacity:.4},{transform:'none',opacity:1}],{duration:165})
  clearTimeout(pipTimer)
  pipTimer=window.setTimeout(()=>{pipTimer=undefined;update()},4600)
}
let chartUsage:Usage|undefined, chartScope:Scope|undefined
function update(){
  const {liters,note}=factors[scope]
  const u=report?.periods[period]
  const actual=(u?.prompts??0)*liters
  const water=preview??actual
  if(water!==displayedWater)hidePeek()
  displayedWater=water
  atmosphere(water,actual,u?.calendarMonths??1)
  get('assumption').textContent=note
  if(!u && preview===null) return
  const amount=volume(water)
  get('amount').textContent=amount.length>8 ? water.toLocaleString('en-US',{
    notation:water>=1e15?'scientific':'compact',maximumSignificantDigits:3
  }) : amount
  get('unit').textContent='L'
  const total=get('amount').parentElement!
  total.title=amount+' L'
  total.classList.toggle('long',amount.length>5)
  const v=vessels[selected]
  const comp=compare(water,v)
  const fill=get('fill')
  get('vessel-title').textContent=v.name+' · '+v.capacity
  get('fill-detail').textContent=comp.detail || 'Empty'
  get('shortcuts').querySelectorAll('button').forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===selected)))
  fill.hidden=false
  const instruction='Use the mouse wheel to zoom. Drag to rotate and right-drag to pan. Double-click to return.'
  get('stage').setAttribute('aria-label',v.name+'. '+comp.detail+'. '+instruction)
  stage?.select(comp)
  const eq=get('equivalence')
  eq.replaceChildren()
  const value=document.createElement('strong')
  value.textContent=equivalent(comp.count,v)
  if (water>0) eq.append('About ',value)
  else eq.textContent=preview!==null?'Empty preview':'No prompts recorded for this period'
  if(!report || !u) return
  const prompts=format(u.prompts)+(u.prompts===1?' prompt':' prompts')
  get('prompts').textContent=prompts
  get('dates').textContent=u.dates
  const tokenLabel=get('tokens')
  tokenLabel.textContent=u.tokens ? u.tokens.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1})+' tokens' : ''
  tokenLabel.title=format(u.tokens)+' tokens in main sessions'
  get('formula').textContent=prompts+' × '+liters+' L ≈ '+volume(actual)+' L'
  const updated=new Date(report.asOf).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  get('local').textContent=prompts+' in '+format(u.sessions)+(u.sessions===1?' session':' sessions')+' · '+format(u.tokens)+' tokens. Updated '+updated+'. Waterly reads active and archived logs from CODEX_HOME (default ~/.codex) on this computer.'
  refresh.title='Refresh Codex usage · Updated '+updated
  const status=get('status')
  status.hidden=!retry && report.found && report.skipped===0 && scope==='combined'
  status.textContent=retry ? 'Could not read usage · Retry' : report.skipped ? 'Partial data · '+report.skipped+' unreadable entries' :
    !report.found ? 'No local Codex logs found' : factors[scope].name+' · Change'
  if(chartUsage===u && chartScope===scope) return
  chartUsage=u
  chartScope=scope
  const chart=get('chart')
  const max=Math.max(1,...u.buckets.map(b=>b.prompts))
  chart.replaceChildren()
  const axis=get('month-axis')
  axis.hidden=period!=='year'
  axis.replaceChildren()
  u.buckets.forEach(({label,prompts},i)=>{
    const bar=document.createElement('div')
    const fill=document.createElement('span')
    const details=document.createElement('aside')
    details.textContent=label+' · '+prompts+(prompts===1?' prompt':' prompts')+' · '+volume(prompts*liters)+' L'
    bar.setAttribute('aria-label',details.textContent)
    fill.style.height=(prompts/max*100)+'%'
    fill.classList.toggle('empty',prompts===0)
    bar.append(fill,details)
    bar.className='bar'+(i<u.buckets.length*.25?' early':i>=u.buckets.length*.75?' late':'')
    chart.append(bar)
    if(period==='year'){
      const month=document.createElement('span')
      month.textContent=label.slice(0,3)
      axis.append(month)
    }
  })
}

let washing=false
async function wash() {
  if(washing) return
  washing=true
  try {await flood(mood,night)}
  catch(error){console.error('Water effect unavailable',error)}
  finally {washing=false}
}
function displayPeriod(next:Period) {
  period=next
  controls.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.period===period)))
  stage?.ripple()
  update()
}

function choosePeriod(next:Period, range?:DateRange){
  showLagoon(false)
  if(next==='custom' && !range){
    hidePeek()
    openRange(period,custom)
    return
  }
  // Keep the existing readings and selection together until the requested
  // history arrives. Later selections supersede earlier, slower scans.
  if(!report?.periods[next] || range || new Date(report.asOf).toDateString()!==new Date().toDateString()){
    void load(false,next,range)
    return
  }
  requestId++
  get('history-loading').hidden=true
  refresh.disabled=false
  retry=undefined
  displayPeriod(next)
}

async function load(manual=false,next:Period=period,range=custom) {
  const id=++requestId
  refresh.disabled=true
  const switching=period!==next || next==='custom' && range!==custom
  get('history-loading').hidden=!switching
  const effect=manual?wash():Promise.resolve()
  try {
    const fresh=await window.waterly.read(next==='year'?'year':next==='custom'?range:undefined)
    if(!fresh.periods[next])throw Error('Missing period')
    if(manual && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await Promise.race([effect,new Promise(resolve=>setTimeout(resolve,1050))])
    }
    if(id!==requestId)return
    report=fresh
    retry=undefined
    if(next==='custom')custom=range
  } catch {
    if(id!==requestId)return
    retry=()=>void load(manual,next,range)
    get('status').hidden=false
    get('status').textContent='Could not read usage · Retry'
    if(!report) get('equivalence').textContent='Local Codex usage unavailable'
    return
  } finally {
    if(id===requestId)get('history-loading').hidden=true
    void effect.then(()=>{if(id===requestId)refresh.disabled=false})
  }
  if(switching)displayPeriod(next)
  else update()
}
get('prev').onclick=()=>choices[(selected+choices.length-1)%choices.length].click()
get('next').onclick=()=>choices[(selected+1)%choices.length].click()
get('version').textContent='Version '+version
const topics=modal.querySelectorAll<HTMLButtonElement>('.topics button')
function help(topic='calculation'){
  hidePeek()
  showMenu(false)
  calendar.hide()
  for(const button of topics){
    const id=button.getAttribute('aria-controls')!
    button.setAttribute('aria-pressed',String(id===topic))
    get(id).hidden=id!==topic
  }
  document.querySelector('.detail')!.scrollTop=0
  if(!modal.open)modal.showModal()
}
topics.forEach(button=>button.onclick=()=>help(button.getAttribute('aria-controls')!))
get('tray-help').onclick=()=>help('guide')
get('done').onclick=()=>modal.close()
refresh.onclick=()=>load(true)
get('method').onclick=()=>help()
get('night').onclick=toggleNight
get('close').onclick=()=>modal.close()
get('status').onclick=()=>retry ? retry() : help(report?.skipped || !report?.found?'activity':'calculation')
modal.onclick=e=>{if(e.target===modal) modal.close()}
scopeInput.onchange=()=>{
  scope=scopeInput.value as Scope
  localStorage.setItem('waterly-scope',scope)
  update()
}
document.querySelectorAll<HTMLButtonElement>('[data-link]').forEach(b=>{
  b.onclick=()=>window.waterly.source('paper')
})
document.querySelectorAll<HTMLButtonElement>('[data-window]').forEach(b=>{
  b.onclick=()=>window.waterly.windowAction(b.dataset.window as WindowAction)
})
controls.forEach(button=>{
  button.onclick=()=>choosePeriod(button.dataset.period as Period)
})
function showMenu(show:boolean){
  if(show){hidePeek();calendar.hide()}
  menu.hidden=!show
  orb.setAttribute('aria-expanded',String(show))
}
orb.onclick=e=>{
  showMenu(menu.hidden)
  if(!e.detail && !menu.hidden) menu.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus()
}
desk.onclick=()=>showLagoon(!lagoonOnly)
let peekDelay:number|undefined
desk.onpointerenter=()=>{
  if(lagoonOnly || !menu.hidden || !calendar.hidden())return
  peekDelay=window.setTimeout(()=>{
    if(lagoonOnly || modal.open || !desk.matches(':hover'))return
    peekLagoon=true
    document.body.classList.add('lagoon')
  },420)
}
desk.onpointerleave=()=>{
  clearTimeout(peekDelay)
  if(peekLagoon)showLagoon(false)
}
function dismissOutside(e:Event){
  const t=e.target as Node
  if(!menu.hidden && !menu.contains(t) && !orb.contains(t))showMenu(false)
  if(!get('calendar').contains(t)&&!get('clock').contains(t))calendar.hide()
}
document.addEventListener('pointerdown',dismissOutside)
document.addEventListener('focusin',dismissOutside)
window.addEventListener('blur',()=>{
  hidePeek()
  showMenu(false)
  calendar.hide()
  if(peekLagoon)showLagoon(false)
})
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]') || !get('water-debug').hidden)return
  if(e.key==='Escape'){
    if(!menu.hidden){showMenu(false);orb.focus()}
    else if(!calendar.hidden()){calendar.hide();get('clock').focus()}
    else showLagoon(false)
  }
})
menu.querySelectorAll<HTMLButtonElement>('[data-launch]').forEach(button=>{
  button.onclick=()=>{
    showMenu(false)
    switch(button.dataset.launch){
      case 'day':case 'week':case 'month':case 'year':case 'custom':
        controls.find(el=>el.dataset.period===button.dataset.launch)?.click();break
      case 'lagoon':showLagoon(!lagoonOnly);break
      case 'debug':debug.toggle();break
      case 'help':help();break
      case 'refresh':refresh.click();break
      case 'night':toggleNight();break
      case 'close':window.waterly.windowAction('close')
    }
  }
})
const firstReport=load()
setInterval(()=>{if(!document.hidden && !refresh.disabled) void load()},5*60*1000)
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden && !refresh.disabled && (!report || Date.now()-report.asOf>60000)) void load()
})
requestAnimationFrame(()=>requestAnimationFrame(async()=>{
  try {duckMood=mountDuck()} catch(e){console.error(e)}
  try {sky=makeSky(get('sky'))} catch(e){console.error(e)}
  try {reef=makeReef(get('reef'))} catch(e){console.error(e)}
  try {
    stage=makeStage(get('stage'),choices.map(b=>b.querySelector('img')!))
    get('shortcuts').querySelectorAll('img').forEach((el,i)=>el.src=choices[i].querySelector('img')!.src)
  } catch(error) {
    console.error(error)
    get('model-area').textContent='3D view unavailable. Enable WebGL to rotate the models.'
    get('stage').hidden=true
  }
  await Promise.all([firstReport,splashReady])
  finishSplash()
  update()
}))
