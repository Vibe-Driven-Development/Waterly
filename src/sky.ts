import * as T from 'three'

// One full-screen pass. Both paintings share the moon, aurora and horizon
// coordinates, so all weather can use the same scene-space masks.
const weather = `
uniform sampler2D daySky, nightSky;
uniform float time, murk, night;
uniform vec2 resolution;
varying vec2 st;

float hash(vec2 p) {
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float bell(float d) {
  return exp(-d*d);
}
float stars(vec2 p,float t) {
  vec2 grid=p*resolution/65.;
  vec2 id=floor(grid);
  float phase=hash(id);
  vec2 jitter=vec2(hash(id+3.73),hash(id+1.215))-.5;
  vec2 local=abs(fract(grid)-.5-.7*jitter)*65.;
  float pulse=pow(.5+.5*cos(t*(.86+phase)+71.*phase),5.);
  float flare=bell(local.x*1.66)*bell(local.y*.28)+bell(local.y*1.66)*bell(local.x*.28);
  return smoothstep(.54,.83,phase)*(.32*bell(length(local)*.95)+pulse*(.42*flare+.13*bell(length(local)*.21)));
}
float rain(vec2 p,float t,float density) {
  vec2 point=vec2(p.x+.17*p.y,p.y-t)*vec2(.04,.014)*density;
  float seed=hash(floor(point));
  vec2 drop=fract(point)-vec2(.13+.74*fract(seed*381.),.5);
  return smoothstep(.64,.83,seed)*bell(drop.x*29.)*bell(drop.y*4.3);
}
float cloudCover(vec2 p,float t) {
  // Advect four cloud layers at different velocities.
  mat2 turn=mat2(1.57,1.25,-1.25,1.57);
  p.x+=t*.064;
  float mass=.53*noise(p);
  p=turn*p;
  mass+=.26*noise(p+t*.049);
  p=turn*p;
  mass+=.135*noise(p);
  mass+=.075*noise(turn*p-t*.068);
  return mass;
}

void main() {
  vec2 p=vec2(st.x,1.-st.y);
  float storm=smoothstep(.57,.99,murk);
  float silt=.6*murk+.4*smoothstep(.32,.94,murk);
  float t=time;
  vec2 uv=st;
  float swell=0.;
  float foam=0.;
  float rays=0.;
  if(p.y>.615) {
    // Refract the textured sea with the gradient of two crossing wave trains.
    // Anchor the horizon, leave the wind turbines still and damp at depth.
    float nearSurface=bell((p.y-.666)/.063)*smoothstep(.615,.647,p.y);
    vec2 a=vec2(16.,15.),b=vec2(41.,-23.),c=vec2(97.,38.);
    float w1=dot(p,a)+1.32*t;
    float w2=dot(p,b)-1.85*t;
    float w3=dot(p,c)+2.42*t+.74*sin(w1);
    swell=.65*sin(w1)+.24*sin(w2)+.11*sin(w3);
    vec2 slope=.65*a*cos(w1)+.24*b*cos(w2)+.11*c*cos(w3);
    uv.y+=nearSurface*(.007+.004*storm)*swell;
    uv.x+=nearSurface*.00036*slope.x;
    // A band of moving highlights that follows the crest of the ocean.
    float crest=.655-.009*cos(16.*p.x-2.37)+.0048*sin(23.*p.x+.19)+.0032*cos(8.*p.x);
    float web=sin(82.*p.x+6.*swell-1.8*t)+cos(620.*uv.y-2.*swell+2.23*t);
    foam=bell((1.-uv.y-crest)/.018)*smoothstep(1.38,1.98,web);
    float path=p.x+(.45-p.x)*(p.y-.65)*.54+.012*sin(2.*p.x+.8*t);
    rays=bell((p.y-.747)/.107)*smoothstep(.646,.72,p.y)*
      pow(.5+.5*cos(55.*path+2.*sin(12.*path+.56*t)+.5*sin(158.*path+.74*t)),4.);
  }

  // The shaders work in the wallpaper's display space. Do not tone map
  // or apply a second sRGB conversion to the two already-encoded images.
  vec3 color=texture2D(daySky,uv).rgb;
  if(night>0.) color=mix(color,texture2D(nightSky,uv).rgb,night);

  float luma=dot(color,vec3(.2126,.7152,.0722));
  float water=smoothstep(.615,.682,1.-uv.y);
  if(p.y<.615) {
    float sky=1.-smoothstep(.374,.595,p.y);
    float ribbon=sky*smoothstep(.045,.28,color.g-color.r)*smoothstep(.41,.89,color.g);
    float drift=.5+.5*sin(13.*p.x+6.*p.y-.82*t+1.3*sin(7.*p.x+t*.43));
    float curtain=pow(.5+.5*cos(77.*p.x+15.*p.y-1.51*t+2.8*drift),5.);
    color+=ribbon*(drift*.11+curtain*.09)*mix(vec3(.58,.99,.8),vec3(.15,1.,.53),night);
    color+=vec3(.65,.92,1.)*stars(p,t)*sky*(.22+.78*night);
    float moon=bell(length((p-vec2(.156,.215))*vec2(1.5,1.))/.058);
    color+=night*moon*(.045+.021*sin(.88*t))*vec3(.63,.85,1.);
    if(storm>.001) {
      float n=cloudCover(p*vec2(5.,9.),t);
      float ceiling=1.-smoothstep(.19,.63,p.y-.38*(n-.5));
      float cover=smoothstep(.18,.62,n)*ceiling;
      vec3 cloud=mix(vec3(.055,.09,.16),vec3(.47,.54,.6),n*n);
      cloud*=1.-.52*night;
      color=mix(color,cloud,storm*cover*.92);
      float drizzle=rain(p*resolution,t*452.,1.)+.53*rain(p*resolution,t*705.,.68);
      color+=vec3(.52,.8,1.)*(storm*.19*drizzle)*smoothstep(0.,.175,p.y);
    }
    color=mix(color,vec3(luma)*vec3(.71,.84,1.),.41*storm);
  }

  color*=1.-.34*storm*(1.-water);
  if(p.y>.615) {
    color+=vec3(.08,.65,.64)*rays*.19+vec3(.71,.97,1.)*foam*.43;
    vec3 sediment=mix(vec3(.052,.24,.23),vec3(.44,.43,.19),smoothstep(.55,1.,murk));
    float plume=.55+.45*sin(13.*p.x+27.*p.y+.58*t+sin(12.*p.x-.46*t)*2.);
    vec3 haze=sediment*(.24+.78*luma+.16*plume)*(1.-.36*night);
    color=mix(color,haze,water*silt*.83);
    color*=1.-.43*water*storm;
  }
  // A storm should feel darker than a clear night, without dimming the UI.
  float blackout=smoothstep(.78,1.,murk);
  vec3 stormLight=vec3(.019,.039,.067)+vec3(.066,.119,.155)*luma;
  color=mix(color,stormLight,.83*blackout);
  gl_FragColor=vec4(color,1.);
}
`

