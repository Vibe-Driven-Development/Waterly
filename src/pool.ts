import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clock, pollution, surge } from './materials'

// A second copy of the pool floor seen through the surface is unnecessary.
// Trace the refracted ray to the tiled floor or an end wall, whichever comes first.
const tiles = `
  float stripe(float x, float h) {
    float aa = max(fwidth(x) * .5, .0002);
    return 1. - smoothstep(h-aa,h+aa,abs(x));
  }

  vec3 basin(vec2 p, vec3 incident, vec3 N, out float travel) {
    vec3 ray = refract(incident,N,.7502);
    vec2 toWall = (vec2(2.,1.)-sign(ray.xz)*p) / max(abs(ray.xz),vec2(.000001));
    float toFloor = depth / max(.1,-ray.y);
    travel = max(0.,min(toFloor,min(toWall.x,toWall.y)));
    vec2 q = p + ray.xz*travel;
    float y = max(0.,depth+ray.y*travel);
    vec2 edges = vec2(2.,1.) - abs(q);
    bool endWall = toWall.x < toFloor && toWall.x < toWall.y;
    vec2 uv = y <= .00001 ? q : endWall ? vec2(y,q.y) : vec2(q.x,y);
    vec2 grid = uv*40.;
    vec2 aa = max(fwidth(grid),vec2(.001));
    vec2 grout = 1.-smoothstep(vec2(.026)-aa,vec2(.026)+aa,abs(fract(grid+.5)-.5));
    float variation = fract(sin(dot(floor(grid),vec2(41.1,17.3)))*321.1);
    vec3 porcelain = vec3(.70,.853,.897)+variation*.055;
    porcelain *= 1.-.098*max(grout.x,grout.y)*(1.-smoothstep(.5,1.8,max(aa.x,aa.y)));
    float lane = fract(q.y*5.)*.2-.1;
    float line = stripe(lane,.010) * (1.-smoothstep(1.84,1.85,abs(q.x)));
    float crossbar = stripe(1.84-abs(q.x),.010)*stripe(lane,.043);
    float target = max(stripe(lane,.009),stripe(y-.092,.009)*stripe(lane,.036));
    float paint = endWall ? target : max(line,crossbar);
    paint *= 1.-step(.8,abs(q.y));
    vec3 tile = mix(porcelain,vec3(.045,.145,.242),paint);
    float shade = 1.-.32*exp(-24.*(max(0.,min(edges.x,edges.y))+y));
    shade *= 1.-.21*smoothstep(.0,.008,y);
    vec3 transmission = exp(-travel*vec3(10.9,4.4,2.5));
    vec3 color = mix(vec3(.005,.46,.77),tile,transmission);
    float submerged = smoothstep(0.,.025,depth);
    color += vec3(.02,.13,.125)*lace(uv*9.)*submerged;
    float rope = (fract(5.*q.y+.44)-.5)*.20;
    shade *= 1.-.20*stripe(rope,.009)*(1.-step(.86,abs(q.y)))*smoothstep(.008,.014,depth);
    return color*shade;
  }
`

