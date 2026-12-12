import {Vector3,BufferGeometry,BufferAttribute,DynamicDrawUsage,Mesh,Material,CatmullRomCurve3} from 'three'
import {V,Q,X,Y,Z,range,clamp,diff,plane} from './space'
import {GlottalOpening} from '../../engine/glottis'
import {enclose} from './moving'
import {full} from './forms'

// Parallel-transport frame along an articulated centreline. 'x' is the
// anatomical lateral direction for the oral part of the tube.
export class Duct extends Mesh<BufferGeometry>{
 readonly points:Vector3[]
 width:Float32Array
 depth:Float32Array
 indexOf:Float32Array
 flow:Float32Array
 folds?:GlottalOpening
 private axial:Float64Array
 private lateral:Float64Array
 private sn:Float64Array
 private cs:Float64Array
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
   this.axial=new Float64Array(sides);this.lateral=new Float64Array(sides)
   this.sn=Float64Array.from({length:sides},(_,j)=>Math.sin(full*j/sides))
   this.cs=Float64Array.from({length:sides},(_,j)=>Math.cos(full*j/sides))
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
   const v=V(),r=Q(),d=V()
   const {sn,cs}=this
   const pos=g.getAttribute('position'),norm=g.getAttribute('normal'),site=g.getAttribute('site')
   for(let i=0,k=0;i<=steps;i++){
     d.copy(p[Math.min(i+1,steps)]).sub(p[Math.max(0,i-1)]).normalize()
     if(axis)axis(i,d)
     r.setFromUnitVectors(a,d);u.applyQuaternion(r);a.copy(d)
     if(axis&&i>48){u.copy(normal).addScaledVector(d,-normal.dot(d)).normalize()}
     v.crossVectors(d,u)
     const x=this.width[i],y=this.depth[i]
     // The acoustic area at the aperture replaces the serial tube
     // section. Retain every other cell area while rounding its margins.
     const gap=this.folds
     const weight=!gap?0:range(Math.abs(indexOf[i]-24),1,0)
     const x0=this.lateral,y0=this.axial
     if(weight>0&&gap){
       let twice=0
       for(let j=0;j<sides;j++){
          x0[j]=x*cs[j]+weight*(gap.lateral[j]-x*cs[j])
          y0[j]=y*sn[j]+weight*(gap.anterior[j]-y*sn[j])
          if(j)twice+=x0[j-1]*y0[j]-y0[j-1]*x0[j]
       }
       twice+=x0[sides-1]*y0[0]-y0[sides-1]*x0[0]
       const ratio=x*y*(sides*sn[1]+weight*(2*Math.PI-sides*sn[1]))/Math.max(1.e-8,twice)
       // The anterior attachment and posterior wall limit length.
       // Abduct laterally, keeping the inner tracer inside the opening.
       const z=this.name==='stream'?Math.sqrt(ratio):1
       for(let j=0;j<sides;j++){x0[j]*=ratio/z;y0[j]*=z}
     }
     for(let j=0;j<sides;j++,k++){
       const ax=weight?x0[j]:x*cs[j],by=weight?y0[j]:y*sn[j]
       const f=(y||.00001)*cs[j],e=(x||.00001)*sn[j]
       const r=1/Math.sqrt(f*f+e*e)
       pos.setXYZ(k,p[i].x+u.x*ax+v.x*by,p[i].y+u.y*ax+v.y*by,p[i].z+u.z*ax+v.z*by)
       norm.setXYZ(k,(u.x*f+v.x*e)*r,(u.y*f+v.y*e)*r,(u.z*f+v.z*e)*r)
       site.setXYZ(k,indexOf[i],i/steps,flow[i])
     }
   }
   // Include the axial slope where a duct tapers, especially at the
   // vocal folds. Keep the radial limiting normal on a closed ring.
   const buf=pos.array,out=norm.array
   const step=sides*3
   for(let i=0;i<=steps;i++){
      const row=i*step
      for(let j=0;j<step;j+=3){
         const k=row+j
         const p=j+3===step?row:k+3,q=j===0?k+step-3:k-3
         const l=i===0?k:k-step,h=i===steps?k:k+step
         const x=buf[p]-buf[q],y=buf[p+1]-buf[q+1],z=buf[p+2]-buf[q+2]
         const a=buf[h]-buf[l],b=buf[h+1]-buf[l+1],c=buf[h+2]-buf[l+2]
         const u=y*c-z*b,v=z*a-x*c,w=x*b-y*a
         const square=u*u+v*v+w*w
         if(square<1e-11)continue
         const sign=u*out[k]+v*out[k+1]+w*out[k+2]<0?-1:1
         const r=sign/Math.sqrt(square)
         out[k]=u*r;out[k+1]=v*r;out[k+2]=w*r
      }
   }
   pos.needsUpdate=norm.needsUpdate=site.needsUpdate=true
   enclose(g)
 }
}
