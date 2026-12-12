import {casing} from '../stage/casing'
import {setup} from '../stage/bore'
import {V} from '../stage/space'
for(let i=0;i<3;i++){
 const g=casing(i,setup.radius)
 const ids=new Map<string,number>()
 const merged=Array.from({length:g.count},(_,k)=>{
    const key=g.P.slice(3*k,3*k+3).map(x=>Math.round(x*1.e5)).join(',')
    if(!ids.has(key))ids.set(key,ids.size)
    return ids.get(key)!
 })
 const edges=new Map<number,number>()
 let inverted=0
 for(let j=0;j<g.I.length;j+=3){
   let p=g.I.slice(j,j+3)
   const [a,b,c]=p.map(x=>V().fromArray(g.P,x*3))
   const n=b.sub(a).cross(c.sub(a))
   const norm=V()
   for(const k of p)norm.add(V().fromArray(g.N,3*k))
   if(n.dot(norm)<0)inverted++
   const u=p.map(x=>merged[x])
   u.forEach((v,k)=>{
      const ref=v*ids.size+u[(k+1)%3]
      edges.set(ref,(edges.get(ref)||0)+1)
   })
 }
 let leak=0
 for(const [k,n] of edges){
   const back=(k%ids.size)*ids.size+Math.floor(k/ids.size)
   if(n!==1||edges.get(back)!==n)leak++
 }
 const genus=(2-ids.size+edges.size/2-g.I.length/3)/2
 console.log({id:i+1,unique:ids.size,inverted,leak,genus})
 if(leak||genus!==5||inverted)throw Error('Casing topology failed')
}

import {Trumpet} from '../stage/trumpet'
import {BufferGeometry} from 'three'
const t=new Trumpet([0,1,2].map(()=>new BufferGeometry()))
const all=new Map<string,number[][]>()
function key(x:number,y:number,z:number){return [x,y,z].map(u=>Math.round(u*4)).join(',')}
for(const m of t.sections){
 const g=m.geometry,vs=g.getAttribute('position'),ns=g.getAttribute('normal'),c=g.getAttribute('coat')
 for(let i=0;i<vs.count;i++)if(c.getX(i)===7){
    const p=V().fromBufferAttribute(vs,i),ref=key(p.x,p.y,p.z)
    const block=all.get(ref)??[]
    block.push(p.toArray());all.set(ref,block)
 }
 const idx=g.getIndex()!
 let bad=0,where=V()
 const a=V(),b=V(),d=V(),n=V()
 for(let i=0;i<idx.count;i+=3){
   const k=idx.getX(i),l=idx.getX(i+1),j=idx.getX(i+2)
   if(c.getX(k)!==7)continue
   n.fromBufferAttribute(ns,k)
   a.fromBufferAttribute(vs,k)
   b.fromBufferAttribute(vs,l).sub(a)
   d.fromBufferAttribute(vs,j).sub(a)
   if(n.dot(b.cross(d).normalize())<-.001){bad++;where.copy(a)}
 }
 if(bad)throw Error(m.name+' bore has '+bad+' inverted triangles near '+where.toArray())
}
for(const v of t.valves){
 const g=v.casing.geometry,ps=g.getAttribute('position')
 let maximum=0,matched=0
 for(let k=0;k<4;k++)for(let r=0;r<64;r++){
    const j=k*128+r
    const p=V().fromBufferAttribute(ps,j).add(v.root.position)
    const closest=Math.min(...(all.get(key(p.x,p.y,p.z))??[]).map(x=>p.distanceTo(V().fromArray(x))))
    maximum=Math.max(maximum,closest)
    if(closest<.0001)matched++
 }
 console.log('socket',v.id,matched,'shared vertices, max error',maximum)
 if(matched!==256)throw Error('Socket gap')
}
