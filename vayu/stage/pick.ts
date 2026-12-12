import {Vector2,Vector3,Raycaster,Mesh,Object3D} from 'three'
import {V,clamp} from './space'
import {lip} from './player'
import {valveCenter} from './pistons'
import {World,framing,type View} from './world'
export const names={
  lungs:'Lungs',lip:'Embouchure',throat:'Airway',head:'Head',trunk:'Chest',
  right:'Right arm',left:'Left arm',fingers:'Fingering',hand:'Grip',
  mouthpiece:'Mouthpiece',leadpipe:'Leadpipe',bell:'Bell',tuning:'Tuning slide',key:'Water key',
  valve1:'Valve 1',valve2:'Valve 2',valve3:'Valve 3',slide1:'First slide',slide2:'Second slide',slide3:'Third slide',
  suit:'Trousers',chair:'Armchair',stage:'Musician'
} as const
export type Part=keyof typeof names
export type Mark={part:Part,spot:Vector3,vertex?:number}
export const keys=['J','K','L']
export const valve=(i:number):Part=>('valve'+(i+1)) as Part
export const index=(p?:Part)=>p?.startsWith('valve')?Number(p.slice(-1))-1:-1
export const groupOf=(p:Part)=>p==='lip'||p==='mouthpiece'?'mouth':p==='lungs'||p==='trunk'?'lungs':''
export function anchor(w:World,p:Part){
 const {player:r,state}=w
 const at=(x:number,y:number,z:number)=>r.horn.at(V(x,y,z))
 const chest=(x:number,y:number,z:number)=>r.trunk.at(V(x,y,z))
 const i=index(p)
 if(i>=0)return r.horn.at(valveCenter(i).add(V(0,-26,-1)))
 switch(p){
    case 'lungs':return chest(0,488-13*(state.fill-.65),18)
    case 'trunk':return chest(0,425,6)
    case 'head':return r.head.at(V(0,797,46))
    case 'lip':return at(-1.8,-1,0)
    case 'throat':return r.head.at(V(0,708,94))
    case 'right':case 'left':return r.elbows[p==='right'?0:1].clone()
    case 'fingers':return at(190,39,46)
    case 'hand':return at(238,-91,-19)
    case 'mouthpiece':return at(35,0,0)
    case 'leadpipe':return at(82,0,0)
    case 'bell':return at(515,17,-40)
    case 'tuning':return at(385+state.slide,-28,-13)
    case 'key':return at(423+state.slide,-51,-10)
    case 'slide1':return at(159,-39,-16)
    case 'slide2':return at(234,-44,22)
    case 'slide3':return at(367,-35,-21)
    case 'suit':return V(334,33,75)
    case 'chair':return V(-19,61,63)
    default:return V(156,232,9)
 }
}
type Angle=[number,number,number,number?]
const study:Record<Part,Angle>={
  lungs:[399,12,3],lip:[37,-10,3,19],throat:[284,-4,2],head:[365,19,5],trunk:[695,16,3],
  right:[588,-44,15],left:[568,162,11],fingers:[224,36,26],hand:[217,144,-10],
  mouthpiece:[89,-7,3,21],leadpipe:[151,4,16],bell:[231,58,12],tuning:[196,25,16],key:[94,42,-16],
  valve1:[192,-24,5],valve2:[192,18,6],valve3:[192,28,5],slide1:[171,-6,-8],slide2:[99,18,-22],slide3:[167,55,5],
  suit:[1069,37,18],chair:[1440,-63,22],stage:[1950,13,7,31]
}
export function inspect(w:World,p:Part,custom?:Mark):View{
 const aspect=w.view.aspect
 const [h,y,e,fov=23]=study[p]
 const target=anchor(w,p)
 // Retain the actual point on long components when inspecting by touch.
 if(custom?.part===p){
   const k=custom.vertex
   if(k!==undefined&&['left','right','head','trunk','fingers','hand'].includes(p))
      target.lerp(V().fromBufferAttribute(w.player.surf.attributes.position,k),.74)
   if(p==='chair'||p==='suit')target.lerp(custom.spot,.66)
   if(p==='bell'||p==='tuning'||p==='leadpipe'||p.startsWith('slide'))target.lerp(w.player.horn.at(custom.spot),.65)
 }
 const tall=clamp((1.12-aspect)*1.16)
 const slim=(p==='bell'||p==='lip'||p==='fingers'||p==='mouthpiece'||p==='lungs')?1.12:.8
 const height=h*Math.max(1,slim/Math.max(.365,aspect))
 target.y-=height*(.015+.044*tall)
 return framing(target,height,y,e,fov)
}
export class Picker{
 ray=new Raycaster()
 pickable:Mesh[]=[]
 constructor(public w:World){
   const add=(o:Object3D)=>{if(o instanceof Mesh&&o.name in names)this.pickable.push(o)}
   w.horn.root.traverse(add)
   w.bench.traverse(add)
   this.pickable.push(w.player.skin,w.lungs.shell)
 }
 hit(x:number,y:number):Mark|undefined{
   const {w,ray}=this,{player:r}=w
   ray.setFromCamera(new Vector2(x/w.width*2-1,1-y/w.height*2),w.view)
   const hits=ray.intersectObjects(this.pickable,false)
   const first=hits.find(h=>h.object.visible)
   if(!first)return
   const spot=first.point.clone()
   if(first.object===r.skin){
     const i=first.face!.a
     const data=r.surf.attributes
     const bone=V().fromBufferAttribute(data.rest,i)
     const a=data.mask.getX(i),b=data.mask.getY(i),p=data.mask.getZ(i)
     const finger=p>.39
     // The outer shell is intentionally transparent. Let a ray reach
     // the lung surface under the chest and upper arm.
     const lung=hits.find(v=>v.object===w.lungs.shell)
     let part:Part
     if(finger)part=a>b?'fingers':'hand'
     else if(lung)part='lungs'
     else if(a+b>.59)part=a>b?'right':'left'
     else if(bone.distanceTo(lip)<40)part='lip'
     else if(bone.y>708)part='head'
     else if(bone.y>588&&Math.abs(bone.x)<67)part='throat'
     else part='trunk'
     return {part,spot,vertex:i}
   }
   const part=first.object.name as Part
   if(part!=='chair'&&part!=='suit')w.horn.root.worldToLocal(spot)
   return {part,spot}
 }
}
