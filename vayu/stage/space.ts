import {Vector3,Quaternion,Matrix4} from 'three'
export type Point=[number,number,number]
export const V=(x=0,y=0,z=0)=>new Vector3(x,y,z)
export const vec=(x:number[])=>V().fromArray(x)
export const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1)
export const Q=()=>new Quaternion()
export const deg=Math.PI/180
export const roll=(a:number)=>Q().setFromAxisAngle(Z,a*deg)
export const tilt=(a:number)=>Q().setFromAxisAngle(X,a*deg)
export const yaw=(a:number)=>Q().setFromAxisAngle(Y,a*deg)
export const clamp=(t:number,a=0,b=1)=>Math.max(a,Math.min(b,t))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export function ease(t:number){t=clamp(t);return t*t*(3-2*t)}
export const range=(t:number,l:number,h:number)=>ease((t-l)/(h-l))
export const soft=(t:number,s=1)=>1-Math.exp(-s*t)
export const diff=(a:Vector3,b:Vector3)=>V().subVectors(a,b)
export const plane=(u:Vector3,v:Vector3)=>V().crossVectors(u,v).normalize()
export const pivot=(a:Vector3,b:Vector3,q:Quaternion)=>b.clone().sub(a.clone().applyQuaternion(q))
export const basis=(a:Vector3,b:Vector3)=>{
  const x=a.clone().normalize(),z=plane(x,b)
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(x,plane(z,x),z))
}
export class Frame{
  constructor(public q=Q(),public v=V()){}
  copy(f:Frame){this.q.copy(f.q);this.v.copy(f.v);return this}
  at(p:Vector3){return p.clone().applyQuaternion(this.q).add(this.v)}
  set(a:Vector3,b:Vector3,q:Quaternion){this.q.copy(q);this.v.copy(pivot(a,b,q));return this}
  place(o:{position:Vector3,quaternion:Quaternion}){o.quaternion.copy(this.q);o.position.copy(this.v)}
  anchor(o:Vector3){return o.copy(this.at(o))}
}
