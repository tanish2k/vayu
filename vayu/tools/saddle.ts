import {DoubleSide,Ray,Matrix4} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {Lungs} from '../stage/lung'
import {AirField} from '../stage/airfield'
import {chest} from './chest'
import {initial} from '../stage/state'
import {V} from '../stage/space'
const lungs=await Lungs.open(new AirField()),g=lungs.diaphragm.mesh.geometry
const s=initial()
s.thorax=8.25;s.capacity=7;s.fill=1
lungs.update(s)
const wall=chest(s)
g.computeBoundingBox()
g.boundsTree=new MeshBVH(g)
const hit=wall.closestPointToGeometry(g,new Matrix4())
console.log(hit)
const p=V(),ray=new Ray(V(0,400,15))
const regions=Array.from({length:9},()=>({p:V(),d:0,flag:0,orig:V()}))
for(let i=0;i<g.attributes.position.count;i++){
 p.fromBufferAttribute(g.attributes.position,i)
 ray.direction.copy(p).sub(ray.origin).normalize()
 const q=wall.raycastFirst(ray,DoubleSide)
 if(q&&q.distance<ray.origin.distanceTo(p)){
    const b=regions[Math.floor(i/g.attributes.position.count*9)]
    const h=wall.closestPointToPoint(p)!
    b.flag++
    if(h.distance>b.d){
       b.p.copy(p);b.d=h.distance
       b.orig.fromBufferAttribute(g.attributes.trial,i)
    }
 }
}
for(const q of regions)if(q.flag)console.log(q.flag,q.d.toFixed(1),q.p.toArray().map(Math.round),q.orig.toArray().map(Math.round))
