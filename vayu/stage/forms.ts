import {Vector3,BufferGeometry,Float32BufferAttribute,Material,Mesh,Group,Quaternion,CatmullRomCurve3} from 'three'
import {V,X,Y,Z,Q,deg,vec,diff,plane,clamp,mix,type Point} from './space'

export type Profile=Array<[number,number]>
export type Socket={center:Vector3,radius:number,sleeve:number}
export const full=Math.PI*2
const seedNormal=(d:Vector3)=>plane(d,Math.abs(d.y)<.86?Y:X)
export const point=(v:Point|Vector3)=>v instanceof Vector3?v:vec(v)
export function curve(points:(Point|Vector3)[],steps:number,closed=false){
 return new CatmullRomCurve3(points.map(point),closed,'centripetal').getPoints(steps)
}
export function arc(center:Point|Vector3,r:number,u:Vector3,v:Vector3,start:number,end:number,n=20){
 const p=point(center)
 return Array.from({length:n+1},(_,i)=>{
  const a=deg*mix(start,end,i/n)
  return p.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a))
 })
}
export function braid(...legs:(Vector3|Vector3[])[]){
 const list=legs.flat()
 return list.filter((p,i)=>!i||p.distanceToSquared(list[i-1])>.0001)
}
export function sample(p:Vector3[],n:number){
 return new CatmullRomCurve3(p).getSpacedPoints(n)
}

