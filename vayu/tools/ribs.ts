import {DoubleSide,Ray} from 'three'
import {Lungs} from '../stage/lung'
import {AirField} from '../stage/airfield'
import {chest} from './chest'
import {initial} from '../stage/state'
import {V} from '../stage/space'

const lungs=await Lungs.open(new AirField()),s=initial()
const shell=lungs.shell.geometry
console.log('Volume',lungs.profile)
const p=V(),q=V(),ray=new Ray()
for(const gas of [1.25,2.76,4.5,5.75,8.25]){
   s.thorax=gas;s.capacity=gas<=5.75?4.5:7;s.fill=(gas-1.25)/s.capacity
   lungs.update(s)
   const walls=[0,.5,1].map(k=>{s.lift=k;return chest(s)})
   const regions=Array.from({length:10},()=>({d:100,x:V(),y:V(),n:0}))
   const a=shell.attributes.position
   for(let j=0;j<a.count;j+=4){
      p.fromBufferAttribute(a,j)
      q.fromBufferAttribute(lungs.rest,j)
      ray.origin.set(0,466,17)
      ray.direction.copy(p).sub(ray.origin).normalize()
      const group=regions[Math.max(0,Math.min(9,Math.floor((q.y-330)/60)))*2+(q.z>16?1:0)]
      let d=200
      for(const w of walls){
         const hit=w.raycastFirst(ray,DoubleSide)
         if(hit)d=Math.min(d,hit.distance-p.distanceTo(ray.origin))
      }
      if(d<1)group.n++
      if(d<group.d){
        group.x.copy(p);group.y.copy(q)
        group.d=d
      }
   }
   const pos=(v:typeof p)=>v.toArray().map(Math.round).join(',')
   console.log('Gas',gas,'x',lungs.motion.x.toFixed(2),'z',lungs.motion.z.toFixed(2),'fail',regions.reduce((n,g)=>n+g.n,0))
   for(const g of regions)if(g.d<=5)console.log(g.n,g.d.toFixed(1),pos(g.x),'<-',pos(g.y))
}
