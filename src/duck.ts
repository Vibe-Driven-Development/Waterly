import * as T from 'three'

// Model-space profiles from the keel to the crown. Interpolating rings
// lets the bill flatten and broaden independently of its downward sweep.
type Ring = [station:number, centre:number, width:number, depth:number]
function surface(rings:Ring[], sculpt:(x:number,a:number,b:number)=>number[], bill=false){
  const verts:number[]=[], index:number[]=[]
  const n=bill?72:138, steps=6
  for(let i=0;i<=(rings.length-1)*steps;i++){
    const k=Math.min(rings.length-2,Math.floor(i/steps)), t=i/steps-k
    const [h,c,w,d]=rings[k].map((b,j)=>{
      const a=rings[Math.max(0,k-1)][j], f=rings[k+1][j], e=rings[Math.min(k+2,rings.length-1)][j]
      return b+.5*t*(f-a+t*(2*a-5*b+4*f-e+t*(3*b-3*f+e-a)))
    })
    for(let v=0;v<n;v++){
      const u=v*Math.PI*2/n
      verts.push(...sculpt(Math.sin(u)*w,h,c+d*Math.cos(u)))
      const p=n*i+v, q=n*i+(v+1)%n
      if(i)index.push(p-n,q-n,p,p,q-n,q)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setIndex(bill?index.reverse():index)
  geo.computeVertexNormals()
  return geo
}
const headShape:Ring[]=[
  [.313,.148,.001,.001],[.326,.155,.091,.094],[.35,.158,.153,.143],
  [.395,.151,.198,.186],[.46,.137,.226,.213],[.51,.13,.234,.227],
  [.554,.129,.229,.224],[.606,.124,.215,.213],[.66,.116,.188,.187],
  [.708,.11,.145,.149],[.74,.108,.094,.099],[.756,.106,.044,.048],[.76,.105,.001,.001]
]
const downShape:Ring[]=[
  [.002,-.057,.001,.001],[.009,-.055,.125,.173],[.027,-.055,.174,.228],
  [.067,-.056,.226,.292],[.136,-.065,.267,.346],[.214,-.069,.281,.384],
  [.277,-.066,.266,.387],[.324,-.05,.235,.353],[.371,-.023,.193,.291],
  [.396,.019,.163,.227],[.421,.076,.151,.16],[.464,.104,.134,.145],[.52,.12,.057,.058],[.529,.12,.001,.001]
]
const beakShape:Ring[]=[
  [.296,.467,.059,.039],[.328,.469,.091,.046],[.354,.465,.091,.043],
  [.381,.453,.079,.036],[.413,.442,.076,.031],[.448,.434,.08,.026],
  [.481,.431,.083,.022],[.501,.43,.073,.02],[.518,.43,.045,.018],
  [.525,.43,.022,.014],[.528,.43,.001,.001]
]
const bump=(x:number)=>Math.exp(-x*x)
function plumage(area:'head'|'body'|'bill'|'eye'){
  return new T.ShaderMaterial({
    defines:{[area.toUpperCase()]:1},
    vertexShader:`
      varying vec3 p,n,e;
      void main(){
        p=position;
        vec4 q=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        e=-q.xyz;
        gl_Position=projectionMatrix*q;
      }`,
    fragmentShader:`
      varying vec3 p,n,e;
      float hash(vec3 a){
        a=fract(a*.1031);
        a+=dot(a,a.zyx+31.32);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec3 a){
        vec3 b=floor(a),f=fract(a);
        f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(b),hash(b+vec3(1,0,0)),f.x),
          mix(hash(b+vec3(0,1,0)),hash(b+vec3(1,1,0)),f.x),f.y),
          mix(mix(hash(b+vec3(0,0,1)),hash(b+vec3(1,0,1)),f.x),
          mix(hash(b+vec3(0,1,1)),hash(b+vec3(1)),f.x),f.y),f.z)-.5;
      }
      float spot(vec2 a){return exp(-dot(a,a));}
      void main(){
        vec3 N=normalize(n);
        vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(e);
        float edge=1.-clamp(dot(N,V),0.,1.);
        float key=dot(N,normalize(vec3(-.45,.78,.54)));
        float l=smoothstep(-1.,1.,key);
        vec3 col;
        float x=abs(p.x), y=p.y, z=p.z;
        #ifdef EYE
          vec2 h=N.xy;
          col=mix(vec3(.027,.018,.026),vec3(.35,.185,.089),smoothstep(.55,.86,length(h)));
          col*=1.-.74*smoothstep(.8,.97,length(h));
          col+=vec3(.145,.085,.043)*spot((h-vec2(.02,-.55))*vec2(2.,5.));
          col+=vec3(.34,.45,.51)*smoothstep(.0,.81,h.y)*(1.-edge);
          col+=vec3(1.)*(1.-smoothstep(.14,.23,length(h-vec2(-.25,.38))));
          col+=vec3(.85)*(1.-smoothstep(.025,.087,length(h-vec2(.06,.23))));
        #elif defined(BILL)
          float t=smoothstep(.35,.497,z);
          float slit=.448-.024*t+.011*smoothstep(.07,.096,x)-.013*sin(t*3.14);
          float line=1.-smoothstep(.001,.004,abs(y-slit));
          col=mix(vec3(.76,.303,.154),vec3(1.,.622,.346),l);
          col=mix(col,vec3(.47,.222,.16),.62*(1.-smoothstep(.33,.405,z)));
          col=mix(col,vec3(.42,.22,.18),.42*smoothstep(.475,.497,z)*(1.-smoothstep(.013,.03,x)));
          float nose=length(vec2((x-.033+.095*(z-.391))/.005,(z-.391)/.011));
          col=mix(col,vec3(.28,.106,.055),smoothstep(.45,.478,y)*(1.-smoothstep(.45,1.2,nose)));
          col=mix(col,vec3(.24,.106,.068),.87*line);
          col+=.32*spot((N.xy-vec2(-.23,.54))*5.);
        #else
          float d=noise(p*vec3(140.,235.,63.));
          float broad=noise(p*vec3(46.,40.,20.));
          float fade=1.-smoothstep(.002,.009,length(fwidth(p)));
          float grain=.56*d*fade+.44*broad;
          float feather=.021*grain;
          float pigment=0., cream=0., shadow=0.;
          #ifdef HEAD
            float cap=.606+.079*smoothstep(.12,.35,z)-.05*(1.-smoothstep(-.09,.08,z));
            pigment=smoothstep(cap-.028,cap+.017,y+feather);
            float streak=.535+.097*(z-.07)-.016*spot(vec2((z-.092)*17.,0.));
            float extent=abs(y-streak)-.028-.009*smoothstep(.19,.28,z);
            float mask=(1.-smoothstep(-.012,.014,extent+feather))*smoothstep(-.069,.025,z)*(1.-smoothstep(.264,.311,z));
            pigment=max(pigment,mask);
            pigment=max(pigment,.88*spot(vec2((z-.087)*19.,(y-.452+feather)*32.)));
            cream=1.-smoothstep(.372,.469,y+feather);
            shadow=.36*spot(vec2((z-.26)*19.,(y-.552)*19.));
            shadow+=.35*spot(vec2(x*9.,(y-.444)*20.))*smoothstep(.26,.347,z);
          #else
            float mantle=y-.187-.28*(z+.17)+feather;
            pigment=smoothstep(-.035,.045,mantle)*(1.-smoothstep(.014,.153,z));
            pigment*=1.-.85*spot(vec2((z+.239)*10.,(y-.246+feather-.16*(z+.24))*18.));
            pigment*=1.-.7*spot(vec2((z+.113)*15.,(y-.33+feather)*24.));
            cream=smoothstep(.02,.231,z+.2-y*.73);
            // A folded wing sweeps up into the mantle at the tail.
            float u=(z+.117)/.195;
            float v=(y-.197+.036*u-.025*u*u)/.098;
            float wing=length(vec2(u,v))+feather*2.8;
            float fold=smoothstep(.112,.214,x);
            float cover=fold*(1.-smoothstep(.76,1.12,wing));
            pigment=mix(pigment,.46+.24*v+.17*broad,cover);
            pigment*=1.-.76*cover*spot(vec2((u+.16)*1.84,(v-.13-u*.22)*2.6));
            shadow=.57*smoothstep(.225,.389,y)*smoothstep(-.134,.118,z);
            shadow+=.19*fold*exp(-pow(abs(wing-1.)*6.,2.));
            shadow+=.27*(1.-smoothstep(.01,.095,y));
          #endif
          vec3 gold=mix(vec3(.873,.445,.093),vec3(1.,.887,.392),l);
          vec3 toast=mix(vec3(.212,.10,.05),vec3(.571,.326,.134),l);
          toast+=vec3(.145,.123,.072)*broad;
          col=mix(gold,vec3(1.,.933,.71)*(.76+.24*l),cream*.88);
          col=mix(col,toast,pigment);
          col*=1.-shadow*vec3(.68,.93,1.);
          col+=vec3(.27,.223,.162)*grain;
          float fuzz=pow(edge,2.34)*(.49+.51*N.y);
          col+=vec3(1.,.834,.566)*(.31*fuzz+.34*pow(max(dot(N,normalize(vec3(.72,.67,.03))),0.),6.));
          col+=vec3(.094,.063,.042)*pow(max(0.,key),6.);
        #endif
        gl_FragColor=vec4(col,1.);
      }`
  })
}

export function createDuck(){
  const body=new T.Group(),head=new T.Group(), face=new T.Group()
  body.add(new T.Mesh(surface(downShape,(x,y,z)=>{
    const tail=T.MathUtils.clamp((-z-.262)/.202,0,1)
    const u=(z+.117)/.195
    const v=(y-.197+.036*u-.025*u*u)/.098
    const wing=1-T.MathUtils.smoothstep(Math.hypot(u,v),.34,1.14)
    return [x*(1+.112*wing-.18*tail),y+.117*tail*tail,z-.042*tail**3]
  }),plumage('body')),head)
  head.position.set(0,.53,.125)
  face.position.copy(head.position).negate()
  head.add(face)
  face.add(new T.Mesh(surface(headShape,(x,y,z)=>{
    const cheek=bump((y-.465)/.061)*bump((z-.239)/.103)
    const socket=bump((y-.555)/.049)*bump((z-.262)/.045)
    return [x*(1+.071*cheek-.037*socket),y,z+.011*cheek-.005*socket]
  }),plumage('head')))
  face.add(new T.Mesh(surface(beakShape,(x,z,y)=>[x,y+.009*(x/.092)**2,.345+(z-.345)*.83],true),plumage('bill')))
  const eyes:T.Mesh[]=[]
  for(const side of [-1,1]){
    const eye=new T.Mesh(new T.SphereGeometry(1,44,32),plumage('eye'))
    eye.position.set(.179*side,.551,.258)
    eye.rotation.y=side*.934
    eye.scale.set(.043,.042,.022)
    eyes.push(eye)
    face.add(eye)
  }
  function animate(t:number,mood:number,look=0){
    const pace=t
    head.rotation.set(-.132+.427*mood+.025*Math.sin(pace*1.21),-.074+look+.045*Math.sin(pace*.83),.026*Math.sin(pace*.79),'YXZ')
    head.position.y=.504-.022*mood
    const blink=Math.pow(Math.max(0,Math.sin(pace*1.48-.64)),260)
    for(const eye of eyes)eye.scale.y=.042*(1-.95*blink)*(1-.32*mood)
  }
  animate(0,0)
  return {body,animate}
}

export function duckStudio(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(20,1,.05,12)
  const duck=createDuck()
  duck.body.rotation.y=1.045
  scene.add(duck.body)
  camera.position.set(.022,.756,2.785)
  camera.lookAt(.022,.364,0)
  return {scene,camera,...duck}
}

export function mountDuck() {
  const studio=duckStudio()
  const restAngle=studio.body.rotation.y
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'})
  renderer.setSize(420,420,false)
  const pond=document.querySelector('.duck-pond')!
  renderer.domElement.setAttribute('role','img')
  renderer.domElement.setAttribute('aria-label','Pip the mallard duckling')
  pond.replaceChildren(renderer.domElement)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const icons=[...document.querySelectorAll<HTMLImageElement>('img.duck')].map(el=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=el.closest('.splash-pond')?420:160
    canvas.className='duck'
    canvas.setAttribute('aria-hidden','true')
    el.replaceWith(canvas)
    return canvas.getContext('2d')!
  })
  let mood=0,target=0,look=0,last=0,frame=0,elapsed=0
  function draw(t:number){
    if(!still.matches && !document.hidden) frame=requestAnimationFrame(draw)
    if(t && t-last<41)return
    if(t && last)elapsed+=Math.min(t-last,100)*.001*(1-.35*mood)
    last=t
    mood=still.matches?target:T.MathUtils.lerp(mood,target,.145)
    const sec=still.matches?0:elapsed
    studio.animate(sec,mood,look*.084)
    studio.body.rotation.y=restAngle+.028*Math.sin(sec*.84)
    renderer.render(studio.scene,studio.camera)
    for(const ctx of icons) {
      if(!ctx.canvas.isConnected || (!still.matches && !ctx.canvas.offsetWidth))continue
      ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
      ctx.drawImage(renderer.domElement,0,0,ctx.canvas.width,ctx.canvas.height)
    }
  }
  function resume(){cancelAnimationFrame(frame);draw(0)}
  window.addEventListener('pointermove',e=>{if(!still.matches)look=e.clientX/innerWidth*2-1})
  window.addEventListener('blur',()=>{look=0})
  document.addEventListener('visibilitychange',resume)
  still.addEventListener('change',resume)
  resume()
  return (value:number)=>{target=value;if(still.matches)resume()}
}
