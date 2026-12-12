// Contact checks on the actual subdivided surface. Sweep the playing
// digits against one another, both thumbs and the supporting hand.
import {BufferGeometry,BufferAttribute,Matrix4,Box3,Vector3} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {st,player} from './fit'
import {buttonY,stroke,valveCenter} from '../stage/pistons'
import {V} from '../stage/space'
const g=player.surf,raw=g.raw,layout=player.layout
const id=new Uint16Array(g.xyz.length/3)
for(let i=0;i<g.count;i++){
  const j=layout[i*11+3]
  if(j<8||j>23&&j<29)continue
  id[i]=j<24?1+Math.floor((j-6)/3):7+Math.floor((j-27)/3)
}
const initial=id.slice()
const w=new Float32Array(g.xyz.length),keep=new Float32Array(w.length)
for(let i=0;i<=12;i++){
  const source=new Float32Array(raw.length)
  for(let j=0;j<g.count;j++)source[3*j]=+(initial[j]===i)
  g.refine(source,w)
  for(let j=0;j<id.length;j++)if(keep[3*j]<w[3*j]){
      keep[3*j]=w[3*j]
      id[j]=i
  }
}
const idx=g.index!.array
const masks=Array.from({length:12},()=>[] as number[])
player.update(st)
const pos=new BufferAttribute(g.xyz.slice(),3)
const names=['-','R','rt','J','K','L','p','Lh','lt','i','m','r','l']
for(let j=0;j<idx.length;j+=3){
  const a=idx[j],b=idx[j+1],c=idx[j+2]
  const who=[id[a],id[b],id[c]].sort((x,y)=>x-y)[1]
  if(who)masks[who-1].push(a,b,c)
}
const index=masks.map(list=>{const g=new BufferGeometry()
   g.setIndex(list);g.setAttribute('position',pos)
   return new MeshBVH(g)
})
const identity=new Matrix4(),stats:Record<string,{count:number,poses:number,where:number[],pattern:number[]}>=Object.create(null)
const point=(i:number)=>V().fromBufferAttribute(pos,i)
const best=[Infinity,Infinity,Infinity],farthest=[-Infinity,-Infinity,-Infinity]
const left=Array.from({length:3},()=>V()),right=left.map(()=>V())
const pad:Array<number[]>=[3,4,5].map(key=>Array.from(id.keys()).filter(i=>id[i]===key))
let poses=0
function probe(lift:number,press:number[]){
  poses++
  st.lift=lift
  st.press=press
  player.update(st)
  const q=player.horn.q.clone().invert()
  const v=V()
  for(let j=0;j<id.length;j++){
     v.fromArray(g.xyz,j*3).sub(player.horn.v).applyQuaternion(q)
     pos.setXYZ(j,v.x,v.y,v.z)
  }
  for(const tree of index)tree.refit()
  for(let i=0;i<12;i++)for(let j=i+1;j<12;j++){
     const t=index[i],u=index[j]
     let count=0
     const where=V()
     t.bvhcast(u,identity,{intersectsTriangles:(a,b,ta,tb)=>{
        const A=t.geometry.index!.array,B=u.geometry.index!.array
        for(let x=0;x<3;x++)for(let y=0;y<3;y++)if(A[3*ta+x]===B[3*tb+y])return false
        if(a.intersectsTriangle(b)){
           if(process.argv.includes('--detail')&&poses===1&&!count){
             for(const [f,k] of [[A,ta],[B,tb]] as const){
               console.log(names[i+1],names[j+1],[f[3*k],f[3*k+1],f[3*k+2]].map(q=>[q,id[q],
                    point(q).toArray().map(Math.round).join(','),V().fromArray(g.data,q*3).toArray().map(Math.round).join(',')].join(' ')))
             }
           }
           count++;where.add(a.a)
        }
        return false
     }})
     if(count){
        const key=names[i+1]+'-'+names[j+1]
        const info=stats[key]??={count:0,poses:0,where:[],pattern:[]}
        info.poses++
        if(count>info.count){
           info.count=count
           info.where=where.divideScalar(count).toArray().map(Math.round)
           info.pattern=press
        }
     }
  }
  if(lift<.72)return
  for(let k=0;k<3;k++){
     const c=valveCenter(k)
     const h=buttonY-stroke*press[k]
     let d=1000,p=V()
     for(const a of pad[k]){
        const q=point(a),r=Math.hypot(q.x-c.x,q.z-c.z)
        if(q.y<17||r>8.33)continue
        const rise=r<3.23?.47-.31*r/3.23:r<5.3?.16*(5.3-r)/2.07:r<6.68?.28*(r-5.3)/1.38:r<7.16?.28+.37*(r-6.68)/.48:1.4
        const depth=q.y+rise-h
        if(depth<d){d=depth;p=q}
     }
     if(d<best[k]){best[k]=d;left[k]=p}
     if(d>farthest[k]){farthest[k]=d;right[k]=p}
  }
}
declare const process:{argv:string[],exitCode:number}
function run(){
 const grid=process.argv.includes('--full')?[0,.25,.5,.75,1]:[0,1]
 for(const x of grid)for(const y of grid)for(const z of grid){
    if(process.argv.includes('--recital')){
       st.bellTurn=x<.5?2.6:-2.6
       st.leanIn=z<.5?.95:-.95
    }
    probe(1,[x,y,z])
 }
 st.bellTurn=st.leanIn=0
 for(let j=0;j<15;j++)probe(j/15,[0,0,0])
 console.log(poses,'poses, stroke mm',stroke)
 for(let j=0;j<3;j++){
    console.log(names[j+3],'pressure pad, mm',best[j].toFixed(3),farthest[j].toFixed(3),left[j].toArray().map(Math.round),right[j].toArray().map(Math.round))
    if(best[j]<-.32||farthest[j]>.18)process.exitCode=1
 }
 for(const [a,b] of Object.entries(stats))console.log(a,b.count,'crossings in',b.poses,'poses at',b.where,b.pattern)
 if(Object.keys(stats).length)process.exitCode=1
}
run()