// A group of turned and drawn parts uses one draw call. The coating code
// and lathe coordinates stay with each surface, including cutaway edges.
export class Forms{
 P:number[]=[]
 N:number[]=[]
 C:number[]=[]
 I:number[]=[]
 get count(){return this.P.length/3}
 vertex(p:Vector3,n:Vector3,finish:number,u=0,v=0,h=1){
   this.P.push(p.x,p.y,p.z);this.N.push(n.x,n.y,n.z);this.C.push(finish,u,v,h)
 }
 quad(a:number,b:number,c:number,d:number){this.I.push(a,b,d,d,b,c)}
 strip(i:number,k:number,n:number){
   for(let a=0;a<n;a++){
     const b=(a+1)%n
     this.quad(i+a,i+b,k+b,k+a)
   }
 }
 // Radii are measured from an arbitrary directed centreline.
 turn(center:Point|Vector3,axis:Vector3,r:Profile,finish:number,n=52,teeth=0,depth=.15){
   const c=point(center),d=axis.clone().normalize()
   const a=seedNormal(d),b=plane(d,a)
   const z=V(),q=V(),p=V(),x=V()
   const base=this.count
   for(let k=0;k<r.length;k++){
     const [t,y]=r[k]
     const prev=r[k-1]??r[k],next=r[k+1]??r[k]
     const p1=Math.atan2(y-prev[1],t-prev[0]),p2=Math.atan2(next[1]-y,next[0]-t)
     // Bisect the angle. Short bevels must not disappear into long tubes.
     const a0=k?p1:p2
     const angle=k<r.length-1?a0+.5*Math.atan2(Math.sin(p2-a0),Math.cos(p2-a0)):a0
     const sin=Math.sin(angle),cos=Math.cos(angle)
     for(let i=0;i<n;i++){
        const u=i/n,phi=u*full,A=Math.cos(phi),B=Math.sin(phi)
        const cut=teeth?depth*(Math.cos(phi*teeth)-1)*.5:0
        const r0=Math.max(.001,y+cut)
        z.copy(a).multiplyScalar(A).addScaledVector(b,B)
        p.copy(c).addScaledVector(d,t).addScaledVector(z,r0)
        q.copy(z).multiplyScalar(cos).addScaledVector(d,-sin)
        if(teeth){
          x.copy(b).multiplyScalar(A).addScaledVector(a,-B)
          q.addScaledVector(x,.5*teeth*depth*Math.sin(phi*teeth)*cos/r0).normalize()
        }
        this.vertex(p,q,finish,u,t,y)
     }
     if(k)this.strip(base+(k-1)*n,base+k*n,n)
   }
   return this
 }
 wheel(c:Point|Vector3,axis:Vector3,lo:number,hi:number,r:number,m:number,n=44,edge=.19,hole=.001,teeth=0){
   const e=Math.min(edge,(hi-lo)*.35,(r-hole)*.4)
   return this.turn(c,axis,[[lo,hole],[lo,r-e],[lo+.28*e,r-.28*e],[lo+e,r],[hi-e,r],[hi-e*.28,r-e*.28],[hi,r-e],[hi,hole]],m,n,teeth)
 }
 ring(c:Point|Vector3,axis:Vector3,r:number,minor:number,m:number,n=48,s=12){
   const a:Profile=[]
   for(let i=0;i<=s;i++){
     const t=full*(i/s-.5)
     a.push([minor*Math.sin(t),r+minor*Math.cos(t)])
   }
   return this.turn(c,axis,a,m,n)
 }
 ball(p:Point|Vector3,r:number,m:number,n=32,s=16){
   const a:Profile=[]
   for(let i=0;i<=s;i++){
     const t=Math.PI*(i/s-.5)
     a.push([r*Math.sin(t),r*Math.cos(t)])
   }
   return this.turn(p,Y,a,m,n)
 }
 rod(from:Vector3,to:Vector3,r:number,m:number,n=28,e=.09){
   return this.wheel(from,diff(to,from),0,from.distanceTo(to),r,m,n,e)
 }
 tube(path:Vector3[],r:number|number[],m:number,n=32,inner=false,socket?:{from?:Socket,to?:Socket}){
   const rs=(i:number)=>Array.isArray(r)?r[i]:r
   let z=diff(path[1],path[0]).normalize(),x=seedNormal(z),y=plane(z,x)
   const p=V(),q=V(),w=V(),delta=Q()
   const base=this.count
   let t=0
   for(let k=0;k<path.length;k++){
     const a=path[k-1]??path[k],c=path[k],b=path[k+1]??c
     const d=diff(b,c).normalize().add(diff(c,a).normalize()).normalize()
     delta.setFromUnitVectors(z,d)
     x.applyQuaternion(delta);y.applyQuaternion(delta);z=d
     // Seat each cut end of a pipe on the curved valve casing. Map
     // the circular window onto its unrolled surface, then blend the
     // projected socket into an ordinary cylindrical pull.
     const end=k===0?socket?.from:k===path.length-1?socket?.to:undefined
     const radial=end?diff(c,end.center).setY(0).normalize():V()
     const tangent=plane(Y,radial)
     const align=end?Q().setFromUnitVectors(z,radial.clone().multiplyScalar(k===0?1:-1)):Q()
     const rim=x.clone().applyQuaternion(align)
     const deltaAngle=end?Math.atan2(rim.y,rim.dot(tangent)):0
     const adjust=end?full*Math.round(deltaAngle*n/full)/n-deltaAngle:0
     const slope=(rs(Math.min(k+1,path.length-1))-rs(Math.max(0,k-1)))/Math.max(.001,a.distanceTo(b))
     if(k)t+=c.distanceTo(a)
     for(let i=0;i<n;i++){
       const phi=full*i/n*(inner?-1:1)+(k===0?adjust:-adjust)
       w.copy(x).multiplyScalar(Math.cos(phi)).addScaledVector(y,Math.sin(phi))
       p.copy(c).addScaledVector(w,rs(k))
       q.copy(w).addScaledVector(z,-slope).normalize()
       if(end){
         q.applyQuaternion(align)
         const u=q.dot(tangent)*rs(k)/end.radius
         p.copy(end.center).addScaledVector(radial,end.sleeve*Math.cos(u)).addScaledVector(tangent,end.sleeve*Math.sin(u))
         p.y=c.y+q.y*rs(k)
       }
       if(inner)q.negate()
       this.vertex(p,q,m,i/n,t,rs(k))
     }
     if(k)this.strip(base+(k-1)*n,base+k*n,n)
   }
   return this
 }
 mesh(material:Material,name:string,parent?:Group){
   const g=new BufferGeometry()
   g.setIndex(this.I)
   g.setAttribute('position',new Float32BufferAttribute(this.P,3))
   g.setAttribute('normal',new Float32BufferAttribute(this.N,3))
   g.setAttribute('coat',new Float32BufferAttribute(this.C,4))
   const o=new Mesh(g,material);o.name=name
   parent?.add(o)
   return o
 }
}

export function contents(g:BufferGeometry){
 const a=g.getAttribute('position'),k=g.index!
 const p=V(),q=V(),r=V()
 let sum=0
 for(let i=0;i<k.count;i+=3){
    p.fromBufferAttribute(a,k.getX(i));q.fromBufferAttribute(a,k.getX(i+1));r.fromBufferAttribute(a,k.getX(i+2))
    sum+=p.dot(q.cross(r))
 }
 return sum/6
}
