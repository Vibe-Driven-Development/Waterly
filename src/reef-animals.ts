import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [x:number, y:number, z:number]
type Section = [x:number, y:number, z:number, radius:number, depth:number]
export type Species = 'dolphin' | 'clown' | 'tang' | 'butterfly'
const speciesIndex = {dolphin:0,clown:1,tang:2,butterfly:3}

// Loft elliptical cross sections along the spine or a fin. The major
// axis of each fin tapers toward the trailing edge and bends at the tip.
function loft(controls:Section[], axis:'x'|'y'|'z') {
  const steps=axis==='x'?40:22
  const points:number[]=[], indices:number[]=[]
  const along=axis==='x'?5:4
  const n=(controls.length-1)*along
  for(let i=0;i<=n;i++) {
    const k=Math.min(controls.length-2,Math.floor(i/along))
    const t=i/along-k
    const p=controls[k], q=controls[k+1]
    const a=controls[Math.max(0,k-1)], b=controls[Math.min(controls.length-1,k+2)]
    const [x,y,z,r,d]=p.map((v,j)=>{
      const out=(q[j]-a[j])*.5, into=(b[j]-v)*.5
      return v+(out+(3*(q[j]-v)-2*out-into+(2*(v-q[j])+out+into)*t)*t)*t
    })
    for(let j=0;j<steps;j++){
      const angle=j*2*Math.PI/steps
      const u=Math.cos(angle)*Math.max(r,.0004), v=Math.sin(angle)*Math.max(d,.0004)
      if(axis==='x') points.push(x,y+u,z+v)
      if(axis==='y') points.push(x+u,y,z+v)
      if(axis==='z') points.push(x+u,y+v,z)
      if(i===0) continue
      const l=i*steps+j, m=i*steps+(j+1)%steps
      indices.push(l-steps,m-steps,l,m-steps,m,l)
    }
  }
  // Keep normals pointing out, including the mirrored flippers.
  const index=axis==='x'?0:axis==='y'?1:2
  const backwards=controls.at(-1)![index]<controls[0][index]
  if(backwards !== (axis==='y')) indices.reverse()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function oval(center:Point,radius:Point) {
  return new T.SphereGeometry(1,28,18).scale(...radius).translate(...center)
}

export function animalGeometry(kind:Species) {
  const dolphin=kind==='dolphin'
  const body=new Array<T.BufferGeometry>()
  // Part tags let the skin, fins, eyes and muzzle move as one mesh.
  function part(g:T.BufferGeometry,tag:number) {
    g.deleteAttribute('uv')
    const count=g.attributes.position.count
    g.setAttribute('part',new T.BufferAttribute(new Float32Array(count).fill(tag),1))
    body.push(g)
  }
  if(dolphin) {
    part(loft([
      [-.419,-.028,0,.009,.009],[-.378,-.021,0,.025,.017],[-.292,-.006,0,.046,.035],
      [-.18,.006,0,.069,.057],[-.037,.015,0,.097,.085],[.127,.017,0,.109,.094],
      [.221,.011,0,.104,.091],[.306,.005,0,.087,.082],[.367,.004,0,.07,.063],
      [.402,.002,0,.053,.052],[.429,-.007,0,.034,.041],[.452,-.012,0,.023,.034],
      [.481,-.01,0,.017,.023],[.497,-.008,0,.012,.013],[.505,-.008,0,0,0]
    ],'x'),0)
    // Sickle-shaped dorsal fin with a long, recurved tip.
    part(loft([
      [-.037,.082,0,.124,.026],[-.023,.112,0,.075,.019],
      [-.039,.156,0,.044,.011],[-.067,.194,0,.033,.008],
      [-.103,.218,0,.024,.005],[-.138,.226,0,0,0]
    ],'y'),1)
    for(const side of [-1,1]) {
      part(loft([
        [-.418,-.028,0,.024,.012],[-.428,-.031,.044*side,.059,.014],
        [-.455,-.035,.106*side,.046,.009],[-.492,-.031,.151*side,.021,.006],
        [-.525,-.018,.174*side,0,0]
      ],'z'),2)
      part(loft([
        [.185,-.031,.052*side,.048,.022],[.155,-.056,.092*side,.048,.016],
        [.101,-.088,.129*side,.039,.011],[.041,-.115,.15*side,.021,.007],
        [-.005,-.125,.164*side,0,0]
      ],'z'),1)
    }
  } else {
    const clown=kind==='clown', tang=kind==='tang'
    // Each section gives the centre, half height and girth. The three
    // profiles have different foreheads, shoulders and caudal peduncles.
    const spine:Section[]=clown?[
      [-.34,0,0,.037,.023],[-.264,0,0,.056,.04],[-.174,.012,0,.103,.066],
      [-.046,.009,0,.148,.09],[.102,.008,0,.184,.11],[.216,.006,0,.165,.096],
      [.3,.001,0,.116,.077],[.37,-.011,0,.077,.057],[.41,-.016,0,.043,.038],
      [.438,-.018,0,.018,.018],[.443,-.018,0,0,0]
    ]:tang?[
      [-.345,0,0,.029,.018],[-.29,0,0,.042,.022],[-.204,.001,0,.115,.046],
      [-.093,.001,0,.18,.072],[.065,.008,0,.223,.094],[.199,.015,0,.199,.086],
      [.299,.016,0,.143,.069],[.364,.003,0,.08,.051],[.408,-.009,0,.037,.029],
      [.439,-.009,0,.02,.013],[.445,-.009,0,0,0]
    ]:[
      [-.322,.006,0,.029,.016],[-.256,.004,0,.081,.032],[-.181,.018,0,.167,.054],
      [-.069,.018,0,.233,.075],[.077,.012,0,.24,.085],[.206,.01,0,.207,.073],
      [.298,0,0,.127,.061],[.345,-.021,0,.063,.04],[.395,-.039,0,.025,.021],
      [.476,-.043,0,.014,.011],[.489,-.044,0,0,0]
    ]
    part(loft(spine,'x'),0)
    // Sculpt the fan from top to bottom, keeping the trailing edge
    // curved and paper thin and rounding the tips.
    const fin:Section[]=clown?[
      [0,-.109,0,0,0],[.012,-.101,0,.032,.004],[.027,-.072,0,.077,.009],
      [.053,-.033,0,.111,.014],[.054,0,0,.114,.016]
    ]:tang?[
      [-.091,-.175,0,0,0],[-.065,-.153,0,.038,.003],[-.021,-.106,0,.058,.005],
      [.018,-.055,0,.06,.01],[.063,-.024,0,.087,.016],[.068,0,0,.09,.017]
    ]:[
      [-.01,-.105,0,0,0],[.01,-.096,0,.038,.004],[.035,-.063,0,.07,.01],
      [.062,-.031,0,.095,.012],[.074,0,0,.101,.016]
    ]
    const mirror=fin.slice(0,-1).reverse().map(([x,y,z,r,d]):Section=>[x,-y,z,r,d])
    part(loft([...fin,...mirror],'y').translate(clown?-.46:tang?-.434:-.446,0,0),2)

    const dorsal:Section[]=clown?[
      [-.282,.054,0,0,0],[-.247,.09,0,.064,.005],[-.206,.119,0,.073,.012],
      [-.15,.132,0,.065,.014],[-.066,.148,0,.046,.014],[.012,.167,0,.05,.012],
      [.108,.172,0,.046,.009],[.162,.166,0,.029,.007],[.211,.145,0,0,0]
    ]:tang?[
      [-.304,.061,0,0,0],[-.267,.089,0,.065,.007],[-.193,.131,0,.089,.012],
      [-.098,.189,0,.052,.016],[.016,.204,0,.05,.013],[.111,.206,0,.035,.011],
      [.2,.187,0,.022,.009],[.276,.146,0,0,0]
    ]:[
      [-.297,.061,0,0,0],[-.288,.12,0,.096,.007],[-.265,.154,0,.114,.009],
      [-.196,.194,0,.095,.012],[-.078,.238,0,.058,.013],[.052,.222,0,.06,.012],
      [.143,.211,0,.04,.009],[.242,.166,0,0,0]
    ]
    part(loft(dorsal,'x'),1)
    const lower:Section[]=[
      [-.291,-.032,0,0,0],[-.248,-.076,0,.062,.006],[-.179,-.102,0,.063,.01],
      [-.082,-.124,0,.059,.014],[.014,-.13,0,.04,.01],[.10,-.12,0,0,0]
    ]
    part(loft(lower,'x').scale(1,clown?1.09:tang?1.36:1.55,1),1)
    for (const s of [-1,1]) {
      const g=clown?.094:tang?.082:.073
      part(loft([[.175,-.002,g*s,.015,.026],[.145,-.013,(g+.017)*s,.035,.04],
        [.095,-.033,(g+.034)*s,.044,.053],[.046,-.045,(g+.045)*s,.037,.049],
        [.019,-.051,(g+.05)*s,.018,.033],[.012,-.05,(g+.051)*s,0,0]],'z'),3)
    }
  }
  for(const side of [-1,1]) {
    const [x,y,z,r] = dolphin?[.315,-.003,.081,.0115]:kind==='clown'?[.299,.035,.073,.03]:
      kind==='tang'?[.293,.047,.068,.029]:[.29,.025,.061,.027]
    // The eyeball follows the taper of the face so its rim sits flush.
    function eye(radius:number,thickness:number,zOffset:number,tag:number,dx=0,dy=0){
      const globe=oval([dx,dy,zOffset*side],[r*radius,r*radius,r*thickness])
      globe.rotateY(side*.3)
      globe.translate(x,y,z*side)
      part(globe,tag)
    }
    eye(1.27,.5,0,4)
    eye(.945,.43,r*.28,5)
    eye(.235,.09,r*.684,7,-r*.28,r*.35)
  }
  return mergeGeometries(body)
}

export function animalMaterial(kind:Species, time:T.IUniform, mood:T.IUniform, dark:T.IUniform) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{time,mood,dark,species:{value:speciesIndex[kind]},phase:{value:0}},
    vertexShader:`
      uniform float time, mood, phase, species;
      attribute float part;
      varying vec3 local, n, world;
      varying float tag;
      void main(){
        bool dolphin=species<.5;
        local=position;
        tag=part;
        vec3 p=position;
        float tail=1.-smoothstep(-.55,.105,p.x);
        float rhythm=time*(dolphin?4.2:7.5)+phase;
        float beat=sin(rhythm+p.x*4.6);
        float amt=1.-.56*mood;
        if(dolphin){
          p.y+=tail*tail*(.117*beat*amt-.054*mood);
          if(part==1. && p.y<0.) p.y+=.022*smoothstep(.057,.16,abs(p.z))*sin(rhythm-.74)*amt;
        } else {
          p.z+=tail*tail*.17*beat*amt;
          if(part==3.) {
            float bend=1.-smoothstep(.014,.178,p.x);
            p.z+=sign(p.z)*bend*(.024+.043*sin(rhythm+.9)*amt);
            p.y+=bend*(.032*cos(rhythm)*amt-.037*mood);
            p.x+=bend*.022*sin(rhythm+.43)*amt;
          }
          p.y-=tail*tail*.058*mood;
        }
        vec4 w=modelMatrix*vec4(p,1.);
        world=w.xyz;
        // Follow the slope of the flexing spine with the skin normals.
        vec3 norm=normal;
        float u=clamp((p.x+.55)/.655,0.,1.);
        float slope=tail*tail*4.6*cos(rhythm+p.x*4.6)-12.*tail*u*(1.-u)*beat/.655;
        norm.x-=slope*amt*(dolphin?.117*norm.y:.17*norm.z);
        n=normalize(normalMatrix*norm);
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 local,n,world;
      varying float tag;
      uniform float time,mood,dark,species;
      void main(){
        vec3 N=normalize(n);
        vec3 lightDir=normalize(vec3(-.35,.77,.6));
        float x=local.x,y=local.y;
        vec3 ink=vec3(.015,.067,.15), pearl=vec3(.92,1.,1.);
        vec3 color;
        float gleam=.45;
        if(species<.5){
          // White-sided dolphin. Two pale brushstrokes flank the cape,
          // converging into a silver stripe along the caudal peduncle.
          vec3 cape=vec3(.029,.084,.154);
          float bridge=y-.023-.045*exp(-pow(abs(x-.143)*7.6,2.));
          color=mix(vec3(.396,.603,.722),cape,smoothstep(-.018,.004,bridge));
          float belly=y+.044-.028*smoothstep(.193,.437,x)+.007*cos(21.*x);
          color=mix(pearl,color,smoothstep(-.012,.004,belly));
          float flank=y+.018-.022*sin(10.*x-.6);
          float wid=.029+.015*sin(9.*x-.42);
          color=mix(color,vec3(.77,.912,.957),.83*(1.-smoothstep(.0,.018,abs(flank)-wid))*
            smoothstep(-.404,-.273,x)*(1.-smoothstep(.222,.351,x)));
          float trail=y-.046-.12*x-.048*sin(5.*x+.5);
          color=mix(color,vec3(.58,.745,.855),.81*(1.-smoothstep(.004,.018,abs(trail)))*
            smoothstep(-.35,-.2,x)*(1.-smoothstep(.019,.15,x)));
          float mask=y+.01-.015*sin(15.*x+3.);
          color=mix(color,cape,smoothstep(.218,.308,x)*(1.-smoothstep(.007,.024,abs(mask))));
          if(tag==1.){
            float saddle=x+.013+1.23*max(0.,y-.157);
            color=mix(cape,vec3(.56,.738,.832),smoothstep(-.003,.015,-saddle)*smoothstep(.098,.146,y));
            if(y<0.)color=mix(cape,vec3(.325,.469,.596),smoothstep(.088,.168,abs(local.z)));
          }
          if(tag==2.)color=mix(cape,vec3(.3,.51,.67),smoothstep(.04,.17,abs(local.z)));
          gleam=.31;
        } else if (species<1.5) {
          // Orange ocellaris. Let the three white bars curve with the body.
          float band=min(abs(x-.194+.91*y*y+.069*y)-.039,
            min(abs(x+.078+.56*y*y)-.039-.059*exp(-pow(abs(y-.022)*16.,2.)),abs(x+.268)-.021));
          vec3 coal=vec3(.081,.044,.078);
          color=mix(vec3(.91,.155,.002),vec3(1.,.611,.037),clamp(.55+2.6*y,0.,1.));
          if(tag==0.){
            float aa=clamp(fwidth(band)*.63,.002,.013);
            color=mix(coal,color,smoothstep(.016-aa,.016+aa,band));
            color=mix(pearl,color,smoothstep(-aa,aa,band));
          }
          if(tag==2.){
            float d=length((local.xy+vec2(.31,0.))*vec2(1.,1.43));
            color=mix(color,coal,smoothstep(.155,.173,d));
            color=mix(color,pearl,smoothstep(.189,.199,d));
          }
          if(tag==1.){
            float edge=y>0.?y-.218+.71*(x-.03)*(x-.03):abs(y)-.196+1.92*(x+.105)*(x+.105);
            color=mix(color,coal,smoothstep(-.027,-.013,edge));
            color=mix(color,pearl,smoothstep(-.008,.006,edge));
          }
        } else if(species<2.5){
          // Powder-blue surgeonfish, lemon dorsal and mask, crescent tail.
          vec3 lemon=vec3(1.,.86,.042);
          color=mix(vec3(.08,.19,.78),vec3(.08,.866,1.),.56+1.93*y);
          float collar=x-.216-.27*y-.955*y*y;
          color=mix(color,vec3(.003,.037,.12),smoothstep(-.008,.003,collar));
          float throat=y+.083-.29*(x-.246);
          color=mix(color,pearl,smoothstep(.147,.222,x)*(1.-smoothstep(-.017,.022,throat)));
          color=mix(color,pearl,.87* smoothstep(-.11,-.052,-y)*(1.-smoothstep(.015,.027,abs(collar))));
          color=mix(color,lemon,1.-smoothstep(.017,.025,length(vec2((x+.261)*.68,y))));
          if(tag==1.){
            color=y>0.?mix(lemon,pearl,smoothstep(.231,.261,y)):mix(vec3(.037,.22,.66),pearl,smoothstep(.185,.226,-y));
          }
          if(tag==2.){
            float arc=x+.417+2.34*y*y;
            color=mix(ink,pearl,smoothstep(-.023,-.009,arc));
            color=mix(color,ink,smoothstep(.043,.062,arc));
          }
          if(tag==3.)color=mix(vec3(.024,.388,.816),vec3(.19,.923,1.),smoothstep(.055,.17,x));
        } else {
          // Copperband butterflyfish. Black-edged copper saddles, pearl
          // ground and a large false eye at the rear of the dorsal fin.
          vec3 copper=mix(vec3(1.,.324,.008),vec3(1.,.751,.047),.61+1.23*y);
          float face=abs(x-.292+.235*y)-.027;
          float band=min(face,min(abs(x-.126+.17*y+.187*y*y)-.043,
            min(abs(x+.055+.112*y+.238*y*y)-.048,abs(x+.231+.062*y)-.04)));
          float aa=clamp(fwidth(band)*.58,.003,.011);
          color=mix(ink,pearl,smoothstep(.009-aa,.009+aa,band));
          color=mix(copper,color,smoothstep(-aa,aa,band));
          if(tag==2.)color=mix(pearl,copper,smoothstep(.33,.36,-x)*(1.-smoothstep(.409,.42,-x)));
          if(tag==3.)color=mix(pearl,copper,.44);
          float spot=length(local.xy-vec2(-.205,.197));
          color=mix(pearl,color,smoothstep(.061,.071,spot));
          color=mix(ink,color,smoothstep(.041,.051,spot));
        }
        if(species>.5 && tag<.5) {
          float row=floor(y*63.);
          vec2 cell=fract(vec2(x*58.+.5*mod(row,2.),y*63.))-.5;
          float scale=length(cell*vec2(1.,.84));
          // Fade subpixel scale details into the base coat at icon sizes.
          float detail=1.-smoothstep(.003,.009,length(fwidth(local.xy)));
          color+=detail*.058*(exp(-pow(abs(scale-.33)*15.,2.))-.5);
          color*=1.-.15*exp(-pow(abs(x-.176-1.3*y*y)*82.,2.));
          color=mix(color,pearl,.3*smoothstep(.071,.206,-y));
        }
        if(species>.5 && tag>0. && tag<4.){
          vec2 ray=tag==2.?vec2(-x-.285,y):tag==3.?vec2(.191-x,y+.012):vec2(abs(y),x*.67);
          float ripple=cos(48.*atan(ray.y,ray.x));
          color*=.946+.094*ripple*(1.-smoothstep(.004,.016,length(fwidth(local.xy))));
          if(tag==3.){
            float edge=length((local.xy-vec2(.18,-.008))*vec2(1.,1.21));
            color=mix(color,ink,smoothstep(.148,.158,edge)*.84);
            color=mix(color,pearl,smoothstep(.165,.182,edge)*.86);
          }
        }
        // Keep the mouth on the actual surface, even when the animal
        // turns head-on or lowers its jaw as the water clouds over.
        if(tag==0.){
          bool dolphin=species<.5;
          float tip=dolphin?.505:species<1.5?.443:species<2.5?.445:.489;
          float t=smoothstep(tip-(dolphin?.184:.073),tip,x);
          float jaw=dolphin?mix(-.024,-.009,t):species<1.5?-.018:species<2.5?-.009:-.044;
          jaw+=(1.-t)*(.009-.024*mood)-(dolphin?.007:.003)*sin(t*3.14159);
          float aa=clamp(fwidth(y-jaw)*.54,.0006,.007);
          float width=dolphin?.0026:.0033;
          float crease=1.-smoothstep(width-aa,width+aa,abs(y-jaw));
          vec3 lip=species>1.5&&species<2.5?vec3(.38,.53,.65):vec3(.018,.027,.061);
          color=mix(color,lip,crease*smoothstep(0.,.18,t));
        }
        if(tag>=4.){
          vec3 iris=mix(vec3(.198,.111,.032),vec3(.995,.75,.19),.52-.48*N.y);
          if(species<.5)iris=vec3(.19,.315,.433);
          color=tag==4.?iris:(tag==7.?pearl:vec3(.012,.042,.083));
          gleam=tag==5.?.28:.03;
        }
        float light=max(0.,dot(N,lightDir));
        float shine=pow(max(0.,dot(N,normalize(lightDir+vec3(0.,0.,1.)))),30.);
        float rim=pow(1.-abs(N.z),3.);
        color*=.777+.373*light;
        color+=gleam*.56*shine+rim*vec3(.06,.115,.13);
        float caustic=sin(world.x*77.+time+2.*sin(world.y*48.+time*.75));
        color+=max(0.,N.y)*pow(abs(caustic),12.)*.061*(1.-mood);
        color=mix(color,vec3(dot(color,vec3(.3,.58,.12))),.69*mood);
        color=mix(color,vec3(.19,.32,.255),mood*.2);
        color*=mix(vec3(1.),vec3(.74,.852,.965),dark)*(1.-.49*smoothstep(.76,1.,mood));
        gl_FragColor=vec4(color,1.);
      }`
  })
}
