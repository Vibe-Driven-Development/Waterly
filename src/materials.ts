import * as T from 'three'

export const clock = { value: 0 }
export const surge = { value: 0 }
export const pollution = { value: 0 }

// Optical layers are composited in display space on an alpha canvas. The
// sky is outside that canvas, so a scene transmission buffer would turn
// transparent areas black. Fresnel edges and a compact two-softbox studio
// give the clear glass a consistent reflected environment at every angle.
const optics = `
  float band(float x,float c,float width){
    float d=(x-c)/width;
    return exp(-d*d);
  }
  float studio(vec3 n){
    float l=.79*band(n.x,-.695,.06)+.46*band(n.x,-.59,.012);
    float r=.62*band(n.x,.795,.035)+.23*band(n.x,.73,.011);
    return (l+r)*(.64+.36*smoothstep(-.64,.68,n.y));
  }
  float fresnel(float facing){
    return .042+.958*pow(max(0.,1.-facing),5.);
  }
`
const waterOptics = `
  uniform float level,base,radius;
  float swell(vec2 xz){
    vec2 p=xz/radius;
    float dist=length(p);
    float rise=.018*exp(-max(0.,1.-dist)*44.);
    float a=sin(3.8*p.x+2.1*p.y+1.24*time);
    float b=cos(4.8*p.y-1.59*time-2.4*p.x);
    float c=sin(8.1*p.x+5.85*p.y+1.97*time);
    // Even at a paper-thin fill the moving edge stays attached.
    float ripple=(.006*a+.004*b+.003*c)*(1.+kick*1.45)*(1.-smoothstep(.83,1.,dist));
    return min(radius*1.1,(level-base)*5.)*(rise+ripple);
  }
`
function shader(fragment:string, options:{
  shared?:string
  inputs?:string
  motion?:string
  uniforms?:Record<string,T.IUniform>
}={}) {
  const shared=`
    uniform float time,kick,murk;
    varying vec3 pos,norm,viewPos;
    ${options.shared??''}
  `
  return new T.ShaderMaterial({
    uniforms:{time:clock,kick:surge,murk:pollution,...options.uniforms},
    vertexShader: shared + `
      ${options.inputs??''}
      void main(){
        pos=position;
        norm=normalMatrix*normal;
        ${options.motion??''}
        vec4 p=modelViewMatrix*vec4(pos,1.);
        viewPos=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: shared + optics + `
      void main(){
        vec3 n=normalize(norm);
        vec3 v=isOrthographic?vec3(0.,0.,1.):normalize(-viewPos);
        float facing=clamp(abs(dot(n,v)),0.,1.);
        float edge=1.-facing;
        ${fragment}
      }`
  })
}

export function glass(back:boolean) {
  const mat=shader(`
    float solid=piece.y;
    float inside=smoothstep(.62,.97,piece.x);
    float lip=4.*piece.x*(1.-piece.x);
    float f=fresnel(facing);
    float stripe=studio(n)*(.48+.46*smoothstep(.2,1.68,pos.y));
    // Narrow total-reflection band where the inside wall meets the heel.
    float dark=band(facing,.355,.052)*.61+band(facing,.13,.043)*.56+.46*f;
    float bright=.57*band(facing,.235,.052)+.28*band(facing,.07,.039);
    vec3 color=mix(vec3(.51,.83,.94),vec3(.026,.208,.326),min(1.,dark+.54*f));
    float alpha=.047+f*.82+.53*dark+.44*bright;
    float bevel=band(facing,.19,.10);
    color=mix(color,vec3(.012,.14,.33),bevel*.89);
    alpha+=bevel*.46;
    // Keep the wall's broad plane clear. Only horizontal rolled edges and
    // the deep base carry the stronger, inverted studio reflection.
    vec3 ray=reflect(-v,n);
    float horizon=smoothstep(-.15,.075,ray.y+.12*ray.x);
    float glint=band(ray.y,-.08,.095)+.66*band(abs(ray.x),.78,.065);
    vec3 thick=mix(vec3(.045,.243,.391),vec3(.59,.88,.955),horizon);
    thick+=vec3(.28,.31,.36)*glint;
    thick+=vec3(.14,.22,.24)*band(n.y,.68,.19);
    color=mix(color,thick,solid);
    alpha=mix(alpha,.35+.37*edge+.12*glint,solid);
    // A fine dark underside makes the lip visible against a bright sky.
    float rim=solid*smoothstep(1.7,2.1,pos.y);
    color=mix(color,vec3(.052,.287,.395),rim*(1.-smoothstep(.0,.72,n.y))*.77);
    // Tapered reflection from the upper-left softbox.
    float sweep=smoothstep(.36,.40,pos.y/2.5+.36*n.x-.24*n.x*n.x);
    float window=.26*band(n.x,-.35,.39)*sweep;
    float spec=stripe+bright*.53+solid*.55*glint+window;
    alpha+=window;
    color=mix(color,vec3(.942,.991,1.),min(1.,spec*1.52));
    alpha=clamp(alpha+.66*stripe+.18*lip+.18*rim,.01,.91);
    gl_FragColor=vec4(color,alpha*(1.-.47*inside)*${back?'.58':'1.'});
  `,{
    inputs:'attribute vec2 glassPart;',
    shared:'varying vec2 piece;',
    motion:'piece=glassPart;'
  })
  mat.transparent=true
  mat.side=back?T.BackSide:T.FrontSide
  mat.depthWrite=false
  return mat
}

export function handle() {
  const mat=shader(`
    vec3 ray=reflect(-v,n);
    float split=smoothstep(-.24,.08,ray.y);
    float f=fresnel(facing);
    vec3 color=mix(vec3(.025,.17,.345),vec3(.59,.86,1.),split);
    float line=band(ray.y,-.18,.105)+studio(n)+.85*band(facing,.48,.066);
    color=mix(color,vec3(.95,1.,1.),min(1.,line));
    color=mix(color,vec3(.04,.18,.255),.74*f);
    gl_FragColor=vec4(color,min(.97,.42+.44*edge+.3*line));
  `)
  mat.transparent=true
  // A handle in front of the pitcher must hide the liquid behind it.
  mat.depthWrite=true
  return mat
}
function waterOptions(level:number,base:number,radius:number) {
  return {
    uniforms:{level:{value:level},base:{value:base},radius:{value:radius}},
    shared:waterOptics,
    motion:'pos.y+=swell(pos.xz)*smoothstep(max(base,level-.09),level,position.y);'
  }
}
export function liquid(level:number,base:number,radius:number) {
  const mat=shader(`
    float y=clamp((pos.y-base)/max(.000001,level-base),0.,1.);
    float x=n.x;
    float f=fresnel(facing);
    float chord=sqrt(max(0.,1.-x*x));
    // Spectral absorption along a chord, with skylight refracted through
    // the top and dark blue bounce reflected through the thick glass foot.
    vec3 transmittance=exp(-chord*vec3(1.98,.32,.067));
    float light=smoothstep(.04,1.,y-.09*x);
    vec3 sky=mix(vec3(.035,.245,.845),vec3(.33,.97,1.),light);
    vec3 col=sky*transmittance;
    col+=vec3(.035,.116,.106)*band(x,-.39,.335);
    col=mix(col,vec3(.009,.31,.53),.55*smoothstep(.42,.98,edge));
    col=mix(col,vec3(.007,.175,.36),.94*f);
    col+=vec3(.12,.30,.23)*band(facing,.405,.064);
    float lens=sin(7.4*x+1.7*sin(3.8*pos.y+time*.68)+time*.26);
    float beam=y-.039*lens-.18*x*x;
    col+=vec3(.15,.29,.196)*band(beam,.1,.055);
    col+=vec3(.29,.36,.28)*band(beam,.055,.014)*band(x,-.14,.63);
    col+=vec3(.076,.175,.112)*band(y,.026,.018);
    col+=vec3(.15,.246,.171)*band(x,.62,.035)*band(y,.25,.31);
    col+=vec3(.12,.14,.12)*band(x,-.49,.102);
    float sheen=smoothstep(.51,.524,y+x*.19-.27*x*x);
    col+=vec3(.10,.13,.055)*sheen*band(x,-.24,.6);
    float d=level+swell(pos.xz)-pos.y;
    col=mix(col,vec3(.005,.25,.455),.64*band(d,.025,.013));
    col+=vec3(.46,.47,.35)*band(d,.005,.009);
    vec3 silt=mix(vec3(.094,.082,.048),vec3(.5,.49,.225),light);
    silt*=.81+.19*facing;
    silt+=vec3(.082,.106,.06)*lens*band(y,.14,.094);
    col=mix(col,mix(col*vec3(.43,.85,.74),silt,smoothstep(.25,1.,murk)),murk);
    col+=vec3(.44,.48,.41)*murk*band(d,.01,.01);
    gl_FragColor=vec4(col,clamp(.815+.15*edge+.1*murk,.0,.99));
  `,waterOptions(level,base,radius))
  mat.transparent=true
  mat.depthWrite=false
  return mat
}
export function surface(level:number,base:number,radius:number) {
  const mat=shader(`
    vec2 p=pos.xz;
    float at=length(p)/radius;
    float h=swell(p);
    vec2 slope=vec2(swell(p+vec2(.006,0.))-h,swell(p+vec2(0.,.006))-h)/.006;
    float wave=clamp(5.*slope.y+2.9*slope.x,-1.,1.);
    float sun=band(wave,-.218,.057)*.32+band(wave,.29,.079)*.13;
    float shore=band(at,.984,.008);
    vec3 color=mix(vec3(.005,.55,.93),vec3(.52,.95,1.),.65+wave*.38);
    color=mix(color,vec3(.28,.32,.148)+.084*wave,murk);
    color*=1.-.39*smoothstep(.925,.992,at);
    color+=vec3(.55,.68,.75)*shore;
    gl_FragColor=vec4(mix(color,vec3(.91,.98,1.),sun),1.);
  `,waterOptions(level,base,radius))
  mat.side=T.DoubleSide
  return mat
}

export function bubble(travel:number) {
  const mat=shader(`
    float spec=pow(max(0.,dot(n,normalize(vec3(-.45,.65,.61)))),24.);
    float shine=spec+pow(edge,1.5)+.35*band(n.y,-.72,.15);
    vec3 tone=mix(vec3(.03,.40,.77),vec3(.26,.21,.08),murk);
    gl_FragColor=vec4(mix(tone,vec3(.77,.98,1.),min(1.,shine*2.)),min(.76,.09+shine*.74));
  `,{
    inputs:'attribute float seed; uniform float travel;',
    uniforms:{travel:{value:travel}},
    motion:'pos.y+=fract(seed+time*(.034+seed*.029))*travel;'
  })
  mat.transparent=true
  mat.depthWrite=false
  return mat
}

export function dew() {
  const mat=shader(`
    vec3 h=normalize(vec3(-.46,.6,.63));
    float spec=pow(max(0.,dot(h,n)),26.);
    float sparkle=pow(max(0.,dot(-h.xy,n.xy))/.756,10.);
    float glint=min(1.,spec+.52*band(n.y,-.64,.21)+.32*sparkle);
    vec3 drop=mix(vec3(.05,.32,.56),vec3(.81,1.,1.),glint);
    drop=mix(drop,vec3(1.),spec);
    gl_FragColor=vec4(drop,.14+.58*pow(edge,.95)+.75*glint);
  `)
  mat.transparent=true
  mat.depthWrite=false
  return mat
}
