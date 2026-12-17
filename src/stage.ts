import * as T from 'three'
import { makeStudio, views } from './studio'
import { model } from './models'
import { clock, surge } from './materials'
import { vessels, type Kind, type Comparison } from './estimates'

const MIN_ZOOM = .5

function grid(kind:Kind, count:number, width:number,height:number) {
  const [w,h]=views[kind]
  let best=0,columns=1
  // Only columns near the aspect-ratio optimum can improve the fit for
  // extreme previews (one swimming pool represents ten million cups).
  const ideal=T.MathUtils.clamp(Math.round(Math.sqrt(count*width*h/(height*w))),1,count)
  for (let cols=Math.max(1,ideal-24);cols<=Math.min(count,ideal+24);cols++) {
    const rows=Math.ceil(count/cols)
    const score=Math.min(width/cols/w,height/rows/h)*(1-.085*(1-count/(cols*rows)))
    if(score>best) {best=score; columns=cols}
  }
  const rows=Math.ceil(count/columns)
  const cellW=Math.min(width/columns,best*w*1.12)
  const cellH=Math.min(height/rows,best*h*1.04)
  return {columns,rows,w:cellW,h:cellH,count}
}

function dispose(group:T.Group) {
  const materials=new Set<T.Material>()
  const geometries=new Set<T.BufferGeometry>()
  group.traverse(obj=>{
    if (obj instanceof T.Mesh) {
      geometries.add(obj.geometry)
      materials.add(obj.material)
    }
  })
  for(const g of geometries) g.dispose()
  for(const m of materials) {
    if(m instanceof T.MeshStandardMaterial) m.map?.dispose()
    m.dispose()
  }
}

