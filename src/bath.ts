import { createDuck } from './duck'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clock, pollution, dew } from './materials'
import { waterline, type Ring } from './fill'
import { surface } from './pool'
export { pool } from './pool'

type Point = [number, number, number]
const tau = Math.PI * 2

function part(g: T.Group, geo: T.BufferGeometry, mat: T.Material, pos: Point = [0, 0, 0]) {
  const m = new T.Mesh(geo, mat)
  m.position.set(...pos)
  g.add(m)
  return m
}

function oval(g: T.Group, mat: T.Material, center: Point, radii: Point) {
  const m = part(g, new T.SphereGeometry(1, 32, 20), mat, center)
  m.scale.set(...radii)
  return m
}

function box(g: T.Group, mat: T.Material, center: Point, size: Point, bevel = .012) {
  return part(g, new RoundedBoxGeometry(...size, 2, bevel), mat, center)
}

function tube(g: T.Group, mat: T.Material, radius: number, points: Point[]) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return part(g, new T.TubeGeometry(path, points.length * 8, radius, 16), mat)
}

// Revolve a profile around a softly squared oval. Keep water sections homothetic
// so that the volume of every tapered segment can be integrated exactly.
function shell(profile: Ring[], enamel = false) {
  const points: number[] = [], indices: number[] = [], colors: number[] = []
  const steps = 144
  const porcelain = new T.Color(0xf8fcff), cool = new T.Color(0x6198c8)
  for (let i = 0; i < profile.length; i++) {
    const [radius, y] = profile[i]
    const inner = i > 16
    const shade = inner ? .66 * (1 - T.MathUtils.smoothstep(y, .39, 1.18))
      : .72 * (1 - T.MathUtils.smoothstep(y, .21, .94)) + .25 * Math.exp(-(((y - 1.118) / .04) ** 2))
    const tint = porcelain.clone().lerp(cool, shade)
    for (let j = 0; j < steps; j++) {
      const x = Math.sin(tau*j/steps), z = Math.cos(tau*j/steps)
      const r = radius / (Math.abs(x)**2.75 + Math.abs(z)**2.75)**(1/2.75)
      // Sweep the shoulder up slightly at both ends, above the water line.
      const lift = enamel ? .077 * x**4 * T.MathUtils.smoothstep(y, 1.04, 1.25) : 0
      points.push(x*r, y + lift, z*r*.53)
      if (enamel) {
        const underLip = !inner ? .23 * Math.exp(-(((y - 1.103) / .044) ** 2)) : 0
        const wall = inner ? .3 * Math.exp(-(((y-.47)/.28)**2))*T.MathUtils.smoothstep(radius, .96, 1.33) : 0
        const ao = 1-underLip-wall
        colors.push(ao*tint.r,ao*tint.g,ao*tint.b)
      }
      const a = i*steps + j, b = i*steps + (j+1)%steps
      if (i) indices.push(a-steps, b-steps, a, a, b-steps, b)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  if (enamel) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

const bowl: Ring[] = [
  [1.02,.385], [1.12,.398], [1.22,.434], [1.31,.493], [1.39,.582],
  [1.46,.71], [1.513,.87], [1.55,1.04]
]

function duck(g:T.Group,level:number) {
  const {body,animate}=createDuck()
  const afloat=T.MathUtils.smoothstep(level,.385,.54)
  const seat=new class extends T.Group {
    override updateMatrix(){
      animate(clock.value,pollution.value)
      this.position.set(-.48,Math.max(.385,level-.088)+.006*afloat*Math.sin(clock.value*1.6),-.04)
      this.rotation.y=1.43+.095*afloat*Math.sin(clock.value*.97)
      super.updateMatrix()
    }
  }()
  seat.scale.setScalar(.88)
  seat.add(body)
  g.add(seat)
}

// The outer wall picks up a cool reflection from the sea below. The interior
// also receives a turquoise bounce whose height follows the actual waterline.
function enamel(level:number) {
  return new T.ShaderMaterial({
    vertexColors:true,
    uniforms:{level:{value:level},murk:pollution},
    vertexShader:`
      varying vec3 n, eye, tint, p;
      varying float interior;
      void main() {
        n = normalMatrix*normal;
        p = position;
        tint = color;
        interior = 1.-step(0.,dot(normal.xz,p.xz));
        vec4 point = modelViewMatrix*vec4(position,1.);
        eye = isOrthographic ? vec3(0.,0.,1.) : -point.xyz;
        gl_Position = projectionMatrix*point;
      }`,
    fragmentShader:`
      varying vec3 n, eye, tint, p;
      varying float interior;
      uniform float level, murk;
      void main(){
        vec3 N=normalize(n), V=normalize(eye);
        vec3 R=reflect(-V,N);
        vec3 worldN=N*mat3(viewMatrix);
        float key=dot(worldN,normalize(vec3(-.55,.8,.49)));
        float diff=.58+.43*max(key,0.)+.22*worldN.y;
        vec3 base=tint*max(diff,.1);
        float shade=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float wet=smoothstep(.385,.56,level)*exp(-4.*abs(p.y-level));
        // Contact underneath the toy and stopper remains visible in an empty bath.
        float dist=length((p.xz-vec2(-.48,-.04))*vec2(.89,1.17));
        float contacts=.54*exp(-14.*dist*dist)*exp(-4.*(level-.385))+
            .41*exp(-85.*dot(p.xz-vec2(.94,0.),p.xz-vec2(.94,0.)));
        base*=1.-contacts*(1.-smoothstep(.385,.51,p.y));
        base=mix(base, mix(vec3(.17,.69,.96),vec3(.275,.291,.104),murk),wet*interior*.47);
        float light=pow(max(0.,dot(R,normalize(vec3(-.73,.61,.42)))),31.);
        float strip=exp(-pow(abs(R.x+.68)*23.,2.))*smoothstep(-.7,.1,R.y);
        float horizon=exp(-pow(abs(R.y+.57)*9.,2.));
        base+=vec3(.16,.19,.22)*(.65*horizon+shade)+vec3(.38,.36,.32)*(light+.51*strip);
        gl_FragColor=vec4(base,1.);
        #include <colorspace_fragment>
      }`
  })
}

function foam(g:T.Group, level:number, radius:number) {
  // Two irregular clusters collect at the sides, leaving most of the
  // surface unobscured. Adjacent beads sit slightly inside one another.
  const spots:T.BufferGeometry[]=[]
  for(const [center,spread,count] of [[.78,.52,27],[3.74,.38,21]]){
    for(let i=0;i<count;i++){
      const t=(i/count-.5)*2
      const a=center+spread*t
      const d=.77+.13*Math.sin(25*i+14.3*center+i*i)
      const size=(.027+.046*(.5+.5*Math.cos(i*8.47)))*(1-.45*t*t)
      const x=radius*Math.cos(a)*d, z=radius*.53*Math.sin(a)*d
      spots.push(new T.SphereGeometry(size,16,10).translate(x,level+size*.27,z))
    }
  }
  part(g,mergeGeometries(spots),dew()).renderOrder=3
}

function fixtures(g:T.Group, chrome:T.Material, seal:T.Material){
  // Bridge mixer, fixed to the rolled rim on the short end of the tub.
  const taps = new T.Group()
  taps.position.set(1.69,1.34,0)
  taps.rotation.y=-Math.PI/2
  g.add(taps)
  const cylinder=(r:number,h:number)=>new T.CylinderGeometry(r,r,h,40)
  tube(taps,chrome,.043,[
    [0,.1,0],[0,.35,0],[0,.505,.03],[0,.614,.119],[0,.649,.242],
    [0,.615,.361],[0,.526,.451],[0,.428,.474]
  ])
  part(taps,cylinder(.063,.077),chrome,[0,.421,.474])
  part(taps,cylinder(.05,.019),seal,[0,.383,.474])
  part(taps,cylinder(.062,.084),chrome,[0,.187,0])
  part(taps,cylinder(.054,.514),chrome,[0,.145,0]).rotation.z=Math.PI/2
  for(const side of [-1,1]){
    const x=side*.242
    const spindle:Ring[]=[
      [0,-.032],[.086,-.032],[.091,.006],[.086,.019],[.072,.024],[.062,.038],
      [.056,.085],[.065,.104],[.065,.179],[.058,.202],[.041,.212],[.033,.271],[0,.272]
    ]
    part(taps,new T.LatheGeometry(spindle.map(p=>new T.Vector2(...p)),40),chrome,[x,0,0])
    part(taps,cylinder(.046,.060),chrome,[x,.285,0])
    for(const angle of [0,Math.PI/2]){
      box(taps,chrome,[x,.278,0],[.25,.039,.04],.019).rotation.y=angle
      for(const s of [-1,1]) oval(taps,chrome,[x+.117*s*Math.cos(angle),.278,.117*s*Math.sin(angle)],[.027,.027,.027])
    }
    const cap=new T.MeshStandardMaterial({color:side<0?0xe63a31:0x0c69ba,roughness:.25})
    part(taps,cylinder(.035,.009),cap,[x,.316,0])
  }
}

function feet(g:T.Group,chrome:T.Material) {
  for(const x of [-1,1]) for(const z of [-1,1]){
    const foot=new T.Group()
    g.add(foot)
    foot.position.set(x*1.044,0,z*.492)
    foot.rotation.y=Math.atan2(x*.57,z)
    // Curved castings extend into the underside. The rolled toes wrap
    // around each polished ball with a small reveal between them.
    oval(foot,chrome,[0,.094,.148],[.086,.094,.086])
    tube(foot,chrome,.067,[[0,.125,.151],[0,.208,.107],[0,.277,.111],[0,.404,.018],[0,.439,-.042]])
    oval(foot,chrome,[0,.335,.061],[.139,.139,.082]).rotation.x=-.54
    for(const side of [-1,0,1]){
      const a=.062*side
      tube(foot,chrome,.022,[[0,.269,.16],[a,.206,.164],[a,.152,.198],[a,.087,.232-.024*Math.abs(side)]])
    }
  }
}

export function bath(g:T.Group,fraction:number) {
  const chrome=new T.MeshStandardMaterial({color:0xe0eef8,metalness:.96,roughness:.135})
  const seal=new T.MeshStandardMaterial({color:0x193146,roughness:.49})
  const profile:Ring[]=[
    [0,.205],[1.012,.205],[1.155,.216],[1.27,.254],[1.39,.33],[1.503,.477],
    [1.585,.67],[1.643,.897],[1.682,1.09],[1.716,1.121],[1.771,1.14],
    [1.804,1.173],[1.817,1.208],[1.812,1.24],[1.782,1.269],[1.737,1.28],
    [1.669,1.28],[1.62,1.268],[1.589,1.232],[1.573,1.175],
    ...bowl.slice().reverse(),[0,.385]
  ]
  const [r,level]=waterline(bowl,T.MathUtils.clamp(fraction,0,1))
  part(g,shell(profile,true),enamel(level))
  feet(g,chrome)
  fixtures(g,chrome,seal)
  oval(g,seal,[.94,.386,0],[.09,.006,.09])
  oval(g,chrome,[.94,.393,0],[.083,.01,.083])
  oval(g,chrome,[1.55,1.055,0],[.022,.082,.082])
  oval(g,seal,[1.53,1.036,0],[.011,.018,.052])
  duck(g,level)
  if(fraction>.16)foam(g,level,r)
  if(fraction<=0)return
  const sheet:Ring[]=[[r,level],[0,level]]
  part(g,shell(sheet),surface(level-.385,r))
}
