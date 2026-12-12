import {MeshBVH} from 'three-mesh-bvh'
import {DoubleSide,Ray} from 'three'
import {Lungs,expand,fork} from '../stage/lung'
import {V} from '../stage/space'
import {AirField} from '../stage/airfield'
import {initial} from '../stage/state'
import {excursion} from '../../engine/pulmonary'
import {conductingTree} from '../../engine/biology'
const lungs=await Lungs.open(new AirField()),s=initial()
const ray=new Ray()
const n=Array(12).fill(0)
let end=0
for(const p of lungs.paths){
   n[p.level]++
   const from=p.parent?.line.at(-1)??fork
   if(from.distanceTo(p.line[0])>1e-6)throw Error('Detached bronchus')
}
console.log('branches',n)
if(n[10]!==1024||n[11]!==2048)throw Error('Missing terminal divisions')
for(let j=1;j<=9;j++){
   end+=conductingTree[j][4]
   if(n[j]!==conductingTree[j][2])throw Error('Wrong branch count')
}
const q=V()
for(const gas of [1.25,4.5,8.25]){
   s.thorax=gas
   lungs.update(s)
   const wall=new MeshBVH(lungs.shell.geometry.clone())
   let count=0,inside=0,entries=0,closest=1000,depth=1000
   const lobes=new Set<string>()
   // A line may enter an irregular, concave lung more than once.
   // Count crossings from the point itself. At the hilum the two
   // lobar roots can begin in the mediastinum. Each must enter the
   // correct side once, with no exit into the pleural space.
   const back=new Set<number>()
   for(const o of lungs.paths){
      const key=(o.side+1)*2048+o.index
      let inLung=back.has((o.side+1)*2048+(o.index>>1))
      const prev=V()
      for(let i=0;i<o.line.length;i++){
         const p=o.line[i]
         q.copy(p)
         expand(q,excursion(q.x,q.y,q.z),lungs.motion)
         ray.origin.copy(q)
         ray.direction.set(o.side,.03114,-.02821).normalize()
         const hits=wall.raycast(ray,DoubleSide)
         const contained=hits.length%2===1
         if(inLung&&!contained)throw Error('Bronchus leaves lung '+[o.side,o.level,o.index,i])
         if(!contained&&o.level>2)throw Error('Distal branch outside lung '+[o.side,o.index])
         if(i&&inLung){
            ray.origin.copy(prev)
            ray.direction.subVectors(q,prev).normalize()
            if(wall.raycastFirst(ray,DoubleSide,0,prev.distanceTo(q)))throw Error('Segment crosses pleura')
         }
         if(contained&&!inLung)entries++
         if(contained){
            inside++
            if(o.level>2){
               const h=wall.closestPointToPoint(q,undefined,0,12)
               if(h){
                  closest=Math.min(closest,h.distance)
                  const clearance=h.distance-conductingTree[Math.min(9,o.level)][3]*1.07
                  if(clearance<.8)console.log('close',o.side,o.index,i,p.toArray().map(Math.round),clearance.toFixed(3))
                  depth=Math.min(depth,clearance)
               }
            }
         }
         inLung=contained
         prev.copy(q)
         count++
      }
      if(inLung)back.add(key)
      if(o.level===11)lobes.add(o.side+':'+o.lobe)
      if(!inLung&&o.level>=2)throw Error('Lobar take-off misses lung')
   }
   console.log(gas,'samples',count,'inside',inside,'hilar entries',entries,'lobes',lobes.size,'min centreline gap',closest.toFixed(3),'after radius',depth.toFixed(3))
   if(lobes.size!==5||entries!==4||depth<=0)throw Error('Bad lobar anatomy')
   if(lungs.point(end).distanceTo(fork)>.00001)throw Error('Carina drifts')
}
