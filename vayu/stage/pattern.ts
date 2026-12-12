import {Vector3,TextureLoader,RepeatWrapping,SRGBColorSpace,NoColorSpace,Texture,CatmullRomCurve3} from 'three'
import {Forms,full} from './forms'
import {V,X,Y,Z,clamp,mix,diff,plane,range} from './space'
import leather from '../art/maps/brown_leather_albedo_1k.jpg'
import grain from '../art/maps/brown_leather_nor_gl_1k.jpg'
import boards from '../art/maps/herringbone_parquet_diff_2k.jpg'
import joints from '../art/maps/herringbone_parquet_nor_gl_1k.jpg'
import wool from '../art/maps/poly_wool_herringbone_diff_1k.jpg'
import plaster from '../art/maps/grey_plaster_02_diff_1k.jpg'
import walnut from '../art/maps/smoked_walnut_veneer_diff_1k.jpg'

const urls={leather,grain,boards,joints,wool,plaster,walnut}
export type Stock=Record<keyof typeof urls,{value:Texture}>
export async function maps(){
 const loader=new TextureLoader()
 return Object.fromEntries(await Promise.all(Object.entries(urls).map(async ([key,url])=>{
   const t=await loader.loadAsync(url)
   t.wrapS=t.wrapT=RepeatWrapping
   t.colorSpace=(key==='grain'||key==='joints')?NoColorSpace:SRGBColorSpace
   t.anisotropy=6
   return [key,{value:t}]
 }))) as Stock
}

export type Patch=(u:number,v:number)=>Vector3
export const patch=(o:Forms,m:number,surface:Patch,n=64,k=30,shade:(u:number,v:number)=>number=()=>1,flip=false)=>{
 const start=o.count
 const size=n+1
 for(let j=0;j<=k;j++){
   const v=j/k
   for(let i=0;i<=n;i++){
     const u=i/n
     const vertex=surface(u,v)
     const dv=diff(surface(u,clamp(v+.001)),surface(u,clamp(v-.001)))
     const du=diff(surface(u+.001,v),surface(u-.001,v))
     const normal=plane(du,dv)
     if(flip)normal.negate()
     o.vertex(vertex,normal,m,u,v,shade(u,v))
     if(j&&i){
       const l=start+j*size+i
       if(flip)o.quad(l-size-1,l-1,l,l-size)
       else o.quad(l-size-1,l-size,l,l-1)
     }
   }
 }
 return surface
}
export function follow(s:Patch,t:number,steps=94){
  return Array.from({length:steps+1},(_,i)=>s(i/steps,t))
}
export function along(s:Patch,u:number,a=.01,b=.99,steps=72){
  return Array.from({length:steps+1},(_,i)=>s(u,mix(a,b,i/steps)))
}
export const pow=(x:number,a:number)=>Math.sign(x)*Math.pow(Math.abs(x),a)
export const velvet=(a:number,b:number,e:number)=>Math.pow(Math.abs(a)**e+Math.abs(b)**e,-1/e)
export function oval(a:number,p:number){
 const x=Math.sin(a),y=Math.cos(a),v=velvet(x,y,p)
 return [x*v,y*v]
}
// Uniform cubic Hermite interpolation of outlines. Columns can have
// different units, so Euclidean chord lengths are not appropriate here.
export function loft(profiles:number[][]){
  const at=(u:number)=>profiles[clamp(u,0,profiles.length-1)]
  return (t:number)=>{
    const v=clamp(t)*(profiles.length-1)
    const j=Math.floor(v),f=v-j
    const a=at(j-1),b=at(j),c=at(j+1),d=at(j+2)
    return b.map((v,k)=>v+.5*f*((c[k]-a[k])+f*(2*a[k]-5*v+4*c[k]-d[k]+f*(3*(v-c[k])+d[k]-a[k]))))
  }
}
export function piping(o:Forms,s:Patch,v:number,r:number,code:number){
 const pts=follow(s,v)
 o.tube(pts,r,code,9)
}
export const roomFloor=-397
export const chairYaw=58
export function cord(o:Forms,points:Vector3[],r:number,m:number,dash=5,amount=.65){
 let carry=0
 for(let i=1;i<points.length;i++){
    const d=diff(points[i],points[i-1]),len=d.length()
    if(len<.001)continue
    d.normalize()
    for(;carry<len;carry+=dash){
       const a=points[i-1].clone().addScaledVector(d,carry)
       const b=a.clone().addScaledVector(d,dash*amount)
       o.tube([a,b],r,m,5)
    }
    carry-=len
 }
}