// Slopes, caustics and reflections use the same clock as the other vessels.
// Colours in this shader are authored directly for display, as in the glassware.
export function surface(depth:number, bathRadius?:number) {
  const bath = bathRadius !== undefined
  return new T.ShaderMaterial({
    uniforms:{t:clock, murk:pollution, kick:surge, depth:{value:depth}, radius:{value:bathRadius ?? 1}},
    transparent:bath, depthWrite:!bath,
    defines:bath ? { BATH:1 } : {},
    vertexShader:`
      varying vec2 p;
      varying vec3 eye;
      void main() {
        p = position.xz;
        eye = isOrthographic ? vec3(0.,0.,1.)*mat3(modelViewMatrix)
              : (inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz - position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float t, murk, kick, depth, radius;
      varying vec2 p;
      varying vec3 eye;
      float lace(vec2 st) {
        vec2 q = st + .24*sin(st.yx*2.1+vec2(.65,-.7)*t);
        vec2 r = vec2(dot(q,vec2(.62,.78)),dot(q,vec2(-.78,.62)));
        float f = sin(q.x*2.4+.53*t)+cos(r.y*2.65-.46*t)+.79*sin(r.x*3.15+.37*t);
        float d = sin(f*2.3+.85*sin(q.y*3.8-t*.43));
        return .7*exp(-45.*d*d)+.3*exp(-7.*d*d);
      }
      ${bath ? '' : tiles}
      void main() {
        vec3 V = normalize(eye);
        #ifdef BATH
          vec2 q = p*1.8;
          float shore = pow(dot(pow(abs(p)/vec2(radius,.53*radius),vec2(2.75)),vec2(1.)),1./2.75);
          vec2 offset = p-vec2(-.48,-.04);
          float dist = length(offset*vec2(1.,1.16));
          float ring = 37.*dist-2.*t;
        #else
          vec2 q = p*6.8;
        #endif
        float a = sin(dot(q,vec2(2.6,4.6))+t+1.2*sin(2.5*q.y-1.1*t));
        float b = sin(dot(q,vec2(-3.1,6.3))-.9*t+.8*cos(3.*q.x+t));
        float c = sin(dot(q,vec2(7.8,9.7))+1.47*t+1.9*b);
        vec2 tilt = vec2(.6*a-.41*b+.23*c,.7*a+.62*b+.42*c);
        #ifdef BATH
          tilt += .84*offset/(dist+.001)*cos(ring)*exp(-1.7*dist);
        #endif
        tilt *= (.073+.02*kick)*smoothstep(.0,.025,depth);
        vec3 N = normalize(vec3(tilt.x,1.,tilt.y));
        vec3 R = reflect(-V,N);
        float fresnel = .035+.65*pow(1.-clamp(dot(N,V),0.,1.),4.);
        float alpha = 1.;
        #ifdef BATH
          float edge = smoothstep(.72,1.,shore);
          float ao = exp(-11.*dist*dist);
          float path = depth/max(.50,V.y);
          vec3 tile = mix(vec3(.6,.89,.94),vec3(.015,.566,.87),1.-exp(-path*3.5));
          vec3 color = tile + vec3(.028,.129,.12)*lace(2.6*p);
          color *= 1.-.28*edge-.3*ao;
          float yellow = exp(-7.*length(offset+.24*V.xz+.81*tilt));
          color = mix(color,vec3(1.,.76,.12),yellow*.76);
          color += .15*pow(max(0.,sin(ring)),10.)*exp(-1.45*dist);
          color += vec3(.23,.34,.32)*smoothstep(.964,.997,shore);
          alpha = (.62+.36*smoothstep(.0,.35,depth))*smoothstep(0.,.035,depth);
        #else
          float travel;
          vec3 color = basin(p,-V,N,travel);
        #endif
        float wet = smoothstep(.0,.018,depth);
        color = mix(color,vec3(.30,.32,.155)*(.42+dot(color,vec3(.1,.6,.3))),murk*wet);
        float window = smoothstep(.52,.63,R.y)*(1.-smoothstep(.66,.72,R.y));
        float sun = max(0.,dot(R,normalize(vec3(-.41,.66,-.65))));
        float glitter = pow(sun,130.)*.12+pow(sun,680.)*.32;
        float sheen = fresnel+.074*window+.012*(a+b)+glitter;
        color = mix(color,vec3(.86,.987,1.),wet*clamp(sheen,0.,.94)*(1.-.54*murk));
        gl_FragColor = vec4(color,alpha);
      }`
  })
}

type Point = [number,number,number]

