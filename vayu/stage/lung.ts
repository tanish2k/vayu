import {Mesh,Group,Vector3,ShaderMaterial,AdditiveBlending,DoubleSide,FrontSide,BufferGeometry} from 'three'
import {V,X,Y,Z,diff,mix,range,clamp,plane} from './space'
import {Forms,full,curve} from './forms'
import {AirField,flowShader} from './airfield'
import type {State} from './state'

type P=Vector3
function seeded(seed:number){
  let i=seed
  return ()=>{i=(Math.imul(i,1664525)+1013904223)>>>0;return i/4294967296}
}
const sq=(x:number)=>x*x
// The left lung has a larger recess on the cardiac side. The diaphragm
// domes medially. The upper peaks sit just behind the clavicles.
export const fork=V(0,552,29)
function shell(side:number,a:number,t:number,f=1){
  const c=Math.cos(a),s=Math.sin(a)
  const r=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.414)*(1.197-.446*t)
  const depth=(1-t)*.8+.58
  const notch=(side>0?29:8)*Math.exp(-sq((t-.38)/.233))*sq((1-c)*.5)*range(s,-.65,.58)
  const x=69.-13*t+9*Math.sin(2.57*t)+f*(c*56*r+notch)
  const z=23.-21*t+12*Math.sin(t*Math.PI)+f*(s*74*r-7*r*c)
  const base=424+(side<0?4:-4)
  const apex=606+(side>0?3:-2)
  const y=mix(base,apex,t)-f*sq(1-t)*(36*c*r+22*r*r-15*s*r)
  return V(x*side,y,z)
}
function membrane(side:number,forms:Forms){
 const n=80,m=66,start=forms.count
 for(let j=0;j<=m;j++){
   const t=.00002+(1-.00004)*j/m
   for(let i=0;i<n;i++){
     const a=i*full/n
     const h=diff(shell(side,a+.001,t),shell(side,a-.001,t))
     const k=diff(shell(side,a,clamp(t+.0001)),shell(side,a,clamp(t-.0001)))
     const normal=plane(k,h).multiplyScalar(side)
     forms.vertex(shell(side,a,t),normal,side,a,t,1)
   }
   if(j){
     const base=start+(j-1)*n
     if(side===1)forms.strip(base+n,base,n)
     else forms.strip(base,base+n,n)
   }
 }
}
import {conductingTree} from '../../engine/biology'
const section=conductingTree.map(([a,b])=>(a+b)/2)
const radius=conductingTree.map(g=>g[3])

