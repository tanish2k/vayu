import {MeshBVH} from 'three-mesh-bvh'
import {Matrix4} from 'three'
import {contents} from '../stage/forms'
import {Lungs} from '../stage/lung'
import {AirField} from '../stage/airfield'
import {chest,player} from './chest'
declare const process:{argv:string[]}
import {initial} from '../stage/state'
import {V} from '../stage/space'
import {excursion} from '../../engine/pulmonary'
const lungs=await Lungs.open(new AirField())
const g=lungs.shell.geometry,st=initial()
const result={worst:0,tests:0,intersection:0,minGap:100,determinant:1}
const steps=[1.25,2.76,3.49,4.5,5.,5.75,6.75,7.5,8.25]
console.log(lungs.profile)
for(const volume of process.argv.includes('--apex')?[8.25]:steps){
   st.thorax=volume
   st.capacity=volume<=5.75?4.5:7
   st.fill=(volume-1.25)/st.capacity
   lungs.update(st)
   const v=contents(g)*1e-6
   g.computeBoundingBox()
   const pleura=new MeshBVH(g)
   g.boundsTree=pleura
   const muscle=lungs.diaphragm.mesh.geometry
   muscle.computeBoundingBox()
   muscle.boundsTree=new MeshBVH(muscle)
   if(pleura.intersectsGeometry(muscle,new Matrix4())){
      console.log('Lung contacts diaphragm at',volume)
      result.intersection++
   }
   const slopes=g.attributes.slopes
   for(let i=0;i<slopes.count;i++){
      const det=1-slopes.getY(i)*lungs.motion.delta
      result.determinant=Math.min(result.determinant,det)
   }
   result.worst=Math.max(result.worst,Math.abs(v-lungs.motion.total))
   let best=200,point=V()
   for(const lift of process.argv.includes('--sweep')?Array.from({length:49},(_,i)=>i/48):[0,.29,.52,.73,.92,1]){
      st.lift=lift
      const wall=chest(st)
      const distances=wall.closestPointToGeometry(g,new Matrix4(),undefined,undefined,0,14)
      if(distances&&distances.distance<best){
         point.copy(distances.point)
         best=distances.distance
         if(process.argv.includes('--apex')){
            const i=wall.geometry.index!.getX(distances.faceIndex*3)
            const r=player.surf.attributes.rest,m=player.surf.attributes.mask
            console.log('near',lift,best.toFixed(2),point.toArray().map(Math.round),
               [r.getX(i),r.getY(i),r.getZ(i)].map(Math.round),m.getX(i).toFixed(2))
         }
      }
      if(wall.intersectsGeometry(muscle,new Matrix4())||wall.intersectsGeometry(g,new Matrix4())){
         result.intersection++
         console.log('Contact at',volume,lift,point.toArray().map(Math.round))
      }
      result.tests++
   }
   result.minGap=Math.min(result.minGap,best)
   console.log('Gas',volume.toFixed(2),'shell',v.toFixed(4),'gap',best.toFixed(2),point.toArray().map(Math.round))
}
console.log(result)
if(result.intersection||result.minGap<1||result.worst>1e-5||result.determinant<.31)throw Error('Bad lung fit')
if(excursion(-53,383,-42)!==15.1||excursion(52,397,-40)!==13.7)throw Error('Bad excursion at the posterior base')
