import * as T from 'three'
import type { Kind } from './estimates'
import { glass, liquid, surface } from './materials'
import { waterline, type Ring } from './fill'
import { bath, pool } from './bath'
import { bottleCap, pitcherHandle, condensation, airBeads } from './garnish'

type Vessel = 'cup' | 'bottle' | 'jug'
type Design = {
  // Both profiles run from the bottom up, ending at opposite sides of the lip.
  outside: Ring[]
  inside: Ring[]
  capacityY: number
}
const designs: Record<Vessel,Design> = {
  cup: {
    // Pressed tumbler with a heavy polished foot, flutes easing into a
    // continuous shoulder and a rolled, gently flared drinking edge.
    outside: [
      [0,.061],[.533,.061],[.59,.056],[.63,.04],[.643,.018],[.672,.009],
      [.705,.012],[.73,.023],[.746,.048],[.758,.087],[.764,.132],
      [.772,.212],[.783,.31],[.793,.4],[.824,.649],[.855,.9],
      [.883,1.099],[.916,1.266],[.941,1.355],[.966,1.413],
      [.981,1.451],[.99,1.51],[1.004,1.72],[1.027,2.01],
      [1.052,2.245],[1.076,2.437],[1.078,2.455]
    ],
    inside: [
      [.58,.184],[.628,.189],[.661,.204],[.687,.231],[.707,.278],
      [.724,.36],[.753,.594],[.786,.854],[.823,1.098],
      [.851,1.241],[.881,1.345],[.915,1.434],[.932,1.51],
      [.951,1.731],[.976,2.01],[1.004,2.245],[1.027,2.437],[1.028,2.455]
    ],
    capacityY:2.235
  },
  bottle: {
    // Blow-moulded mineral water bottle, inset push-up at the base and
    // rounded shoulders leading into the short collar under the closure.
    outside: [
      [0,.163],[.163,.15],[.26,.088],[.359,.033],[.434,.012],
      [.478,.018],[.52,.047],[.554,.094],[.575,.152],[.584,.214],
      [.588,.302],[.588,.992],[.585,1.046],[.568,1.094],
      [.558,1.14],[.557,1.19],[.566,1.31],[.57,1.52],[.566,1.741],
      [.557,1.861],[.56,1.925],[.573,1.975],[.586,2.027],
      [.588,2.103],[.588,2.602],[.583,2.683],[.566,2.77],
      [.541,2.829],[.495,2.898],[.424,2.972],[.342,3.032],
      [.273,3.078],[.242,3.117],[.231,3.151],[.229,3.316]
    ],
    inside: [
      [.345,.135],[.46,.143],[.511,.158],[.544,.192],[.564,.25],
      [.569,.302],[.569,.992],[.566,1.046],[.549,1.094],[.539,1.14],
      [.538,1.19],[.547,1.31],[.551,1.52],[.547,1.741],[.538,1.861],
      [.541,1.925],[.554,1.975],[.567,2.027],[.569,2.103],[.569,2.602],
      [.564,2.683],[.547,2.77],[.522,2.829],[.476,2.898],[.405,2.972],
      [.323,3.032],[.254,3.078],[.223,3.117],[.212,3.151],[.21,3.316]
    ],
    capacityY:3.05
  },
  jug: {
    // A wash of curvature through the belly and a narrow waist keep the
    // weight low. The spout is pulled out of the lip above the fill line.
    outside: [
      [0,.058],[.508,.058],[.611,.051],[.652,.021],[.689,.009],[.74,.01],
      [.758,.019],[.78,.04],[.787,.072],[.797,.1],[.827,.132],[.864,.169],
      [.91,.246],[.939,.337],[.956,.449],[.96,.581],[.949,.758],
      [.917,.983],[.873,1.191],[.805,1.48],[.758,1.692],[.731,1.886],
      [.724,2.02],[.733,2.144],[.755,2.257],[.789,2.371],
      [.832,2.483],[.844,2.515]
    ],
    inside: [
      [.627,.146],[.678,.15],[.736,.169],[.804,.209],[.849,.262],
      [.881,.344],[.902,.454],[.906,.581],[.895,.758],[.863,.983],
      [.819,1.191],[.751,1.48],[.704,1.692],[.677,1.886],[.67,2.02],
      [.679,2.144],[.701,2.257],[.735,2.371],[.778,2.483],[.79,2.515]
    ],
    capacityY:2.205
  }
}

const tau=2*Math.PI
const soften=(value:number,lo:number,hi:number)=>T.MathUtils.smoothstep(value,lo,hi)

// Round a regular polygon near the bevels. The unscaled interior remains
// circular, preserving the frustum calculation at every liquid level.
function mould(kind:Vessel,angle:number,y:number) {
  if(kind==='bottle')return 1
  const cup=kind==='cup'
  const count=cup?10:14
  const depth=cup?.039:.02
  const envelope=soften(y,.048,cup?.26:.17)*(1-soften(y,cup?1.075:.45,cup?1.43:1.19))
  const x=Math.sin(count*angle*.5)
  return 1-depth*envelope*(1-Math.sqrt(1-.975*x*x))
}