function bronchus(o:Forms,side:number){
 const rnd=seeded(side<0?7065:132071)
 const points:P[]=[]
 while(points.length<3150){
    const a=full*rnd(),v=rnd(),f=Math.sqrt(.05+.93*rnd())
    if(rnd()>Math.pow(Math.sin(v*Math.PI),.64))continue
    const p=shell(side,a,v,f)
    if(p.y<342&&Math.abs(p.x)<91)continue
    points.push(p)
 }
 // Grow into successively smaller regions. The parent points toward
 // their centroid. Child regions divide along a major axis normal to it.
 function centroid(cloud:P[]){
   const c=V()
   for(const p of cloud)c.add(p)
   return c.multiplyScalar(1/cloud.length)
 }
 function extend(from:P,via:P,cloud:P[],level:number,prev:P){
   const delta=diff(via,from),len=delta.length(),dir=delta.normalize()
   const a=plane(dir,Math.abs(dir.y)>.85?X:Y)
   const mid=from.clone().lerp(via,.45).addScaledVector(a,(rnd()-.5)*len*.284).addScaledVector(prev,len*(level===1?.138:.201))
   const p=curve([from,mid,via],level<5?10:5)
   const ratio=(.88+.22*rnd())*(level<3?1:.91)
   const radii=p.map((_,i)=>{
       const u=i/(p.length-1)
       return radius[level]*mix(1.12,level===9?.115:.68,u)*ratio*(level<=2?.72:1.)
   })
   o.tube(p,radii,section[level],level<4?14:level<7?8:5)
   if(level===9||cloud.length<5)return
   const c=centroid(cloud)
   // Use the plane of the largest transverse spread, with small changes
   // of azimuth between generations.
   let v=V(rnd()-.5,rnd()-.5,rnd()-.5).normalize()
   for(let k=0;k<4;k++){
      const sum=V()
      for(const p of cloud){const u=diff(p,c);sum.addScaledVector(u,u.dot(v))}
      v=sum.addScaledVector(dir,-sum.dot(dir)*.84).normalize()
   }
   if(level===1)v.set(.13*side,1,-.24).normalize()
   if(v.lengthSq()<.5)v.copy(a)
   const cut=(rnd()-.5)*Math.min(14,len*.37)
   const groups:P[][]=[[],[]]
   for(const p of cloud)groups[p.dot(v)>c.dot(v)+cut?1:0].push(p)
   for(const [index,g] of groups.entries()){
      if(g.length<2)continue
      const goal=centroid(g)
      const toward=diff(goal,via)
      if(level===1){
          toward.y=index===0?-53:26
          toward.z+=4
      }
      const step=level===8?.936:level===2?.5:.416+.19*rnd()
      const reach=toward.length()
      if(reach<1.)continue
      const align=toward.dot(dir)/reach
      if(align<.03&&level>2)toward.addScaledVector(dir,(.03-align)*reach*.62)
      const end=via.clone().addScaledVector(toward,step)
      extend(via,end,g,level+1,dir)
   }
 }
 extend(fork,V(34*side,side>0?520:514,35),points,1,V(0,-1,0))
}
const vert=flowShader+`
attribute vec4 coat;
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
  local=position;
  info=coat;
  values=interpolateFlow(coat.x);
  vec3 pos=local;
  float f=lung-.65;
  float v=1.-smoothstep(314.,532.,pos.y);
  pos.y-=f*(10.+43.*v)*v;
  pos.x*=1.+f*.168;
  pos.z+=(pos.z-12.)*f*.22;
  P=(modelMatrix*vec4(pos,1.)).xyz;
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const branch=flowShader+`
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   float facing=sat(dot(normalize(N),normalize(cameraPosition-P)));
   float d=info.x;
   float level=smoothstep(.0,13.,d);
   float power=(.031+pow(facing,5.6))*(.347+.86*level+.94*smoothstep(4.,8.,d))*(1.-.5*smoothstep(8.,12.,d));
   float v=info.z;
   float flux=sat(abs(values.y)*4.);
   float pressure=sat(abs(values.x)*.00041);
   float pulse=.5+.5*cos(v*.32+drift*15.+d);
   float passage=.5+.5*cos(d*1.75+drift*6.);
   float angle=sat(.63+local.z*.008);
   vec3 gold=mix(vec3(1.,.131,.005),vec3(1.,.502,.072),facing*facing*sqrt(level));
   vec3 tone=mix(gold,vec3(.002,.529,.628),smoothstep(9.,13.,d)*.989);
   float energy=2.76+2.61*lung+1.12*pressure+flux*(.84+2.64*pow(sat(pulse),6.));
   float leaf=smoothstep(0.,7.,d);
   vec3 col=tone*energy*(power+.036)*(1.34-.89*smoothstep(8.,12.,d))*(.22+.78*angle)*(1.-.65*slow*flux*(1.-passage));
   gl_FragColor=vec4(col,1.);
}`
const outer=flowShader+`
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   vec3 n=normalize(N);
   float nv=abs(dot(n,normalize(cameraPosition-P)));
   float rim=pow(1.-nv,3.);
   float hot=pow(1.-nv,8.);
   float mottled=.5+.25*sin(dot(local,vec3(.13,.074,.107)))+.25*sin(local.y*.16+local.z*.044);
   float u=info.y,v=info.z;
   float scar=abs(v-.42+.16*cos(u)-.21*sin(u));
   float seam=exp(-scar*88.);
   float live=lung*.61+drive*.22+breath*.16;
   vec3 amber=vec3(1.,.257,.044);
   vec3 light=amber*((.036+.094*mottled)*(1.+live)+.45*rim+.073*seam);
   light+=vec3(1.,.41,.13)*hot*.69;
   gl_FragColor=vec4(light,1.);
}`
export class Lungs{
 root=new Group()
 branches:Mesh
 shell:Mesh
 constructor(air:AirField){
   const o=new Forms(),t=new Forms()
   for(const s of [-1,1]){
      membrane(s,o);bronchus(t,s)
   }
   const material=(fragmentShader:string)=>new ShaderMaterial({vertexShader:vert,fragmentShader,
     uniforms:air.uniforms,transparent:true,depthWrite:false,side:FrontSide,blending:AdditiveBlending})
   this.branches=t.mesh(material(branch),'lungs',this.root)
   this.shell=o.mesh(material(outer),'lungs',this.root)
   this.branches.renderOrder=4;this.shell.renderOrder=3
 }
}