export function makeSky(host:HTMLElement) {
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  host.style.pointerEvents='none'
  host.style.backgroundSize='100% 100%'
  host.style.backgroundImage='url("./day.png")'
  let targetNight=0
  let targetMurk=0
  let requestDraw=()=>{}
  const api={
    setAtmosphere(mood:number,night:boolean) {
      targetMurk=T.MathUtils.clamp(mood,0,1)
      targetNight=Number(night)
      host.style.backgroundImage=night?'url("./night.png")':'url("./day.png")'
      requestDraw()
    }
  }

  let renderer:T.WebGLRenderer
  try {
    renderer=new T.WebGLRenderer({antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
  } catch {
    // CSS keeps the same scene and theme if hardware acceleration is unavailable.
    return api
  }
  const canvas=renderer.domElement
  canvas.style.cssText='display:block;width:100%;height:100%'
  canvas.setAttribute('aria-hidden','true')
  const loader=new T.TextureLoader()
  const textures=['./day.png','./night.png'].map(url=>loader.loadAsync(url))
  Promise.all(textures).then(([daySky,nightSky])=>{
    const scene=new T.Scene()
    const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    const uniforms={
      daySky:{value:daySky},nightSky:{value:nightSky},
      time:{value:0},night:{value:targetNight},murk:{value:targetMurk},
      resolution:{value:new T.Vector2()}
    }
    const material=new T.ShaderMaterial({
      uniforms,depthWrite:false,depthTest:false,
      vertexShader:`
        varying vec2 st;
        void main(){
          st=uv;
          gl_Position=vec4(position.xy,0.,1.);
        }
      `,
      fragmentShader:weather
    })
    const screen=new T.Mesh(new T.PlaneGeometry(2,2),material)
    screen.frustumCulled=false
    scene.add(screen)
    let frame=0, last=0
    function draw(now:number) {
      frame=0
      if(document.hidden) return
      if(!still.matches) frame=requestAnimationFrame(draw)
      if(!still.matches && last && now-last<1000/25) return
      const dt=Math.min(.12,(now-last)/1000)
      const blend=still.matches?1:1-Math.exp(-dt*4.6)
      last=now
      if(!still.matches) uniforms.time.value+=dt*(1+.3*T.MathUtils.smoothstep(uniforms.murk.value,.57,.99))
      uniforms.night.value=T.MathUtils.lerp(uniforms.night.value,targetNight,blend)
      uniforms.murk.value=T.MathUtils.lerp(uniforms.murk.value,targetMurk,blend)
      if(Math.abs(uniforms.night.value-targetNight)<.001) uniforms.night.value=targetNight
      renderer.render(scene,camera)
    }
    requestDraw=()=>{
      if(!frame && !document.hidden) frame=requestAnimationFrame(draw)
    }
    function resize() {
      const w=Math.max(1,host.clientWidth), h=Math.max(1,host.clientHeight)
      const pixelRatio=Math.min(devicePixelRatio,1.5,Math.sqrt(1750000/(w*h)))
      const width=Math.round(w*pixelRatio), height=Math.round(h*pixelRatio)
      renderer.setSize(width,height,false)
      uniforms.resolution.value.set(width,height)
      last=0
      requestDraw()
    }
    host.append(canvas)
    resize()
    new ResizeObserver(resize).observe(host)
    still.addEventListener('change',requestDraw)
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) {
        cancelAnimationFrame(frame)
        frame=0
      } else requestDraw()
    })
  }).catch(()=>{
    // Leave the local wallpaper visible if a texture could not be decoded.
    canvas.remove()
    renderer.dispose()
  })
  return api
}
