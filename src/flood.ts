const smooth = (n:number) => {
  const p=Math.min(1,Math.max(0,n))
  return p*p*(3-2*p)
}

type RGB=[number,number,number]

// Paint a hollow, refractive shell once, then reuse it at different depths.
function bubbleImage() {
  const src=document.createElement('canvas')
  src.width=src.height=192
  const c=src.getContext('2d')!
  c.translate(96,96)
  const shell=c.createRadialGradient(-9,-12,12,0,0,93)
  shell.addColorStop(0,'#e6ffff05')
  shell.addColorStop(.48,'#c1ffff10')
  shell.addColorStop(.72,'#00345d32')
  shell.addColorStop(.87,'#09345566')
  shell.addColorStop(.95,'#c8ffff95')
  shell.addColorStop(.985,'#efffffd9')
  shell.addColorStop(1,'#22506c20')
  c.fillStyle=shell
  c.beginPath()
  c.arc(0,0,93,0,2*Math.PI)
  c.fill()
  const light=c.createLinearGradient(0,-84,0,6)
  light.addColorStop(0,'#ffffffc7')
  light.addColorStop(.48,'#cbffff40')
  light.addColorStop(1,'#edffff00')
  c.fillStyle=light
  c.beginPath()
  c.ellipse(-13,-43,68,38,-.32,0,2*Math.PI)
  c.fill()
  const glow=c.createLinearGradient(0,41,0,86)
  glow.addColorStop(0,'#8ffaff05')
  glow.addColorStop(.81,'#92faff84')
  glow.addColorStop(1,'#daffffe4')
  c.fillStyle=glow
  c.beginPath()
  c.moveTo(-70,36)
  c.bezierCurveTo(-48,69,38,57,70,16)
  c.bezierCurveTo(41,98,-33,109,-70,36)
  c.fill()
  for(const [x,y,rx,ry,angle,alpha] of [
    [-44,-58,23,8,-.66,.97],[-14,-71,7,5,-.28,.93],[67,32,6,13,.54,.84],
    [54,52,3,4,.4,.99],[27,68,12,3,-.37,.76],[-73,-9,3,10,.14,.56]
  ]) {
    c.globalAlpha=alpha
    c.fillStyle='#fff'
    c.beginPath()
    c.ellipse(x,y,rx,ry,angle,0,2*Math.PI)
    c.fill()
  }
  return src
}

