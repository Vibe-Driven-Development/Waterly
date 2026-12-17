import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bubble, dew, handle } from './materials'
import type { Ring } from './fill'

const tau=2*Math.PI

export function bottleCap(g:T.Group) {
  const blue=new T.MeshPhysicalMaterial({
    color:0x0468bc,roughness:.34,clearcoat:.22,clearcoatRoughness:.25
  })
  const seam=new T.MeshStandardMaterial({color:0x083a74,roughness:.45})
  const collar=new T.MeshPhysicalMaterial({
    color:0xb6e4f1,roughness:.16,transparent:true,opacity:.57,clearcoat:.64
  })
  function shell(profile:Ring[],material:T.Material) {
    const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),120)
    g.add(new T.Mesh(geo,material))
  }
  // Shoulder stop, tamper band and the recessed edge beneath the lid.
  shell([[.23,3.145],[.269,3.149],[.285,3.157],[.286,3.17],[.278,3.177],[.23,3.18]],collar)
  shell([[.23,3.21],[.253,3.21],[.264,3.219],[.264,3.266],[.26,3.27],[.23,3.27]],blue)
  shell([[.248,3.255],[.249,3.30]],seam)
  shell([[.22,3.28],[.261,3.28],[.27,3.288],[.271,3.54],[.268,3.555],
    [.257,3.568],[.238,3.576],[.211,3.579],[.201,3.575],[.19,3.574],[0,3.574]],blue)
  const ribs:T.BufferGeometry[]=[]
  for(let i=0;i<60;i++){
    const angle=tau*i/60
    ribs.push(new T.CapsuleGeometry(.0058,.214,2,6)
      .translate(.271*Math.sin(angle),3.418,.271*Math.cos(angle)))
  }
  g.add(new T.Mesh(mergeGeometries(ribs),blue))
}

export function pitcherHandle(g:T.Group) {
  // Hot glass is drawn from the upper attachment. The broad oval grip
  // gradually narrows and folds back into a teardrop at the lower joint.
  const path=new T.CatmullRomCurve3([
    [.713,2.061],[.874,2.103],[1.108,2.131],[1.285,2.085],
    [1.396,1.948],[1.424,1.765],[1.4,1.525],[1.339,1.253],
    [1.235,1.009],[1.098,.844],[.931,.761]
  ].map(([x,y])=>new T.Vector3(x,y,0)))
  const points:number[]=[],faces:number[]=[]
  const steps=96,count=28
  for(let j=0;j<=steps;j++){
    const t=j/steps,centre=path.getPointAt(t),d=path.getTangentAt(t)
    const joint=Math.exp(-t*t*268)+.87*Math.exp(-((t-1)**2)*160)
    const radius=.082+.008*Math.cos(Math.PI*t)+.047*joint
    const halfWidth=.115+.025*Math.sin(Math.PI*t)+.055*joint
    for(let k=0;k<count;k++){
      const a=k*tau/count,c=Math.cos(a),s=Math.sin(a)
      points.push(centre.x-radius*c*d.y,centre.y+radius*c*d.x,halfWidth*s)
      if(!j)continue
      const i=j*count+k,n=j*count+(k+1)%count
      faces.push(i-count,n-count,i, i,n-count,n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const grip=new T.Mesh(geo,handle())
  grip.renderOrder=2
  g.add(grip)
}

export function airBeads(g:T.Group,depth:number,bottom:number,profile:Ring[]){
  const beads:T.BufferGeometry[]=[]
  let state=8647
  const random=()=>(state=state*16807%2147483647)/2147483647
  const minimum=Math.min(...profile.map(p=>p[0]))
  for(let i=0;i<Math.ceil(depth*10);i++){
    const angle=random()*tau
    const d=minimum*(.25+.67*random())
    const size=.004+.017*random()**2
    const bead=new T.SphereGeometry(size,9,7)
      .translate(Math.sin(angle)*d,bottom+.03,Math.cos(angle)*d)
    const seeds=new Float32Array(bead.attributes.position.count).fill(random())
    bead.setAttribute('seed',new T.BufferAttribute(seeds,1))
    beads.push(bead)
  }
  const flecks=new T.Mesh(mergeGeometries(beads),bubble(depth-.094))
  flecks.renderOrder=5
  g.add(flecks)
}

export function condensation(g:T.Group,wall:Ring[],seed:number,mould:(a:number,y:number)=>number) {
  const beads=[]
  const rand=()=>(seed=seed*16807%2147483647)/2147483647
  const height=wall.at(-1)![1]
  for(let i=0;i<43;i++){
    const y=.38+rand()*(height-.77)
    const end=wall.findIndex(([,h])=>h>=y)
    if(end<1)continue
    const [r0,y0]=wall[end-1],[r1,y1]=wall[end]
    const angle=rand()*tau
    const radius=T.MathUtils.lerp(r0,r1,(y-y0)/(y1-y0))*mould(angle,y)
    const size=(.005+.018*rand()**3)*radius
    beads.push(new T.SphereGeometry(1,10,7).scale(size,size*(1.07+.44*rand()),size*.79)
      .translate(0,y,radius+size*.09).rotateY(angle))
  }
  const drops=new T.Mesh(mergeGeometries(beads),dew())
  drops.renderOrder=7
  g.add(drops)
}