// Continuous UVs across the concourse keep the slab joints and steel
// overflow grilles the same width on the short and long sides.
function decking() {
  const canvas=document.createElement('canvas')
  canvas.width=2240
  canvas.height=1220
  const c=canvas.getContext('2d')!
  c.translate(1120,610)
  c.fillStyle='#92a1a5'
  c.fillRect(-1120,-610,2240,1220)
  for(let i=-16;i<16;i++) for(let j=-9;j<9;j++){
    c.fillStyle='hsl(40,17%,'+(80+3*Math.cos(i*37+j*17))+'%)'
    c.fillRect(i*70,j*70,69,69)
  }
  for(let side=0;side<4;side++){
    c.rotate(Math.PI/2)
    const half=side%2===0?500:1000
    const border=1500-half
    c.fillStyle='#314854'
    c.fillRect(-half,-border-42,2*half,19)
    c.fillStyle='#d7e4e4'
    for(let i=-half;i<half;i+=4)c.fillRect(i,-border-41,2.9,17)
    const ao=c.createLinearGradient(0,-border,0,-border-25)
    ao.addColorStop(0,'#062546a9');ao.addColorStop(1,'#06254600')
    c.fillStyle=ao
    c.fillRect(-half,-border-25,2*half,25)
    if(side===0){
      for(let i=0;i<8;i++){
        const x=(i-3.5)*100
        c.shadowColor='#182d40ab'
        c.shadowBlur=16
        c.fillStyle='#203d5c9d'
        c.fillRect(x-17,-border-48,34,32)
        c.shadowBlur=0
        c.fillStyle='#214775'
        c.font='bold 27px Arial'
        c.textAlign='center'
        c.fillText(String(i+1),x,-border-66)
      }
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return new T.MeshStandardMaterial({map,roughness:.68})
}

// 0.08 units per metre. The racing tank is 50 × 25 × 2 m.
// Batch the fittings by material, including the rungs and starting blocks.
export function pool(g:T.Group, fraction:number) {
  const depth=.16*T.MathUtils.clamp(fraction,0,1)
  const bottom=.063, level=bottom+depth
  const steel=new T.MeshStandardMaterial({color:0xe2eff7,metalness:.88,roughness:.19})
  const trim=new T.MeshStandardMaterial({color:0x1e3854,roughness:.48})
  const porcelain=new T.MeshStandardMaterial({color:0xe7eeed,roughness:.33})
  const grip=new T.MeshStandardMaterial({color:0x055cab,roughness:.64})
  const tile=new T.MeshStandardMaterial({color:0x91d1e2,roughness:.35})
  const casing=new T.MeshStandardMaterial({color:0x347fa6,roughness:.46})
  const sections=new Map<T.Material,T.BufferGeometry[]>()
  function add(mat:T.Material, geometry:T.BufferGeometry){
    if(!sections.has(mat))sections.set(mat,[])
    sections.get(mat)!.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  function slab(mat:T.Material,at:Point,size:Point,r=.003,angle=0){
    const geo=r ? new RoundedBoxGeometry(...size,1,r) : new T.BoxGeometry(...size)
    add(mat,geo.rotateZ(angle).translate(...at))
  }
  slab(trim,[0,.019,0],[4.412,.038,2.372],.016)
  slab(steel,[0,.043,0],[4.45,.014,2.41])
  slab(trim,[0,.055,0],[4.43,.012,2.39])
  const ring=new T.Shape()
  ring.moveTo(-2.24,-1.22)
  ring.lineTo(-2.24,1.22);ring.lineTo(2.24,1.22);ring.lineTo(2.24,-1.22);ring.closePath()
  const hole=new T.Path()
  hole.moveTo(-2,-1);hole.lineTo(2,-1);hole.lineTo(2,1);hole.lineTo(-2,1);hole.closePath()
  ring.holes.push(hole)
  const deck=new T.ShapeGeometry(ring)
  const uv=deck.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/4.48+.5,uv.getY(i)/2.44+.5)
  add(decking(),deck.rotateX(-Math.PI/2).translate(0,.24,0))
  for(const side of [-1,1]){
    slab(casing,[0,.139,side*1.104],[4.44,.164,.192],.006)
    slab(casing,[side*2.114,.139,0],[.212,.164,2.018])
    slab(tile,[0,.144,side*1.006],[4,.168,.012],0)
    slab(tile,[side*2.005,.144,0],[.011,.168,2],0)
    // Glazed external mosaic over the concrete shell and under the coping.
    for(let i=0;i<3;i++){
      slab(trim,[0,.097+.042*i,side*1.2],[4.43,.002,.001],0)
      slab(trim,[side*2.22,.097+.042*i,0],[.001,.002,2.39],0)
    }
    for(let i=-26;i<=26;i++){
      slab(trim,[i*.083,.14,side*1.2],[.001,.155,.001],0)
      if(Math.abs(i)<=14)slab(trim,[side*2.22,.14,i*.083],[.001,.155,.001],0)
    }
    slab(porcelain,[0,.2295,side*1.11],[4.48,.02,.22])
    slab(porcelain,[side*2.12,.2295,0],[.24,.02,2.001])
    slab(porcelain,[0,.24,side*1.012],[4.044,.011,.028])
    slab(porcelain,[side*2.012,.24,0],[.028,.011,2])
    for(let i=0;i<8;i++){
      const z=(i-3.5)*.2
      slab(trim,[side*1.999,.144,z],[.003,.163,.018],0)
      slab(trim,[side*1.998,.155,z],[.004,.018,.072],0)
    }
  }
  add(surface(depth),new T.PlaneGeometry(4,2).rotateX(-Math.PI/2).translate(0,level,0))
  for(let i=0;i<8;i++){
    const z=(i-3.5)*.2
    slab(steel,[2.06,.246,z],[.052,.011,.059])
    slab(steel,[2.046,.273,z],[.032,.065,.042],.003,.39)
    slab(porcelain,[2.028,.301,z],[.086,.014,.071],.003,.085)
    slab(grip,[2.028,.309,z],[.084,.005,.069],.002,.085)
    slab(grip,[2.054,.317,z],[.019,.011,.059],.002,.49)
    slab(steel,[1.993,.265,z],[.006,.006,.063],.002)
    for(const dz of [-.029,.029])slab(steel,[1.993,.279,z+dz],[.006,.029,.006],.002)
  }
  for(const x of [-1.72,1.72])for(const side of [-1,1]){
    for(const offset of [-.032,.032]){
      const path=new T.CatmullRomCurve3([
        new T.Vector3(x+offset,.239,side*1.078),new T.Vector3(x+offset,.308,side*1.071),
        new T.Vector3(x+offset,.333,side*1.027),new T.Vector3(x+offset,.306,side*.978),
        new T.Vector3(x+offset,.094,side*.97),new T.Vector3(x+offset,.086,side*1.003)
      ])
      add(steel,new T.TubeGeometry(path,40,.0048,10))
      add(steel,new T.CylinderGeometry(.011,.012,.006,14).translate(x+offset,.243,side*1.078))
    }
    for(let i=0;i<5;i++)slab(steel,[x,.111+.028*i,side*.97],[.065,.004,.016],.001)
  }
  for(const [mat,geometries] of sections)g.add(new T.Mesh(mergeGeometries(geometries),mat))
  if(depth<.012)return
  const ropes=new T.InstancedMesh(new T.CylinderGeometry(.007,.007,.0192,10).rotateZ(Math.PI/2),
    new T.MeshStandardMaterial({roughness:.42}),1800)
  const matrix=new T.Matrix4(),tint=new T.Color()
  for(let lane=0;lane<9;lane++)for(let j=0;j<200;j++){
    const color=j<20||j>=180?0xe73921:lane===0||lane===8?0x168960:
      lane>=3&&lane<=5?0xffcf1a:0x004a9f
    ropes.setMatrixAt(200*lane+j,matrix.makeTranslation(-1.99+.02*j,level+.0015,.2*(lane-4)))
    ropes.setColorAt(200*lane+j,tint.setHex(j%20===0?0xf8fbf4:color))
  }
  g.add(ropes)
}
