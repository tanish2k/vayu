import {Vector2,Vector3,Raycaster,Mesh,Object3D} from 'three'
import {V,clamp} from './space'
import {lip,oralFrame} from './player'
import {Duct} from './duct'
import {valveCenter} from './pistons'
import {World,framing,type View} from './world'
export const names={
  lungs:'Lungs',diaphragm:'Diaphragm',lip:'Embouchure',throat:'Airway',head:'Head',trunk:'Chest',
  tongue:'Tongue',teeth:'Teeth',palate:'Palate',nose:'Nasal passages',maxilla:'Maxillary sinuses',sphenoid:'Sphenoid sinuses',vent:'Corners',glottis:'Glottis',
  right:'Right arm',left:'Left arm',fingers:'Fingering',hand:'Grip',
  mouthpiece:'Mouthpiece',leadpipe:'Leadpipe',bell:'Bell',tuning:'Tuning slide',key:'Water key',
  valve1:'Valve 1',valve2:'Valve 2',valve3:'Valve 3',slide1:'First slide',slide2:'Second slide',slide3:'Third slide',
  suit:'Trousers',chair:'Armchair',stage:'Musician'
} as const
export type Part=keyof typeof names
export const lobeNames=['Lungs','Right upper lobe','Right middle lobe','Right lower lobe','Left upper lobe','Left lower lobe']
export type Mark={part:Part,spot:Vector3,vertex?:number,lobe?:number}
export const oralParts:Part[]=['lip','throat','mouthpiece','tongue','nose','maxilla','sphenoid','leadpipe','palate','teeth','vent']
export const keys=['J','K','L']
export const valve=(i:number):Part=>('valve'+(i+1)) as Part
export const index=(p?:Part)=>p?.startsWith('valve')?Number(p.slice(-1))-1:-1
export const groupOf=(p:Part)=>p==='lip'||p==='mouthpiece'?'mouth':p==='lungs'||p==='diaphragm'||p==='trunk'?'lungs':''
export function anchor(w:World,p:Part){
 const {player:r,state}=w
 const at=(x:number,y:number,z:number)=>r.horn.at(V(x,y,z))
 const chest=(x:number,y:number,z:number)=>r.trunk.at(V(x,y,z))
 const oral=(x:number,y:number,z=0)=>oralFrame(r,state).at(V(x,y,z))
 const i=index(p)
 if(i>=0)return r.horn.at(valveCenter(i).add(V(0,-26,-1)))
 switch(p){
    case 'lungs':return chest(0,488-13*(state.fill-.65),18)
    case 'diaphragm':return chest(0,387-w.lungs.motion.delta*13,18)
    case 'trunk':return chest(0,425,6)
    case 'head':return r.head.at(V(0,797,46))
    case 'lip':return at(-1.8,-1,0)
    case 'throat':return r.head.at(V(0,708,94))
    case 'glottis':return r.neck.at(V(-3.6,668,52))
    case 'tongue':return oral(-45,-3)
    case 'teeth':return oral(-15,-1,-6)
    case 'vent':return oral(-8,-1,14)
    case 'palate':return oral(-55,16)
    case 'nose':return r.head.at(V(0,774,110))
    case 'maxilla':return r.head.at(V(0,779,117))
    case 'sphenoid':return r.head.at(V(0,795,84))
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
  diaphragm:[267,58,-24],lungs:[379,51,3],lip:[37,-10,3,19],throat:[284,-4,2],head:[365,19,5],trunk:[695,16,3],
  tongue:[106,-6,4],palate:[97,-13,1],teeth:[63,8,9],nose:[139,32,24],maxilla:[108,72,24],sphenoid:[103,135,25],vent:[73,32,-14],glottis:[42,-102,82,16],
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
 const slim=(p==='bell'||oralParts.includes(p)||p==='fingers'||p==='diaphragm'||p==='lungs')?1.12:.8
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
   w.oral.root.traverse(add)
   this.pickable.push(w.throat.folds.body,w.throat.duct,...w.throat.nasal,...w.throat.corners)
   this.pickable.push(...w.throat.sinuses.map(o=>o.sac))
   this.pickable.push(w.player.skin,w.lungs.shell,w.lungs.diaphragm.mesh)
 }
 hit(x:number,y:number):Mark|undefined{
   const {w,ray}=this,{player:r}=w
   ray.setFromCamera(new Vector2(x/w.width*2-1,1-y/w.height*2),w.view)
   const hits=ray.intersectObjects(this.pickable,false)
   const section=w.oral.root.visible
   const physical=hits.filter(h=>{
      for(let m:Object3D|null=h.object;m;m=m.parent)if(!m.visible)return false
      return true
   })
   let first=physical[0]
   if(section&&first?.object===r.skin){
      const i=first.face!.a,data=r.surf.attributes
      if(data.rest.getY(i)>620&&data.mask.getX(i)+data.mask.getY(i)<.35){
         first=physical.find(v=>v.object.parent===w.oral.root||v.object instanceof Duct||v.object.name==='mouthpiece'||v.object.name==='maxilla'||v.object.name==='sphenoid')??first
      }
   }
   if(!first)return
   const fold=physical.find(v=>v.object===w.throat.folds.body)
   if(fold&&w.throat.folds.body.material.uniforms.inspect.value>.75)first=fold
   const spot=first.point.clone()
   if(first.object instanceof Duct){
      if(first.object.name==='vent'||first.object.name==='nose')return {part:first.object.name,spot}
      const at=first.object.geometry.getAttribute('site').getX(first.face!.a)
      return {part:Math.abs(at-24)<1.7?'glottis':at>49?'lip':'throat',spot}
   }
   const pleura=(hit:typeof first):Mark=>{
      const {a,b,c}=hit.face!,r=hit.barycoord??V(1,0,0)
      const v=w.lungs.shell.geometry.attributes.coat
      // The same two interpolated distances shade the fissures.
      const major=v.getY(a)*r.x+v.getY(b)*r.y+v.getY(c)*r.z
      const minor=v.getZ(a)*r.x+v.getZ(b)*r.y+v.getZ(c)*r.z
      const lobe=v.getX(a)>0?(major>0?5:4):major>0?3:minor>0?2:1
      return {part:'lungs',spot:hit.point.clone(),lobe}
   }
   if(first.object===w.lungs.shell)return pleura(first)
   if(first.object===r.skin){
     const i=first.face!.a
     const data=r.surf.attributes
     const bone=V().fromBufferAttribute(data.rest,i)
     const a=data.mask.getX(i),b=data.mask.getY(i),p=data.mask.getZ(i)
     const finger=p>.39
     // The outer shell is intentionally transparent. Let a ray reach
     // the lung surface under the chest and upper arm.
     const lung=physical.find(v=>v.object===w.lungs.shell||v.object===w.lungs.diaphragm.mesh)
     let part:Part
     if(finger)part=a>b?'fingers':'hand'
     else if(lung?.object===w.lungs.shell)return pleura(lung)
     else if(lung)part='diaphragm'
     else if(a+b>.59)part=a>b?'right':'left'
     else if(bone.distanceTo(lip)<28)part='lip'
     else if(Math.abs(bone.x)<29&&bone.z>137&&bone.y>756&&bone.y<802)part='nose'
     else if(bone.y>708)part='head'
     else if(bone.y>588&&Math.abs(bone.x)<67)part=Math.abs(bone.y-668)<12?'glottis':'throat'
     else part='trunk'
     return {part,spot,vertex:i}
   }
   const part=first.object.name as Part
   if(part!=='chair'&&part!=='suit')w.horn.root.worldToLocal(spot)
   return {part,spot}
 }
}