export function flood(mood:number, dark:boolean):Promise<void> {
  const canvas=document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  canvas.style.cssText='position:fixed;inset:0;z-index:9999;width:100vw;height:100vh;pointer-events:auto;cursor:progress;-webkit-app-region:no-drag'
  const ctx=canvas.getContext('2d')
  if (!ctx) return Promise.resolve()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const murk=Math.max(0,Math.min(1,mood))
  function tint(clear:RGB, cloudy:RGB, alpha=1) {
    const rgb=clear.map((n,i)=>Math.round(n+(cloudy[i]-n)*murk))
    return 'rgba('+rgb.join(',')+','+alpha+')'
  }
  const top=dark?tint([19,131,170],[77,90,72]):tint([58,229,248],[161,166,113])
  const middle=dark?tint([4,60,113],[46,57,48]):tint([5,151,224],[106,117,80])
  const floor=dark?tint([2,14,49],[17,24,26]):tint([2,66,158],[48,60,50])
  const crest=tint([201,255,255],[238,241,194],dark ? .72 : .95)
  const shadow=tint([1,58,126],[35,40,26],.68)
  const bubble=bubbleImage()
  const plumes=[.056,.23,.29,.48,.61,.8,.92]
  const foam=Array.from({length:220},(_,i)=>{
    const size=i<11 ? .58+Math.random()*.42 : .04+Math.random()**3*.42
    return {
      x: i<24 ? Math.random() : plumes[i%plumes.length]+(Math.random()-.5)*.18,
      r:size, phase:Math.random()*Math.PI*2, speed:.72+Math.random()*.61+size*.37,
      delay:i<20?Math.random()*.46:Math.random()*.95
    }
  }).sort((a,b)=>a.r-b.r)
  let width=0,height=0
  function resize() {
    width=Math.max(1,innerWidth)
    height=Math.max(1,innerHeight)
    const dpr=Math.min(devicePixelRatio,2,Math.sqrt(2600000/(width*height)))
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(height*dpr)
    ctx!.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
  }
  resize()
  document.body.append(canvas)

  const duration=reduced?440:2820
  return new Promise(resolve=>{
    let frame=0
    function finish() {
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      canvas.remove()
      resolve()
    }
    // Resolve even when the app is minimized and frame callbacks pause.
    const timeout=window.setTimeout(finish,duration+140)
    const start=performance.now()
    function paint(t:number) {
      const ms=Math.max(0,t-start)
      if(ms>=duration) {finish();return}
      if(width!==innerWidth || height!==innerHeight) resize()
      const c=ctx!
      if(reduced) {
        canvas.style.opacity=String(.55*Math.sin(Math.PI*ms/duration))
        c.fillStyle=middle
        c.fillRect(0,0,width,height)
        frame=requestAnimationFrame(paint)
        return
      }
      canvas.style.opacity=String(1-smooth((ms-2160)/660))
      c.clearRect(0,0,width,height)
      const sec=ms*.001
      const scale=Math.min(1.75,Math.min(width/980,height/690))
      const amp=40*scale
      const level=height+amp*1.5-(height+amp*3.7)*smooth(ms/1100)
      // Offset wave fronts give the moving surface thickness and parallax.
      function wave(x:number, phase:number) {
        const u=x/width*Math.PI*2
        return level+amp*(.62*Math.sin(u*1.22-5.5*sec+phase)+
          .24*Math.sin(u*2.8+6.5*sec+phase)+.1*Math.cos(u*5.4-9*sec-phase)+
          .038*Math.sin(u*10+14*sec+phase))
      }
      function surface(phase:number,offset:number) {
        const path=new Path2D()
        for(let x=0;x<=width+4;x+=4) path.lineTo(x,wave(x,phase)+offset)
        return path
      }
      function pool(path:Path2D) {
        const area=new Path2D(path)
        area.lineTo(width+4,height+2)
        area.lineTo(-1,height+2)
        area.closePath()
        return area
      }
      const back=surface(1.1,-amp*.37), front=surface(0,0)
      c.save()
      c.globalAlpha=.68
      c.fillStyle=top
      c.fill(pool(back))
      c.lineWidth=2
      c.strokeStyle=crest
      c.stroke(back)
      c.restore()
      c.save()
      c.clip(pool(front))
      const water=c.createLinearGradient(0,level-amp,0,height+amp)
      water.addColorStop(0,top)
      water.addColorStop(.46,middle)
      water.addColorStop(1,floor)
      c.fillStyle=water
      c.fillRect(0,0,width,height)
      c.globalCompositeOperation='screen'
      // Broken banks of submerged sunlight, fading into the depths.
      const rays=c.createLinearGradient(0,level-amp,0,height)
      rays.addColorStop(0,'#eaffff')
      rays.addColorStop(.8,'#a0f7ff00')
      c.fillStyle=rays
      for(let i=0;i<24;i++){
        const x=(i/19-.09+.021*Math.sin(i*36+sec))*width
        const span=(.003+.038*(.5+.5*Math.cos(i*65+sec*1.7)))*width
        const dx=(x-.65*width)*.48
        c.globalAlpha=(.08+.16*Math.sin(i*12+sec)**2)*(1-.65*murk)*(dark ? .48 : 1)
        c.beginPath()
        c.moveTo(x,level-amp)
        c.lineTo(x+span,level-amp)
        c.lineTo(x+dx+span*2.6,height)
        c.lineTo(x+dx,height)
        c.closePath()
        c.fill()
      }
      c.globalCompositeOperation='source-over'
      for(const [offset,phase,line,color,alpha] of [
        [19,.15,12,shadow,.43],[10,.05,7,middle,.8],[6,.04,3,crest,.74],
        [3,.06,1,shadow,.65],[25,.21,1,crest,.54],[33,-.19,1,crest,.45]
      ] as const){
        c.lineWidth=line*scale
        c.globalAlpha=alpha
        c.strokeStyle=color
        c.stroke(surface(phase,offset*scale))
      }
      // A second, discrete burst starts after the crest has cleared the top.
      if(ms>960) for(const b of foam) {
        const age=sec-.96-b.delay
        if(age<=0) continue
        const radius=b.r*62*scale
        const y=height+radius-(height+2*radius)*age*b.speed
        if(y < -radius) continue
        const x=b.x*width+scale*(14+radius*.48)*Math.sin(age*4+b.phase)
        const wobble=1+Math.sin(age*6+b.phase)*.074
        c.globalAlpha=(.48+b.r*.51)*(1-.25*murk)*(dark ? .8 : 1)
        c.drawImage(bubble,x-radius*wobble,y-radius/wobble,2*radius*wobble,2*radius/wobble)
      }
      c.restore()
      c.strokeStyle=crest
      c.lineWidth=3.6*scale
      c.stroke(front)
      frame=requestAnimationFrame(paint)
    }
    frame=requestAnimationFrame(paint)
  })
}
