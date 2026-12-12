// Sweep the actual release and transfer from lap to trumpet.
import {BufferGeometry,BufferAttribute,Matrix4,Mesh} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {V,diff} from '../stage/space'
import {Trumpet} from '../stage/trumpet'
import {steel} from '../stage/pistons'
import {st,player} from './fit'
import {distance} from './contact'
const {surf:g}=player
const metal=new Trumpet(await steel())
metal.update(st)
metal.root.updateMatrixWorld(true)
const bvh:[Mesh,MeshBVH][]=[]
metal.root.traverse(o=>{if(o instanceof Mesh)bvh.push([o,new MeshBVH(o.geometry)])})
const mesh=new BufferGeometry()
const pos=new BufferAttribute(g.xyz.slice(),3)
const index=g.index!.array
const indices:number[]=[]
for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2]
   if([a,b,c].some(q=>g.attributes.mask.getX(q)>.61&&Math.abs(g.data[3*q])>336))indices.push(a,b,c)
}
mesh.setIndex(indices)
mesh.setAttribute('position',pos)
function prepare(t:number){
 st.lift=t
 const {best}=distance(t)
 const q=player.horn.q.clone().invert()
 const p=V()
 for(let i=0;i<pos.count;i++){
   p.fromArray(g.xyz,i*3).sub(player.horn.v).applyQuaternion(q)
   pos.setXYZ(i,p.x,p.y,p.z)
 }
 return best
}
declare const process:{argv:string[],env:Record<string,string>,exitCode:number}
prepare(0)
const tree=new MeshBVH(mesh)
const detail=process.argv.includes('--detail')
export function run(n=120){
 const seat=[1e5,1e5,1e5,1e5],worst=[0,0]
 let hit=0,slip=0
 const trace:Record<string,[number,number,number[]]>=Object.create(null)
 let prev=g.xyz.slice()
 for(let k=0;k<=n;k++){
    const t=k/n,best=prepare(t)
    for(let j=0;j<4;j++)seat[j]=Math.min(seat[j],best[j])
    let max=0
    for(let j=0;j<g.xyz.length;j+=3){
       const x=g.xyz[j]-prev[j],y=g.xyz[j+1]-prev[j+1],z=g.xyz[j+2]-prev[j+2]
       max=Math.max(max,x*x+y*y+z*z)
    }
    const jump=Math.sqrt(max)
    slip=Math.max(slip,jump)
    prev.set(g.xyz)
    const angles=player.wrists.map((w,i)=>{
       const p=player['arms'][i]
       const q=player['joint'],r=8*(8+i*21)
       const hand=player.head.q.clone().fromArray(q,r)
       const neutral=diff(p.w,p.e).applyQuaternion(hand)
       const angle=neutral.angleTo(diff(w,player.elbows[i]))*180/Math.PI
       worst[i]=Math.max(worst[i],angle)
       return Math.round(angle)
    })
    tree.refit()
    const log=[]
    for(const [o,geo] of bvh){
       let pairs=0,where=V()
       tree.bvhcast(geo,o.matrixWorld,{intersectsTriangles:(a,b)=>{
          if(a.intersectsTriangle(b)){pairs++;where.add(a.a)}
          return false
       }})
       if(pairs){
          const pos=where.multiplyScalar(1/pairs).toArray().map(Math.round)
          log.push(o.name+':'+pairs+' @'+pos.join(','))
          if(t<.684){
             hit++
             const r=trace[o.name]
             if(!r||r[1]<pairs)trace[o.name]=[k,pairs,pos]
          }
       }
    }
    if(detail&&(log.length&&t<.72||k%10===0))console.log(k,t.toFixed(3),...angles,jump.toFixed(1),...log)
 }
 console.log({poses:n+1,seat:seat.map(x=>+x.toFixed(2)),worst:worst.map(Math.round),slip:+slip.toFixed(3),hit,trace})
 if(hit||Math.min(...seat)<-1||slip*n>2150)process.exitCode=1
}
Object.assign(player.bearing,JSON.parse(process.env.BEARING||'{}'))
run(Number(process.env.SWEEP)||120)
