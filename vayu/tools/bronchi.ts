import {MeshBVH} from 'three-mesh-bvh'
import {DoubleSide,Ray} from 'three'
import {Lungs,expand,fork} from '../stage/lung'
import {V} from '../stage/space'
import {AirField} from '../stage/airfield'
import {initial} from '../stage/state'
import {excursion} from '../../engine/pulmonary'
import {conductingTree} from '../../engine/biology'
const lungs=new Lungs(new AirField()),s=initial()
const ray=new Ray()
const n=Array(10).fill(0)
let end=0
for(const p of lungs.paths){
   n[p.level]++
   const from=p.parent?.line.at(-1)??fork
   if(from.distanceTo(p.line[0])>1e-6)throw Error('Detached bronchus')
}
console.log('branches',n)
for(let j=1;j<=9;j++){
   end+=conductingTree[j][4]
   if(n[j]!==conductingTree[j][2])throw Error('Wrong branch count')
}
const q=V()
for(const gas of [1.25,4.5,8.25]){
   s.thorax=gas
   lungs.update(s)
   const wall=new MeshBVH(lungs.shell.geometry.clone())
   let cnt=0,count=0,miss=0,worst=0,out=V(),at=0
   const sites=Array(10).fill(0)
   for(const o of lungs.paths){
      if(o.level===1)continue
      for(const p of o.line){
         q.copy(p)
         expand(q,excursion(q.x,q.y,q.z),lungs.motion)
         cnt++
         ray.origin.set(o.side*70,498,17)
         expand(ray.origin,excursion(o.side*70,498,17),lungs.motion)
         ray.direction.copy(q).sub(ray.origin).normalize()
         const hit=wall.raycastFirst(ray,DoubleSide)
         if(!hit){miss++;continue}
         if(hit.point.distanceTo(ray.origin)<q.distanceTo(ray.origin)){
            count++;sites[o.level]++
            const d=wall.closestPointToPoint(q)!.distance
            if(d>worst){out.copy(q);worst=d;at=o.level}
         }
      }
   }
   console.log(gas,'outside',count+'/'+cnt,'missing',miss,'worst',worst.toFixed(3),'at',at,out.toArray().map(Math.round),sites.join(' '))
   if(count||miss)throw Error('Branch outside pleura')
   if(lungs.point(end).distanceTo(fork)>.00001)throw Error('Carina drifts')
}