function bottleRibs(rows:Ring[]):Ring[] {
  const out:Ring[]=[]
  for(const row of rows) {
    out.push(row)
    const [radius,y]=row
    if(y!==.302 && y!==2.103)continue
    const count=y===.302?4:3
    for(let i=0;i<count;i++) {
      const centre=y+.089+.162*i
      for(const [dy,dr] of [[-.065,0],[-.04,-.003],[-.023,-.014],[-.012,-.021],
        [0,-.023],[.012,-.021],[.023,-.014],[.04,-.003],[.065,0]]) {
        out.push([radius+dr,centre+dy])
      }
    }
  }
  return out
}
function lathe(rings:Ring[],steps=160) {
  return new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),steps)
}
function shell(kind:Vessel,outer:Ring[],inner:Ring[]) {
  const [ro,y]=outer.at(-1)!
  const ri=inner.at(-1)![0], half=(ro-ri)/2
  const rings=outer.slice()
  for(let i=1;i<12;i++){
    const a=Math.PI*i/12
    rings.push([ri+half*(1+Math.cos(a)),y+half*Math.sin(a)])
  }
  // A single closed shell, including inside wall, lip and thick sole.
  rings.push(...inner.slice().reverse(),[0,inner[0][1]])
  const steps=kind==='cup'?240:kind==='jug'?196:144
  const geo=lathe(rings,steps)
  const p=geo.attributes.position
  const detail=new Float32Array(p.count*2)
  for(let j=0;j<=steps;j++) {
    const angle=j*tau/steps
    for(let i=0;i<rings.length;i++) {
      const k=j*rings.length+i
      const [r,h]=rings[i]
      const outside=i<outer.length
      const radius=outside?r*mould(kind,angle,h):r
      const spout=kind==='jug'?soften(h,2.218,2.59)*Math.max(0,-Math.sin(angle))**15:0
      const heel=kind==='bottle'?Math.cos(5*angle)**2*(1-soften(h,.018,.25))*soften(r,.26,.48):0
      p.setXYZ(k,radius*Math.sin(angle)-.385*spout,h+.082*spout+.049*heel,radius*Math.cos(angle))
      detail[k*2]=i<=outer.length-1?0:i>=outer.length+11?1:.5
      detail[k*2+1]=Math.max(1-soften(h,inner[0][1]-.035,inner[0][1]+.055),soften(h,y-.024,y+.005))
    }
  }
  geo.setAttribute('glassPart',new T.BufferAttribute(detail,2))
  geo.computeVertexNormals()
  // LatheGeometry duplicates the last meridian for UVs. Weld the lighting
  // across that seam so it cannot flash as the model rotates.
  const normals=geo.attributes.normal
  const a=new T.Vector3(),b=new T.Vector3()
  for(let i=0;i<rings.length;i++){
    const j=i+steps*rings.length
    a.fromBufferAttribute(normals,i).add(b.fromBufferAttribute(normals,j)).normalize()
    normals.setXYZ(i,a.x,a.y,a.z)
    normals.setXYZ(j,a.x,a.y,a.z)
  }
  return geo
}

function water(g:T.Group,profile:Ring[],capacity:number,fraction:number) {
  if(fraction<=0)return
  const inside=profile.filter(([,y])=>y<capacity)
  const [r0,y0]=inside.at(-1)!,[r1,y1]=profile[inside.length]
  inside.push([T.MathUtils.lerp(r0,r1,(capacity-y0)/(y1-y0)),capacity])
  const [r,y]=waterline(inside,fraction)
  const base=inside[0][1]
  const depth=y-base
  if(depth<1e-6)return
  const wall=inside.filter(([,h])=>h<y)
  // Keep a short, finely subdivided band near the meniscus for ripples.
  const [lastR,lastY]=wall.at(-1)!
  for(let i=1;i<=8;i++) {
    wall.push([T.MathUtils.lerp(lastR,r,i/8),T.MathUtils.lerp(lastY,y,i/8)])
  }
  const side=new T.Mesh(lathe(wall),liquid(y,base,r))
  side.renderOrder=3
  // Subdivide more densely near the contact line for capillary curvature.
  const rings:Ring[]=Array.from({length:44},(_,i)=>[r*(1-(i/43)**1.45),y])
  const face=new T.Mesh(lathe(rings),surface(y,base,r))
  face.renderOrder=4
  g.add(side,face)
  if(depth>.19)airBeads(g,depth,base,wall)
}

function vessel(g:T.Group,kind:Vessel,fraction:number) {
  const design=designs[kind]
  const outer=kind==='bottle'?bottleRibs(design.outside):design.outside
  const inner=kind==='bottle'?bottleRibs(design.inside):design.inside
  const geometry=shell(kind,outer,inner)
  const back=new T.Mesh(geometry,glass(true)),front=new T.Mesh(geometry,glass(false))
  back.renderOrder=1
  front.renderOrder=6
  g.add(back,front)
  if(kind==='bottle')bottleCap(g)
  if(kind==='jug')pitcherHandle(g)
  water(g,inner,design.capacityY,fraction)
  if(kind!=='jug')condensation(g,outer,kind==='cup'?132:883,(a,y)=>mould(kind,a,y))
}

export function model(kind:Kind,fraction:number) {
  const g=new T.Group()
  if(kind==='bath') bath(g,fraction)
  else if(kind==='pool') pool(g,fraction)
  else vessel(g,kind,fraction)
  const bounds=new T.Box3().setFromObject(g)
  // The body, not the bounding-box center of an asymmetric handle, turns
  // around the vertical axis. The stage keeps the camera fixed.
  g.position.set(0,-(bounds.min.y+bounds.max.y)/2,0)
  return g
}
