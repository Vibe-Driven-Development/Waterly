import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Kind } from './estimates'

// Fixed product views. The yaw axis passes through the vessel's body,
// regardless of asymmetrical handles, taps, spouts and pool ladders.
export const views:Record<Kind,[number,number,number,number]>={
  cup:[2.48,3.2,15,0],
  bottle:[1.52,4.12,13,-8],
  jug:[3.36,3.42,16,-12],
  bath:[4.34,3.52,31,-26],
  pool:[5.24,3.64,34,-31]
}
const rad=Math.PI/180
const minPitch=-10,maxPitch=13
type Frame={radius:number,halfHeight:number,base:number,offset:number}

// Compute the envelope of a complete turntable revolution once, using the
// actual vertices rather than the corners of a spinning bounding box.
// The same fixed projection frames a full one and any partial copies.
function envelope(kind:Kind,object:T.Group):Frame {
  const p=new T.Vector3()
  const el=views[kind][2]
  const lo=(el+minPitch)*rad,hi=(el+maxPitch)*rad
  let radius=0,halfHeight=0,base=Infinity
  object.updateWorldMatrix(true,true)
  object.traverseVisible(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    const pos=mesh.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
      const r=Math.hypot(p.x,p.z)
      const y=Math.abs(p.y)
      const angle=T.MathUtils.clamp(Math.atan2(r,y),lo,hi)
      radius=Math.max(radius,r)
      halfHeight=Math.max(halfHeight,y*Math.cos(angle)+r*Math.sin(angle))
      base=Math.min(base,p.y)
    }
  })
  return {radius,halfHeight,base,offset:object.position.y}
}

function ground(kind:Kind,base:number) {
  const [x,z,power]={
    cup:[.93,.93,2],bottle:[.56,.56,2],jug:[.83,.83,2],
    bath:[1.44,.74,2.6],pool:[2.19,1.16,14],
  }[kind]
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{power:{value:power}, strength:{value:kind==='bath' ? .32 : .4}},
    vertexShader:`
      varying vec2 xy;
      void main(){
        xy=(uv-.5)*3.42;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 xy;
      uniform float power, strength;
      void main() {
        vec2 p=abs(xy);
        float d=pow(pow(p.x,power)+pow(p.y,power),1./power);
        float tight=1.-smoothstep(.7,1.12,d);
        float soft=1.-smoothstep(.22,1.57,d);
        gl_FragColor=vec4(.018,.125,.21,strength*(.43*tight+.57*soft));
      }`
  })
  const plane=new T.Mesh(new T.PlaneGeometry(x*3.42,z*3.42),mat)
  plane.rotation.x=-Math.PI/2
  plane.position.y=base-.008
  plane.renderOrder=-5
  return plane
}

export function makeStudio(renderer:T.WebGLRenderer) {
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,100)
  const generator=new T.PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  scene.environment=generator.fromScene(room,.032).texture
  room.dispose()
  generator.dispose()
  const hemi=new T.HemisphereLight(0xecf8ff,0x7392b2,.8)
  const key=new T.DirectionalLight(0xfff7ec,1.35)
  key.position.set(-4,6,3)
  const rim=new T.DirectionalLight(0xc2ebff,.55)
  rim.position.set(4,3,-5)
  const pivot=new T.Group()
  scene.add(hemi,key,rim,pivot)
  const frames=new Map<Kind,Frame>()
  const shadows=new Map<Kind,T.Mesh>()
  function render(kind:Kind,object:T.Group,aspect:number,yaw=0,pitch=0,night=false) {
    let frame=frames.get(kind)
    if(!frame) {
      frame=envelope(kind,object)
      frames.set(kind,frame)
      shadows.set(kind,ground(kind,frame.base))
    }
    const shadow=shadows.get(kind)!
    if(pivot.children[0]!==object) {
      pivot.clear()
      object.position.set(0,frame.offset,0)
      pivot.add(object,shadow)
    }
    const [,,elevation,azimuth]=views[kind]
    const tilt=(elevation+T.MathUtils.clamp(pitch,minPitch,maxPitch))*rad
    const half=Math.max(frame.halfHeight,frame.radius/aspect)*1.065
    camera.left=-half*aspect;camera.right=half*aspect
    camera.bottom=-half;camera.top=half
    camera.position.set(0,17*Math.sin(tilt),17*Math.cos(tilt))
    camera.lookAt(0,0,0)
    camera.updateProjectionMatrix()
    key.color.setHex(night?0xc1dfff:0xfff7ec)
    hemi.intensity=night ? .56 : .8
    scene.environmentIntensity=night ? .38 : .52
    pivot.rotation.y=azimuth*rad+yaw
    renderer.clear()
    renderer.render(scene,camera)
  }
  return {render,clear:()=>pivot.clear()}
}
