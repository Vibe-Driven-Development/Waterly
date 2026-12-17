import * as T from 'three'
import { animalGeometry, animalMaterial, type Species } from './reef-animals'

const tau=Math.PI*2

/** The sea occupies the bottom 36% of the window. Positions and sizes
 * use viewport heights so the animals' proportions survive resizing. */
export function makeReef(host:HTMLElement) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  const canvas=renderer.domElement
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  canvas.setAttribute('aria-hidden','true')
  host.append(canvas)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(0,1,1,0,.01,16)
  camera.position.z=5
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const mood={value:0}, dark={value:0}, time={value:0}, width={value:1}
  const cursor={value:new T.Vector2(-2,-2)}
  const uniforms={time,mood,dark,width,cursor}
  let targetMood=0,targetDark=0,clock=0,frame=0,last=0
  let seed=83
  const random=()=> (seed=(seed*16807)%2147483647)/2147483647

  const shafts=new T.Mesh(new T.PlaneGeometry(1,.36),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 st;
      uniform float mood,dark,time,width;
      void main(){
        float depth=1.-st.y;
        float u=st.x*width/(1.+depth*.12)+.05*depth;
        float rays=.5+.22*sin(u*53.+time*.61)+.18*sin(u*87.-time*.52)+.1*sin(u*113.+time*.91);
        float ripples=sin(87.*u+sin(u*32.+st.y*18.+time)+sin(time*.67+st.y*34.));
        float lace=pow(abs(ripples),9.)*smoothstep(.6,1.,st.y);
        float alpha=(.23*rays*rays*st.y+.095*lace)*(1.-.8*mood)*(1.-.36*dark);
        gl_FragColor=vec4(mix(vec3(.72,.98,1.),vec3(.08,.71,1.),dark),alpha*smoothstep(0.,.1,depth));
      }`
  }))
  shafts.position.set(.5,.18,-2)
  shafts.renderOrder=-2
  scene.add(shafts)

  // A single ribbon mesh forms both clumps of swaying seagrass.
  const ribbons=new T.BufferGeometry()
  const vertices:number[]=[],norms:number[]=[],triangles:number[]=[]
  for(const side of [-1,1]) for(let i=0;i<32;i++){
    const x=random()**1.6*.27
    const h=(.08+random()*.22)*(1-x*1.87)
    const sway=random()*tau, breadth=.005+random()*.016, tone=random()
    const start=vertices.length/3
    for(let j=0;j<=16;j++){
      const f=j/16
      const center=x+f*.043*Math.sin(sway+f*2.82)
      for(const a of [-1,0,1]){
        vertices.push(center+a*breadth*(1-f*f),f*h,-.9+tone*.2)
        norms.push(side,f,a)
        if(j>0 && a!==-1) {
          const k=start+3*j+a+1
          triangles.push(k-4,k-3,k,k-4,k,k-1)
        }
      }
    }
  }
  ribbons.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  ribbons.setAttribute('normal',new T.Float32BufferAttribute(norms,3))
  ribbons.setIndex(triangles)
  const grass=new T.Mesh(ribbons,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      uniform float time,width,mood;
      varying vec3 v;
      void main(){
        vec3 p=position;
        v=vec3(normal.y,normal.z,5.*(p.z+.9));
        p.x+=normal.y*normal.y*.028*sin(time*1.09+p.z*20.+normal.y*2.)*(1.-mood*.74);
        p.y*=1.-mood*.25;
        if(normal.x>0.) p.x=width-p.x;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec3 v;
      uniform float dark,mood;
      void main(){
        vec3 c=mix(vec3(.015,.27,.24),vec3(.54,.92,.11),v.x*(.37+.63*v.z));
        c*=.96+.18*v.y;
        c+=vec3(.16,.16,.08)*pow(1.-abs(v.y),8.);
        c=mix(c,vec3(.22,.28,.13),mood*.62);
        gl_FragColor=vec4(c*(1.-dark*.53),1.);
      }`
  }))
  grass.frustumCulled=false
  scene.add(grass)

  // Instanced, thin-film bubbles rise in small trails, dispersing under
  // the pointer. Only a handful of soap bubbles drift above the water.
  const quad=new T.PlaneGeometry(1,1)
  const bubbles=new T.InstancedBufferGeometry()
  bubbles.setIndex(quad.index)
  bubbles.setAttribute('position',quad.attributes.position)
  bubbles.setAttribute('uv',quad.attributes.uv)
  const params:number[]=[]
  for(let i=0;i<112;i++){
    const sky=i<10
    const x=sky?(i%2 ? .94+.05*random() : .065*random()):random()
    const radius=sky?.008+.024*random():.0015+.012*random()**3
    params.push(x,random(),radius,sky?1:0)
  }
  bubbles.instanceCount=params.length/4
  bubbles.setAttribute('data',new T.InstancedBufferAttribute(new Float32Array(params),4))
  const bubblesLayer=new T.Mesh(bubbles,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 data;
      varying vec2 st;
      varying float opacity;
      uniform vec2 cursor;
      uniform float time,width,mood;
      void main(){
        float f=fract(data.y+time*(.061+data.z*3.)*(1.-mood*.57)*(1.-data.w*.72));
        vec2 c=vec2(data.x*width, mix(.359*f,.35+.57*f,data.w));
        c.x+=sin(11.*f+data.y*16.+time*.63)*.016;
        vec2 delta=c-cursor;
        c+=delta*1.5*exp(-dot(delta,delta)*80.);
        opacity=smoothstep(0.,.08,f)*(1.-smoothstep(.85,1.,f))*(1.-mood*.57);
        st=uv*2.-1.;
        gl_Position=projectionMatrix*viewMatrix*vec4(c+st*data.z,1.2,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      varying float opacity;
      uniform float dark;
      void main(){
        float r=length(st);
        float rim=exp(-pow(abs(r-.866)*11.,2.));
        float spot=exp(-dot(st-vec2(-.31,.53),st-vec2(-.31,.53))*29.);
        vec3 c=mix(vec3(.07,.42,.83),vec3(.94,1.,1.),smoothstep(-.45,.63,st.y));
        c+=.8*spot+.38*rim*smoothstep(.27,.85,-st.y);
        float alpha=(.11+.65*rim+spot)*(1.-smoothstep(.93,1.,r));
        gl_FragColor=vec4(c,alpha*opacity*(1.-.21*dark));
      }`
  }))
  bubblesLayer.renderOrder=2
  bubblesLayer.frustumCulled=false
  scene.add(bubblesLayer)

  const meshes=new Map<Species,T.BufferGeometry>()
  const swimmers:Array<()=>void>=[]
  function swimmer(kind:Species,x:number,y:number,size:number,z:number,phase:number,turnHeight:number) {
    const dolphin=kind==='dolphin'
    const speed=dolphin?podSpeed:reefSpeed
    const geometry=meshes.get(kind)??animalGeometry(kind)
    meshes.set(kind,geometry)
    const skin=animalMaterial(kind,time,mood,dark)
    skin.uniforms.phase.value=phase
    const fish=new T.Mesh(geometry,skin)
    scene.add(fish)
    swimmers.push(()=>{
      // Each shoal swims an oval. Keep the leader and its followers on a
      // shared clock so their spacing survives a resize or a long session.
      const margin=dolphin?.133:.084
      const span=Math.max(.05,width.value-2*margin)
      const f=Math.PI*(x+(dolphin?podProgress:reefProgress))
      const path=margin+span*(.5-Math.asin(.978*Math.cos(f))/(2*Math.asin(.978)))
      const facing=Math.tanh(5*Math.sin(f))
      const a=clock*(dolphin?1.16:1.83)+phase
      const lift=1-mood.value
      const bob=(dolphin?.012:.006)*(.36+.64*lift)
      // The far side of the oval is deeper. Ease into the turn, pivot
      // toward the viewer, then bank gently out of the turn.
      const near=.5+.5*facing
      // The adult takes the outside, higher arc at each end. The calf
      // can then follow through the turn without meeting it nose to nose.
      // Fish also fan out by height where the lanes converge.
      const turn=T.MathUtils.smoothstep(Math.abs(Math.cos(f)),dolphin?.56:.86,dolphin?.927:.97)
      const lane=(dolphin?.016:.033)*(1-turn)
      const arc=turn*(turnHeight-y)
      const t=clock*.44-phase*.38
      const airborne=Math.max(0,Math.sin(t))
      // Leave space under the fill caption at the crest of the arc.
      const leap=dolphin?.049*lift*lift*(1-turn):0
      const jump=leap*airborne**12
      const slope=leap*5.28*airborne**11*Math.cos(t)
      const dy=Math.cos(a)*bob*(dolphin?1.16:1.83)+slope
      fish.position.set(path,Math.max(.09+size*.32,y+arc+lane*facing+bob*Math.sin(a)+jump-.005*mood.value),z+.12*near+.02*Math.sin(a))
      fish.scale.setScalar(size*(.88+.12*near))
      const roll=dolphin?-.42+.16*Math.cos(a*.85):.062*Math.sin(a)+.19*Math.cos(f)*(1-facing*facing)
      const yaw=-Math.acos(.987*facing)+.041*Math.sin(a*.6)
      const pitch=Math.atan2(dy,speed)*.73-.18*mood.value
      fish.rotation.set(roll,yaw,pitch,'YZX')
    })
  }

  const podSpeed=.107, reefSpeed=.057
  let podProgress=0, reefProgress=0
  // Start phase, cruising height, length, depth, tail phase, turning height.
  swimmer('dolphin',.40,.274,.213,.18,.4,.322)
  swimmer('dolphin',.225,.265,.15,.06,2.2,.246)
  swimmer('clown',.121,.156,.121,.43,.42,.171)
  swimmer('clown',.038,.149,.086,.48,1.62,.124)
  swimmer('clown',-.017,.177,.067,.41,2.6,.206)
  swimmer('butterfly',.706,.158,.098,.32,.9,.19)
  swimmer('butterfly',.63,.145,.071,.36,1.82,.13)
  swimmer('tang',1.336,.163,.106,-.14,.35,.172)
  swimmer('tang',1.263,.145,.084,-.18,1.2,.121)
  swimmer('tang',1.211,.176,.064,-.16,4.5,.212)

  function draw(dt:number) {
    const k=still.matches?1:1-Math.exp(-dt*2.2)
    mood.value+=(targetMood-mood.value)*k
    dark.value+=(targetDark-dark.value)*k
    const elapsed=dt*(1-.59*mood.value)
    clock+=elapsed
    podProgress+=elapsed*podSpeed/Math.max(.05,width.value-.266)
    reefProgress+=elapsed*reefSpeed/Math.max(.05,width.value-.168)
    time.value=clock
    for(const move of swimmers) move()
    renderer.render(scene,camera)
  }
  function resize() {
    const w=Math.max(host.clientWidth,1), h=Math.max(host.clientHeight,1)
    camera.right=width.value=w/h
    camera.updateProjectionMatrix()
    shafts.position.x=width.value*.5
    shafts.scale.x=width.value
    renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
    renderer.setSize(w,h,false)
    draw(0)
  }
  function loop(now:number) {
    frame=requestAnimationFrame(loop)
    if(now-last<31) return
    draw(Math.min(.09,(now-last)*.001))
    last=now
  }
  function resume() {
    cancelAnimationFrame(frame)
    if(!document.hidden && !still.matches) frame=requestAnimationFrame(loop)
    else draw(0)
  }
  window.addEventListener('pointermove',e=>{
    if(!still.matches) cursor.value.set(e.clientX/host.clientHeight,1-e.clientY/host.clientHeight)
  })
  window.addEventListener('blur',()=>cursor.value.set(-2,-2))
  document.addEventListener('visibilitychange',resume)
  still.addEventListener('change',resume)
  new ResizeObserver(resize).observe(host)
  resize()
  resume()
  return {
    setAtmosphere(value:number,night:boolean) {
      targetMood=T.MathUtils.clamp(value,0,1)
      targetDark=night?1:0
      if(still.matches)draw(0)
    }
  }
}
