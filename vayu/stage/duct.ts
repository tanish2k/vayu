import {Vector3,BufferGeometry,BufferAttribute,DynamicDrawUsage,Mesh,Material,CatmullRomCurve3} from 'three'
import {V,Q,X,Y,Z,range,clamp,diff,plane} from './space'
import {full} from './forms'

// Parallel-transport frame along an articulated centreline. 'x' is the
// anatomical lateral direction for the oral part of the tube.
export class Duct extends Mesh<BufferGeometry>{
 readonly points:Vector3[]
 width:Float32Array
 depth:Float32Array
 indexOf:Float32Array
 flow:Float32Array
 constructor(readonly steps:number,readonly sides:number,material:Material,name:string){
   const g=new BufferGeometry(),idx:number[]=[]
   const count=(steps+1)*sides
   for(let j=0;j<steps;j++){
     for(let k=0;k<sides;k++){
       const a=j*sides+k,b=j*sides+(k+1)%sides
       idx.push(a,b,a+sides,a+sides,b,b+sides)
     }
   }
   g.setIndex(idx)
   for(const name of ['position','normal','site']){
     g.setAttribute(name,new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage))
   }
   super(g,material)
   this.name=name
   this.frustumCulled=false
   this.points=Array.from({length:steps+1},()=>V())
   this.width=new Float32Array(steps+1)
   this.depth=new Float32Array(steps+1)
   this.flow=new Float32Array(steps+1)
   this.indexOf=new Float32Array(steps+1)
 }
 populate(path:Vector3[]){
   const track=new CatmullRomCurve3(path,false)
   for(let j=0;j<=this.steps;j++)track.getPointAt(j/this.steps,this.points[j])
 }
 build(normal=Z,axis?:(i:number,d:Vector3)=>void){
   const {geometry:g,steps,sides,points:p,indexOf,flow}=this
   let a=diff(p[1],p[0]).normalize()
   const u=(Math.abs(a.dot(normal))<.99?normal:Math.abs(a.x)<.9?X:Y).clone()
   u.addScaledVector(a,-u.dot(a)).normalize()
   const v=V(),r=Q(),c=V(),n=V(),d=V()
   const pos=g.getAttribute('position'),norm=g.getAttribute('normal'),site=g.getAttribute('site')
   for(let i=0,k=0;i<=steps;i++){
     d.copy(p[Math.min(i+1,steps)]).sub(p[Math.max(0,i-1)]).normalize()
     if(axis)axis(i,d)
     r.setFromUnitVectors(a,d);u.applyQuaternion(r);a.copy(d)
     if(axis&&i>48){u.copy(normal).addScaledVector(d,-normal.dot(d)).normalize()}
     v.crossVectors(d,u)
     const x=this.width[i],y=this.depth[i]
     for(let j=0;j<sides;j++,k++){
       const angle=full*j/sides
       const h=Math.cos(angle),w=Math.sin(angle)
       c.copy(p[i]).addScaledVector(u,x*h).addScaledVector(v,y*w)
       n.copy(u).multiplyScalar((y||.00001)*h).addScaledVector(v,(x||.00001)*w).normalize()
       pos.setXYZ(k,c.x,c.y,c.z);norm.setXYZ(k,n.x,n.y,n.z)
       site.setXYZ(k,indexOf[i],i/steps,flow[i])
     }
   }
   // Include the axial slope where a duct tapers, especially at the
   // vocal folds. Keep the radial limiting normal on a closed ring.
   const delta=V(),tangent=V()
   for(let k=0;k<pos.count;k++){
      const i=Math.floor(k/sides),row=i*sides
      const j=k-row
      const p=row+(j+1)%sides,q=row+(j-1+sides)%sides
      const l=i===0?k:k-sides,h=i===steps?k:k+sides
      delta.fromBufferAttribute(pos,h).sub(d.fromBufferAttribute(pos,l))
      tangent.fromBufferAttribute(pos,p).sub(d.fromBufferAttribute(pos,q))
      n.crossVectors(tangent,delta)
      if(n.lengthSq()<1e-11)continue
      n.normalize()
      if(n.dot(d.fromBufferAttribute(norm,k))<0)n.negate()
      norm.setXYZ(k,n.x,n.y,n.z)
   }
   pos.needsUpdate=norm.needsUpdate=site.needsUpdate=true
   g.boundingSphere=null;g.boundingBox=null
 }
}
