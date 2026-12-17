// Produce the desktop icon and a sheet of the actual Three.js models with
// the same lighting, projection and materials used by the live view.
import * as T from 'three'
import { makeStudio } from '../src/studio'
import { model } from '../src/models'
import { duckStudio } from '../src/duck'
import { vessels } from '../src/estimates'

const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
const studio=makeStudio(renderer)
const page=document.createElement('canvas')
const width=page.width=1536
const height=page.height=946
const ctx=page.getContext('2d')!
const backdrop=ctx.createLinearGradient(80,0,width,height)
backdrop.addColorStop(0,'#eefaff')
backdrop.addColorStop(.58,'#c0e6fa')
backdrop.addColorStop(1,'#78b9e0')
ctx.fillStyle=backdrop
ctx.fillRect(0,0,width,height)
ctx.textAlign='center'
ctx.fillStyle='#123e66'
ctx.font='24px "Segoe UI", Tahoma, sans-serif'
const render=(x:number,y:number,w:number,h:number,title:string)=>{
  ctx.drawImage(renderer.domElement,x,y,w,h)
  ctx.fillText(title,x+w/2,y+h+28)
}
const sizes=[
  [60,40,400,330],[465,40,230,330],[716,40,431,330],
  [46,460,660,380],[750,460,740,380]
]
for(const [i,v] of vessels.entries()){
  const [x,y,w,h]=sizes[i]
  renderer.setSize(w*2,h*2,false)
  studio.render(v.key,model(v.key,[.69,.64,.57,.73,.94][i]),w/h)
  render(x,y,w,h,v.name)
}
const duck=duckStudio()
renderer.setSize(1536,1536,false)
renderer.render(duck.scene,duck.camera)
ctx.save()
ctx.translate(1332,339)
ctx.scale(1,.23)
const shadow=ctx.createRadialGradient(0,0,0,0,0,123)
shadow.addColorStop(0,'#042c4d92')
shadow.addColorStop(1,'#042c4d00')
ctx.fillStyle=shadow
ctx.fillRect(-125,-125,250,250)
ctx.restore()
render(1174,50,320,320,'Pip')
Object.assign(window,{artwork:{sheet:page.toDataURL(),duck:renderer.domElement.toDataURL()}})