export function makeStage(host:HTMLElement, thumbnails:HTMLImageElement[]) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('2d')!
  const home=document.getElementById('model-area')!
  const tile=renderer.domElement
  renderer.autoClear=false
  const studio=makeStudio(renderer)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const targets=new Map<Kind,T.Group>()
  let remainder:T.Group|undefined
  let data:Comparison|undefined
  let yaw=0, pitch=0, last=0, frame=0
  let width=1,height=1,dpr=1
  let cells:ReturnType<typeof grid>|undefined
  let zoom=1, maxZoom=8, panX=0, panY=0
  let centerX=0,centerY=0,areaW=0,areaH=0
  host.append(canvas)

  // Thumbnails use the same geometry as the interactive view.
  renderer.setSize(240,176,false)
  for(const [i,v] of vessels.entries()) {
    const full=model(v.key,1)
    targets.set(v.key,full)
    studio.render(v.key,full,240/176)
    thumbnails[i].src=tile.toDataURL()
  }

  // Identical vessels share a live WebGL rendering. This keeps the number
  // of 3D draws constant regardless of the number of cups on screen.
  function draw(t:number) {
    if(!data || !cells) return
    const night=document.documentElement.dataset.night==='true'
    const dt=Math.max(0,Math.min(.1,(t-last)*.001))
    last=t
    if (!still.matches) {
      clock.value+=dt
      surge.value*=Math.exp(-dt*3.1)
    }
    const w=cells.w*zoom,h=cells.h*zoom
    paint(context,data,cells,remainder,w,h,centerX+panX,centerY+panY,dpr,yaw,pitch,night)
  }
  function paint(context:CanvasRenderingContext2D,data:Comparison,cells:ReturnType<typeof grid>,
    remainder:T.Group|undefined,w:number,h:number,cx:number,cy:number,dpr:number,yaw:number,pitch:number,night:boolean){
    const {kind}=data
    const width=context.canvas.width/dpr, height=context.canvas.height/dpr
    // Re-render the models at the zoomed resolution. Quantize buffer
    // sizes so trackpad zoom does not constantly reallocate GPU memory.
    const res=Math.min(dpr,3072/Math.max(w,h))
    const tw=Math.ceil(w*res/32)*32,th=Math.ceil(h*res/32)*32
    if(tile.width!==tw || tile.height!==th) renderer.setSize(tw,th,false)
    context.clearRect(0,0,width,height)
    const {columns,rows,count}=cells
    const top=cy-h*rows/2
    const left=cx-w*columns/2
    const lastCount=count-(rows-1)*columns
    const lastLeft=cx-w*lastCount/2, lastY=top+(rows-1)*h
    const drawTile=(x:number,y:number)=>{
      context.drawImage(tile,x,y,w,h)
    }
    if(data.full>0){
      studio.render(kind,targets.get(kind)!,w/h,yaw,pitch,night)
      const lastFull=lastCount-Number(Boolean(remainder))
      if(count>240){
        // Repeated live render, without constructing millions of objects.
        const pattern=context.createPattern(tile,'repeat')
        if(pattern) {
          const paint=(x:number,y:number,cols:number,n:number)=>{
            if(!cols || !n) return
            pattern.setTransform(new DOMMatrix().translate(x,y).scale(w/tw,h/th))
            context.fillStyle=pattern
            context.fillRect(x,y,w*cols,h*n)
          }
          paint(left,top,columns,rows-1)
          paint(lastLeft,lastY,lastFull,1)
        }
      } else {
        for(let i=0;i<data.full;i++){
          const row=Math.floor(i/columns)
          const x=(row===rows-1?lastLeft:left)+(i%columns)*w,y=top+row*h
          if(x+w>0 && y+h>0 && x<width && y<height)drawTile(x,y)
        }
      }
    }
    if(remainder){
      studio.render(kind,remainder,w/h,yaw,pitch,night)
      drawTile(lastLeft+w*(lastCount-1),lastY)
    }
  }

  // Paint a taskbar thumbnail with the same fill levels, independent of the
  // user's current camera. Share the full meshes and discard temporary ones.
  function thumbnail(target:HTMLCanvasElement,comparison:Comparison) {
    const {kind,units,fraction}=comparison
    const {width,height}=target
    const layout=grid(kind,Math.max(units,1),width-12,height-12)
    const partial=kind===data?.kind && comparison.count===data.count ? remainder :
      (!units || fraction>0 ? model(kind,fraction) : undefined)
    try {
      paint(target.getContext('2d')!,comparison,layout,partial,layout.w,layout.h,width/2,height/2,
        1,0,0,document.documentElement.dataset.night==='true')
    } finally {
      if(partial && partial!==remainder) {
        studio.clear()
        dispose(partial)
      }
    }
  }

  // The right-hand layout slot sets only the starting composition.
  // All drawing, zoom anchors and panning use full-window coordinates.
  function limitPan() {
    if(zoom<=1) { panX=panY=0; return }
    const dx=areaW*zoom*.5,dy=areaH*zoom*.5
    panX=T.MathUtils.clamp(panX,-dx,dx)
    panY=T.MathUtils.clamp(panY,-dy,dy)
  }
  function positionView(){
    limitPan()
    draw(performance.now())
  }
  function layout() {
    if (!data) return
    const bounds=home.getBoundingClientRect()
    areaW=Math.max(1,bounds.width)
    areaH=Math.max(1,bounds.height)
    centerX=bounds.left+areaW/2
    centerY=bounds.top+areaH/2
    cells=grid(data.kind,Math.max(1,data.units),areaW,areaH)
    maxZoom=Math.max(8,Math.ceil(Math.min(width/cells.w,height/cells.h)*2))
    zoom=Math.min(zoom,maxZoom)
    positionView()
  }
  function resize() {
    width=Math.max(1,host.clientWidth)
    height=Math.max(1,host.clientHeight)
    dpr=Math.min(2,window.devicePixelRatio)
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(height*dpr)
    context.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
    context.imageSmoothingQuality='high'
    layout()
  }
  function resetView(){
    yaw=pitch=panX=panY=0
    zoom=1
    positionView()
  }
  function select(value:Comparison) {
    if(data?.kind===value.kind && data.count===value.count) { draw(performance.now()); return }
    if(remainder) {
      studio.clear()
      dispose(remainder)
      remainder=undefined
    }
    data=value
    const {kind,units,fraction}=value
    if(!units || fraction>0) {
      remainder=model(kind,fraction)
    }
    host.dataset.kind=kind
    surge.value=still.matches?0:.42
    cells=undefined
    resetView()
    layout()
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(!data || e.ctrlKey || !e.deltaY) return
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1)
    let target=T.MathUtils.clamp(zoom*Math.exp(-pixels*.0025),MIN_ZOOM,maxZoom)
    if ((zoom>1 && target<1) || (zoom<1 && target>1)) target=1
    const ratio=target/zoom
    panX=panX*ratio+(e.clientX-centerX)*(1-ratio)
    panY=panY*ratio+(e.clientY-centerY)*(1-ratio)
    zoom=target
    positionView()
  },{passive:false})
  canvas.oncontextmenu=e=>e.preventDefault()
  let drag:{x:number,y:number,move:boolean,axis?:'yaw'|'pitch'}|undefined
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,move:zoom>1 && (e.shiftKey || e.button!==0)}
  }
  canvas.onpointermove=e=>{
    if(!drag) return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if (drag.move) {
      panX+=dx
      panY+=dy
      limitPan()
    } else {
      // Lock each gesture to the intended axis. A slight hand tremor
      // during a horizontal turn must not change the elevation.
      if(!drag.axis) {
        if(Math.hypot(dx,dy)<3) return
        drag.axis=Math.abs(dy)>1.25*Math.abs(dx)?'pitch':'yaw'
      }
      if(drag.axis==='yaw')yaw+=dx*.009
      else pitch=T.MathUtils.clamp(pitch+dy*.14,-10,13)
    }
    drag.x=e.clientX;drag.y=e.clientY
    draw(performance.now())
  }
  canvas.onlostpointercapture=()=>{drag=undefined}
  canvas.ondblclick=resetView
  function loop(t:number) {
    frame=requestAnimationFrame(loop)
    if (!still.matches && t-last>=1000/32) draw(t)
  }
  resize()
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  observer.observe(home)
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(frame)
    if(!document.hidden) frame=requestAnimationFrame(loop)
  })
  frame=requestAnimationFrame(loop)
  return {select,thumbnail,ripple(){if(!still.matches)surge.value=.84}}
}
