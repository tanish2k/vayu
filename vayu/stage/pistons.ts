import {Group,Mesh,BufferGeometry,BufferAttribute,ShaderMaterial} from 'three'
import spools from '../art/spools.gz'
import {openings,stroke,center} from '../../engine/brass/layout'
import {Forms,full} from './forms'
import {X,Y,Z,V,vec,clamp,range} from './space'
import {alloy} from './metal'

export {stroke}
export const buttonY=42.5
export const valveX=(i:number)=>center(i)[0]
export const valveCenter=(i:number)=>vec(center(i))
export const holes=openings.map(set=>set.map(vec))

export async function steel(){
 const stream=new Blob([Uint8Array.from(atob(spools),k=>k.charCodeAt(0))]).stream()
 const data=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const view=new DataView(data)
 let header=0
 const read=()=>{header+=4;return view.getUint32(header-4,true)}
 return holes.map(()=>{
   const count=read(),tri=read()
   const p=new Int16Array(data,header,count*3);header+=p.byteLength
   const n=new Int16Array(data,header,count*3);header+=n.byteLength
   const index=new Uint16Array(data,header,tri*3);header+=index.byteLength
   const g=new BufferGeometry(),f=new Float32Array(count*4)
   for(let j=0;j<count;j++){
      const x=p[j*3]/448,z=p[j*3+2]/448,r=Math.hypot(x,z)
      f[4*j]=2;f[4*j+1]=Math.atan2(z,x)/full;f[4*j+2]=p[j*3+1]/448;f[4*j+3]=r
   }
   g.setIndex(new BufferAttribute(index,1))
   g.setAttribute('position',new BufferAttribute(Float32Array.from(p,k=>k/448),3))
   g.setAttribute('normal',new BufferAttribute(n,3,true))
   g.setAttribute('coat',new BufferAttribute(f,4))
   return g
 })
}
const axis=V()
export class Piston{
 root=new Group()
 moving=new Group()
 cap:Mesh
 foot:Mesh
 button:Mesh
 spring:Mesh
 trim:Mesh
 private wire!:Float32Array
 private coil=0
 casing:Mesh
 core:Mesh
 sleeve=alloy(true)
 label:string
 constructor(public id:number,parent:Group,material:ShaderMaterial,machined:BufferGeometry){
   const label=this.label='valve'+(id+1)
   parent.add(this.root);this.root.position.copy(valveCenter(id));this.root.add(this.moving)
   this.core=new Mesh(machined,material);this.core.name=label;this.moving.add(this.core)
   const key=new Forms()
   key.turn(axis,Y,[[-3.4,8.72],[-2.4,8.72],[-1.8,8.1],[-1.5,5.1],[-.92,4.3],[-.8,3.6],[1,3.41],[1.4,3.31],[31,3.31],[32,3.7],[33.2,4.37],[34,4.37],[34.1,3.8],[34.6,4.]],1,44)
   key.wheel(axis,Y,32.25,34.35,6.15,4,44,.26)
   key.wheel(axis,Y,34.12,35.44,6.01,0)
   key.turn(axis,Y,[[35.37,1],[35.4,6],[36,7.49],[36.4,8.21],[36.6,8.43],[37,8.5],[40.46,8.5],[40.8,8.37],[41,8.12],[41.1,7.72],[41,7.28],[40.7,7.16]],1,72)
   key.wheel(axis,Y,37.32,40.3,8.61,1,192,.08,8.32,48)
   key.turn(axis,Y,[[40.6,7.3],[41.12,7.35],[41.85,7.16],[42.22,6.68],[42.5,5.3],[42.34,3.23],[42.03,.01]],3,64)
   this.button=key.mesh(material,label,this.moving)
   const top=new Forms()
   top.turn(axis,Y,[[13.25,9.94],[13.44,10.5],[13.81,11.14],[14.22,11.5],[18.14,11.52],[18.57,11.27],[19,10.64],[19.2,9.12],[19.34,8.8],[19.43,8.45],[19.44,6.35],[19.82,5.76],[20.12,5.58],[20.3,5.15],[20.3,3.82],[19,3.56],[13.28,3.56],[13.25,9.94]],1,64)
   top.wheel(axis,Y,14.51,17.88,11.59,1,256,.16,11.32,64)
   top.ring(V(0,19.36,0),Y,8.6,.28,0)
   top.ring(V(0,20,0),Y,4.2,.55,4)
   this.cap=top.mesh(material,label,this.root)
   const foot=new Forms()
   foot.wheel(axis,Y,-95.2,-89.,11.33,0,64,.72,2.4)
   foot.wheel(axis,Y,-94.,-90.,11.51,1,256,.14,10.61,64)
   foot.ring(V(0,-95.3,0),Y,7.94,.55,1)
   foot.turn(axis,Y,[[-96.35,1.8],[-96.28,6.4],[-95.87,7.08],[-95.,7.46],[-94.87,7.42]],1,56)
   this.foot=foot.mesh(material,label,this.root)
   const tube=new Forms()
   tube.turn(axis,Y,[[-89.4,9.88],[-89.4,10.46],[-89.18,10.8],[-25.34,10.86],[-24.9,10.78],[-24.61,10.44],[-24.4,10.1],[-24.16,10.16],[13.62,10.16],[13.78,10.05],[13.85,9.89]],0,68)
   this.casing=tube.mesh(this.sleeve,label,this.root)
   this.sleeve.depthWrite=true
   this.casing.renderOrder=2
   const trim=new Forms()
   for(const y of [-87.45,-26.32,11.82])trim.ring(V(0,y,0),Y,y<0?10.74:10.14,.38,1,64,10)
   for(const y of [-85.9,-25,12.96])trim.ring(V(0,y,0),Y,y<0?10.67:9.97,.25,4,64,8)
   this.trim=trim.mesh(material,label,this.root)
   const turns=5.25,steps=192
   const coil=Array.from({length:steps+1},(_,i)=>{
     const u=i/steps,a=full*u*turns
     return V(6.83*Math.cos(a),20.96*u,6.83*Math.sin(a))
   })
   this.spring=new Forms().tube(coil,.49,9,12).mesh(material,label,this.root)
   this.wire=new Float32Array(this.spring.geometry.attributes.position.array)
   this.spring.position.y=-88.44
 }
 update(press:number,reveal=0,separation=0){
   const d=clamp(press)*stroke
   this.moving.position.y=-d
   // The spacing of the coils changes, the steel wire retains its gauge.
   if(this.coil!==d){
      const p=this.spring.geometry.attributes.position as BufferAttribute
      for(let j=0;j<p.count;j++)p.setY(j,this.wire[3*j+1]-d*Math.floor(j/12)/192)
      p.needsUpdate=true
      this.coil=d
   }
   this.sleeve.depthWrite=reveal<.03
   this.sleeve.uniforms.openShell.value=reveal
   this.casing.visible=this.trim.visible=separation<.002
   this.cap.position.y=separation*(14-.5*d)
   this.button.position.y=separation*61
   this.spring.position.y=-88.44-separation*17
   this.foot.position.y=-separation*32
 }
}
