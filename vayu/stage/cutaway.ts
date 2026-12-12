import {Group,BufferGeometry,Vector3,ShaderMaterial} from 'three'
import {V,roll,tilt,yaw,clamp,soft,range,mix} from './space'
import {alloy} from './metal'
import {Piston} from './pistons'
import type {Lens} from './optics'
import type {Director} from './director'

export class Cutaway{
 assemblies:Piston[]=[]
 brass=alloy()
 pivot=new Group()
 amount=0
 selected=1
 x=0
 y=0
 span=0
 spin=0
 targetSpin=0
 constructor(public lens:Lens,cores:BufferGeometry[]){
    lens.insert.add(this.pivot)
    lens.loupe.position.z=772
    lens.insert.visible=false
    this.assemblies=cores.map((g,i)=>{
      const p=new Piston(i,this.pivot,this.brass,g)
      p.root.position.set(0,13,0)
      return p
    })
 }
 place(d:Director,enabled:boolean,dt:number){
    const {w}=d,width=w.width,height=w.height
    const rate=d.reduced?1:soft(dt,13)
    this.amount=mix(this.amount,+enabled,rate)
    if(!enabled||this.amount<.02){this.lens.insert.visible=false;return}
    this.lens.insert.visible=true
    const i=d.selector
    this.assemblies.forEach((p,j)=>p.root.visible=i===j)
    const a=this.assemblies[i]
    if(this.selected!==i){
        this.selected=i;this.spin=this.targetSpin=0
    }
    const pressed=w.state.press[i]
    const touch=range(this.amount,0,1)
    a.update(pressed,0,touch)
    this.spin=mix(this.spin,this.targetSpin,rate)
    this.pivot.quaternion.copy(yaw(-10)).multiply(roll(90))
    a.root.quaternion.copy(yaw([22,-19,-16][i]+this.spin))
    const narrow=w.compact
    const size=narrow?Math.min(width*.78,height*.56):Math.min(width*.35,height*.68)
    this.span=size
    const scale=size/232*(.86+.14*touch)
    this.x=width*(narrow?.5:.788)
    this.y=(narrow?Math.min(height*.72,height-146-size*.11):height*.758)+(1-touch)*73
    const camera=this.lens.loupe
    camera.left=-this.x/scale
    camera.right=(width-this.x)/scale
    camera.top=this.y/scale
    camera.bottom=-(height-this.y)/scale
    camera.updateProjectionMatrix()
 }
}
