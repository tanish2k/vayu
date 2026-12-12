// Intersect visible gas against the actual metal surfaces in the
// production trumpet. Includes triangles, bevels, all joints and sockets.
import {MeshBVH} from 'three-mesh-bvh'
import {Mesh,Vector3} from 'three'
import {V} from '../stage/space'
import {Trumpet} from '../stage/trumpet'
import {Column} from '../stage/column'
import {AirField} from '../stage/airfield'
import {steel} from '../stage/pistons'
declare const process:{env:Record<string,string|undefined>,exitCode?:number}
const t=new Trumpet(await steel()),c=new Column(new AirField())
const fixed=c.root.children[0] as Mesh
const body=[...t.sections,...t.valves.flatMap(v=>[v.core,v.casing])]
const bvh=body.map(m=>new MeshBVH(m.geometry))
const key=(x:Vector3)=>x.toArray().map(y=>y.toFixed(2)).join(',')
const merge=new Map<string,{count:number,lo:Vector3,hi:Vector3,steps:Set<number>}>()
const cuts=Number(process.env.STEPS||10)
if(!(cuts>0&&Number.isInteger(cuts)))throw Error('STEPS must be a positive integer')
for(let step=0;step<=cuts;step++){
 const press=[step/cuts,1-step/cuts,step/cuts]
 t.valves.forEach((v,i)=>v.update(press[i]))
 t.root.updateMatrixWorld(true)
 c.channels.update(press)
 for(const m of [fixed,c.channels.mesh]){
   const geo=m.geometry.clone(),tree=new MeshBVH(geo)
   body.forEach((part,j)=>{
     tree.bvhcast(bvh[j],part.matrixWorld,{intersectsTriangles:(a,b,i)=>{
       if(!a.intersectsTriangle(b))return false
       const k=geo.index!.getX(3*i)
       const run=c.channels.runs.findIndex(r=>r.from<=k&&r.to>k)
       const name=m===fixed?'fixed'+geo.getAttribute('coat').getX(k):'leg'+run
       const id=name+' / '+part.name+(j<t.sections.length?'':j%2?' casing':' core')
       if(!merge.has(id)&&process.env.POINT===id){
          console.log('first intersection',id,step,'at',key(a.getMidpoint(V())),'indices',
            [0,1,2].map(j=>geo.index!.getX(3*i+j)-(c.channels.runs[run]?.from??0)))
          console.log('gas',key(a.a),key(a.b),key(a.c),'metal',key(b.a),key(b.b),key(b.c))
       }
       const record=merge.get(id)??{count:0,steps:new Set<number>(),lo:V(1e6,1e6,1e6),hi:V(-1e6,-1e6,-1e6)}
       record.steps.add(step);record.count++
       const q=a.getMidpoint(V())
       record.lo.min(q);record.hi.max(q)
       merge.set(id,record)
       return false
     }})
   })
 }
}
for(const [id,a] of merge)console.log(id,a.count,key(a.lo),key(a.hi),[...a.steps].join(','))
console.log('Stroke positions',cuts+1,'surfaces intersecting',merge.size)
if(merge.size)process.exitCode=1
