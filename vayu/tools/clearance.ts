// Sweep the exact subdivided skin against the machined and drawn brass.
// Report triangle contacts as well as the signed depth at skin vertices.
import {Mesh,BufferGeometry,Float32BufferAttribute,Matrix4,Vector3} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {points,st,player} from './fit'
import {V,diff} from '../stage/space'
import {Trumpet} from '../stage/trumpet'
import {steel} from '../stage/pistons'

const horn=new Trumpet(await steel())
const bvh=new Map<Mesh,MeshBVH>()
horn.root.traverse(o=>{if(o instanceof Mesh)bvh.set(o,new MeshBVH(o.geometry))})
const name=(m:Mesh)=>{
 let str=m.name
 for(const v of horn.valves){
   for(let key of ['button','casing','foot','cap','spring','core'] as const){
     if(m===v[key])str+='.'+key
   }
 }
 return str
}
const round=(v:Vector3)=>v.toArray().map(q=>+q.toFixed(1)).join(',')
const d=(v:number)=>v.toFixed(3)
const v=V(),q=V(),w=V()
const target={point:V(),distance:1e9,faceIndex:0}
const skin=player.surf
function hands(){
 const t=points(),g=new BufferGeometry()
 const marked=new Uint8Array(skin.xyz.length/3)
 const position=new Float32Array(skin.xyz.length)
 for(const {p,index} of t){
   marked[index]=1;p.toArray(position,3*index)
 }
 const faces:number[]=[]
 const src=skin.index!.array
 for(let k=0;k<src.length;k+=3){
   if(marked[src[k]]&&marked[src[k+1]]&&marked[src[k+2]])faces.push(src[k],src[k+1],src[k+2])
 }
 g.setAttribute('position',new Float32BufferAttribute(position,3));g.setIndex(faces)
 const tree=new MeshBVH(g)
 return {tree,t}
}
export function check(press:number[],verbose=false){
 st.lift=1
 st.press=press;player.update(st)
 horn.update(st);horn.root.updateMatrixWorld(true)
 const {tree,t}=hands()
 const code=press.join('')
 let worst=0
 for(const [mesh,geo] of bvh){
   const inv=mesh.matrixWorld.clone().invert()
   const idx=mesh.geometry.index!,pos=mesh.geometry.attributes.position
   if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
   const box=mesh.geometry.boundingBox!.clone().expandByScalar(1.8)
   let best=[1e3,1e3],bad=['',''],touch=0
   tree.bvhcast(geo,mesh.matrixWorld,{intersectsTriangles:(a,b)=>{
      if(a.intersectsTriangle(b))touch++
      return false
   }})
   for(const point of t){
      const j=point.right?0:1
      const p=v.copy(point.p).applyMatrix4(inv)
      if(!box.containsPoint(p))continue
      const h=geo.closestPointToPoint(p,target,0,3.2)
      if(!h)continue
      w.set(0,0,0)
      for(let i=0;i<3;i++)w.add(q.fromBufferAttribute(mesh.geometry.attributes.normal,idx.getX(3*h.faceIndex+i)))
      let value=h.distance*(q.copy(p).sub(h.point).dot(w)<0?-1:1)
      if(!touch)value=Math.abs(value)
      if(best[j]>value){
         best[j]=value
         bad[j]=(point.right?'R':'L')+' '+d(value)+' @ '+round(point.p)+' / '+round(V().fromArray(skin.data,3*point.index))
      }
   }
   if(verbose?(touch||Math.min(...best)<1.5):touch)console.log(code,name(mesh),touch,bad.filter((str,k)=>best[k]<2).join(' | '))
   if(touch)worst=Math.min(worst,...best)
 }
 return worst
}
// Exclude the blended deltoid from the trunk vs arm check.
export function shoulders(lift:number){
 st.lift=lift
 player.update(st)
 const ids=skin.index!.array,mask=skin.attributes.mask
 const sections:(MeshBVH|null)[]=[]
 for(let side=0;side<3;side++){
   const keep=new Uint8Array(mask.count)
   const pts:number[]=[]
   for(let j=0;j<mask.count;j++){
     const r=mask.getX(j),l=mask.getY(j)
     keep[j]=Number(side===0?r+l<.1:((side===1?r:l)>.89&&Math.abs(skin.data[j*3])>275))
   }
   for(let i=0;i<ids.length;i+=3){
     if(keep[ids[i]]&&keep[ids[i+1]]&&keep[ids[i+2]])pts.push(ids[i],ids[i+1],ids[i+2])
   }
   const g=new BufferGeometry()
   g.setAttribute('position',skin.attributes.position);g.setIndex(pts);sections.push(new MeshBVH(g))
 }
 for(let j=1;j<=2;j++){
   let hit=0,p=V()
   sections[0]!.bvhcast(sections[j]!,new Matrix4(),{intersectsTriangles:(a,b)=>{
      if(a.intersectsTriangle(b)){hit++;p.add(a.a)}
      return false
   }})
   if(hit)process.exitCode=1
   if(hit)console.log('Arm',j,'lift',lift.toFixed(2),'intersects chest',hit,round(p.divideScalar(hit)))
 }
}
declare const process:{argv:string[],exitCode:number}
if(process.argv[2]==='clearance'){
 for(let v of [0,.7,1]){
    st.fill=v;st.effort=v<.1?.09:.86;st.time=v*6.
    for(let k=0;k<=10;k++)shoulders(k*.1)
 }
 st.fill=.69;st.effort=st.time=0
 const presses=process.argv[3]?.split(',')||['000','010','111']
 for(const a of presses){
   let r=check(a.split('').map(Number),a==='000')
   if(r<-.58)process.exitCode=1
 }
}
